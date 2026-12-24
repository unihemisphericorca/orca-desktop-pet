// Reads the text of one window through macOS Accessibility, the way VoiceOver does. Only words that are inside a picture
// need a look at the picture itself: that one piece of the window, read on this Mac, kept in memory and never saved.
// Talks JSON lines on stdin/stdout with src/main/read/helper.js and exits when that pipe closes.
//
// What it can do, on purpose, is very little:
//   window   title, address, whether the page has a password field
//   blocks   the headings, paragraphs and table rows of that window, with where they sit (menu, sidebar, article...)
//   pdf      the lines of a PDF file, with their place and type size
//   show     scroll one block it already reported into view
//   sheet    the pages of a PDF that is open in Preview: where they sit in the window now
//   turn     scroll that PDF to a place on a page
//   picture  the words in one picture it reported, in a picture file, or in the visible part of the window
//   scan     the words on scanned pages of a PDF
//   wheel    scroll an app that gives no text (Spotify) at one place in its window, as a mouse wheel would
// It never clicks, types, presses keys or reads what is inside password or other input fields.
import AppKit
import ApplicationServices
import PDFKit
import ScreenCaptureKit
import Vision

struct Block {
  var kind: String, level: Int, text: String, links: Int, zones: [String], path: [Int], names: String
  var el: AXUIElement, range: CFRange?
  var cells: [[String: Any]]? = nil, table = 0, caption = ""       // one row of a table (kind "tr"): its cells with their columns
}
var kept: [(el: AXUIElement, range: CFRange?)] = []
var pics: [AXUIElement] = []           // pictures seen so far; a number stays with its picture until 'rest'
var view = CGRect.zero                 // the part of the window where the text shows, without the toolbars
var wakened: [pid_t] = []

func attr(_ e: AXUIElement, _ n: String) -> AnyObject? {
  var v: AnyObject?
  return AXUIElementCopyAttributeValue(e, n as CFString, &v) == .success ? v : nil
}
func str(_ e: AXUIElement, _ n: String) -> String { (attr(e, n) as? String) ?? "" }
func kids(_ e: AXUIElement) -> [AXUIElement] { (attr(e, "AXChildren") as? [AXUIElement]) ?? [] }
func frame(_ e: AXUIElement) -> CGRect? {
  guard let p = attr(e, "AXPosition"), let s = attr(e, "AXSize"), CFGetTypeID(p) == AXValueGetTypeID(), CFGetTypeID(s) == AXValueGetTypeID() else { return nil }
  var at = CGPoint.zero, size = CGSize.zero
  AXValueGetValue(p as! AXValue, .cgPoint, &at); AXValueGetValue(s as! AXValue, .cgSize, &size)
  return CGRect(origin: at, size: size)
}

let WANT = ["AXRole", "AXSubrole", "AXChildren", "AXValue", "AXDOMClassList", "AXDOMIdentifier", "AXTitle", "AXRoleDescription"] as CFArray
struct Info { var role = "", sub = "", kids: [AXUIElement] = [], value: AnyObject?, names = "", title = "", desc = "" }
func info(_ e: AXUIElement) -> Info {
  var out: CFArray?
  var i = Info()
  guard AXUIElementCopyMultipleAttributeValues(e, WANT, AXCopyMultipleAttributeOptions(), &out) == .success, let a = out as? [AnyObject], a.count == 8 else { return i }
  i.role = a[0] as? String ?? ""; i.sub = a[1] as? String ?? ""; i.kids = a[2] as? [AXUIElement] ?? []
  i.value = a[3]; i.names = ((a[4] as? [String]) ?? []).joined(separator: " ") + " " + (a[5] as? String ?? "")
  i.title = a[6] as? String ?? ""; i.desc = a[7] as? String ?? ""
  return i
}

// ---- places and scrolling
func place(_ i: Int, _ at: Double) -> CGRect? {        // where a block is; at: how far into it, 0 to 1
  let k = kept[i]
  guard var g = k.range else { return frame(k.el) }
  g.location += Int(Double(g.length) * min(max(at, 0), 0.999)); g.length = 1
  guard let v = AXValueCreate(.cfRange, &g) else { return nil }
  var out: AnyObject?, f = CGRect.zero
  guard AXUIElementCopyParameterizedAttributeValue(k.el, "AXBoundsForRange" as CFString, v, &out) == .success, let o = out, CFGetTypeID(o) == AXValueGetTypeID(), AXValueGetValue(o as! AXValue, .cgRect, &f) else { return nil }
  return f
}
func scroller(_ e: AXUIElement) -> AXUIElement? {      // the scrolling box around it, for Mac apps (Preview, TextEdit, Notes...)
  var at: AXUIElement? = e
  for _ in 0..<30 { guard let x = at else { return nil }; if str(x, "AXRole") == "AXScrollArea" && attr(x, "AXVerticalScrollBar") != nil { return x }; at = attr(x, "AXParent").map { $0 as! AXUIElement } }
  return nil
}
func move(_ area: AXUIElement, _ dy: CGFloat) -> Bool {       // slide it by so many points, over a quarter of a second
  guard let b = attr(area, "AXVerticalScrollBar"), let box = frame(area) else { return false }
  let bar = b as! AXUIElement
  let tall = kids(area).filter { str($0, "AXRole") != "AXScrollBar" }.compactMap { frame($0)?.height }.max() ?? 0
  guard tall > box.height + 1, let was = (attr(bar, "AXValue") as? NSNumber)?.doubleValue else { return false }
  let to = min(1, max(0, was + Double(dy / (tall - box.height))))
  for n in 1...10 { let t = Double(n) / 10, e = t * t * (3 - 2 * t); if AXUIElementSetAttributeValue(bar, "AXValue" as CFString, NSNumber(value: was + (to - was) * e)) != .success { return false }; usleep(25_000) }
  return true
}
func pdfPages(_ w: AXUIElement) -> (area: AXUIElement, pages: [AXUIElement])? {
  var queue = [w], n = 0
  while !queue.isEmpty && n < 400 {
    let e = queue.removeFirst(); n += 1
    let role = str(e, "AXRole")
    if role == "AXPage" || role == "AXList" || role == "AXToolbar" { continue }
    let c = kids(e), p = c.filter { str($0, "AXRole") == "AXPage" }
    if !p.isEmpty, let area = scroller(e) { return (area, p) }
    queue.append(contentsOf: c)
  }
  return nil
}
// a PDF inside a browser sits in a page inside the page
func browserPdf(_ page: AXUIElement) -> AXUIElement? {
  var queue = [page], n = 0, inner = false
  while !queue.isEmpty && n < (inner ? 700 : 40) {
    let e = queue.removeFirst(); n += 1
    let role = str(e, "AXRole")
    if role == "AXWebArea" && n > 1 { inner = true }
    if role == "AXGroup" && str(e, "AXDescription").hasPrefix("PDF document containing") { return e }
    if role == "AXTabGroup" || role == "AXButton" { continue }
    queue.append(contentsOf: kids(e))
  }
  return nil
}

// ---- words in pictures
typealias Seen = (t: String, box: CGRect, sure: Double)       // box in parts of the picture, from its top left
func find(_ image: CGImage, _ quick: Bool, _ also: [VNRequest] = [], _ least: Float = 0.4) -> [Seen] {
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .accurate; req.usesLanguageCorrection = !quick
  if #available(macOS 13.0, *), !quick { req.automaticallyDetectsLanguage = true }
  try? VNImageRequestHandler(cgImage: image, options: [:]).perform([req] + also)
  return (req.results ?? []).compactMap { o in
    guard let c = o.topCandidates(1).first, c.confidence >= least else { return nil }
    let b = o.boundingBox
    return (c.string, CGRect(x: b.minX, y: 1 - b.maxY, width: b.width, height: b.height), Double(c.confidence))
  }
}
// short words standing side by side are probably a table, and in a table whole columns are easily missed:
// that strip of the picture is looked at once more, larger
func closer(_ image: CGImage, _ first: [Seen]) -> [Seen] {
  let short = first.filter { $0.box.width < 0.35 && $0.t.split(separator: " ").count < 7 }
  let paired = short.filter { a in short.contains { b in a.box != b.box && abs(a.box.midY - b.box.midY) < 0.5 * min(a.box.height, b.box.height) } }
  guard paired.count >= 5 else { return first }
  let high = paired.map { $0.box.height }.sorted()[paired.count / 2]
  var strips: [(CGFloat, CGFloat)] = []
  for b in paired.map({ $0.box }).sorted(by: { $0.minY < $1.minY }) {
    if let l = strips.last, b.minY - l.1 < high * 3 { strips[strips.count - 1].1 = max(l.1, b.maxY) } else { strips.append((b.minY, b.maxY)) }
  }
  var out = first
  for s in strips.sorted(by: { $0.1 - $0.0 > $1.1 - $1.0 }).prefix(3) where s.1 - s.0 > high * 2.5 {
    let w = CGFloat(image.width), h = CGFloat(image.height), near = paired.filter { $0.box.midY >= s.0 && $0.box.midY <= s.1 }
    let left = max(0, near.map { $0.box.minX }.min()! - 0.2), right = min(1, near.map { $0.box.maxX }.max()! + 0.2)
    let part = CGRect(x: left * w, y: max(0, s.0 - high * 2.5) * h, width: (right - left) * w, height: (min(1, s.1 + high * 2.5) - max(0, s.0 - high * 2.5)) * h).integral
    let k = max(1, min(2, 3600 / part.width, 3600 / part.height))
    guard let cut = image.cropping(to: part), let c = CGContext(data: nil, width: Int(CGFloat(cut.width) * k), height: Int(CGFloat(cut.height) * k), bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { continue }
    c.interpolationQuality = .high
    c.draw(cut, in: CGRect(x: 0, y: 0, width: c.width, height: c.height))
    guard let large = c.makeImage() else { continue }
    let again = find(large, false, [], 0.3).map { s -> Seen in (s.t, CGRect(x: (part.minX + s.box.minX * part.width) / w, y: (part.minY + s.box.minY * part.height) / h, width: s.box.width * part.width / w, height: s.box.height * part.height / h), s.sure) }
    // the first look keeps what the strip cut through or did not find
    func same(_ a: CGRect, _ b: CGRect) -> Bool { let o = a.intersection(b); return !o.isNull && o.width * o.height > 0.3 * min(a.width * a.height, b.width * b.height) }
    // words cut by the edge of the strip are read wrong: only what lies well inside it counts
    let inside = again.filter { $0.box.midY > s.0 - high * 1.7 && $0.box.midY < s.1 + high * 1.7 && ($0.box.minX > left + 0.004 || left == 0) && ($0.box.maxX < right - 0.004 || right == 1) }
    let whole = inside.filter { a in !first.contains { same($0.box, a.box) && $0.box.width > a.box.width * 1.15 && $0.t.count > a.t.count && $0.t.hasSuffix(a.t) || same($0.box, a.box) && $0.t.count > a.t.count + 8 } }
    out = out.filter { a in !whole.contains { same($0.box, a.box) } } + whole
  }
  return out
}
func words(_ image: CGImage, _ describe: Bool = false, quick: Bool = false) -> (lines: [[String: Any]], looks: [String]) {
  let kind = VNClassifyImageRequest(), first = find(image, quick, describe ? [kind] : [])
  let lines = (quick ? first : closer(image, first)).map { s -> [String: Any] in ["t": s.t, "x": Double(s.box.minX), "y": Double(s.box.minY), "w": Double(s.box.width), "h": Double(s.box.height), "c": s.sure] }
  let looks = describe ? (kind.results ?? []).filter { $0.hasMinimumPrecision(0.8, forRecall: 0.3) && $0.confidence > 0.35 }.prefix(6).map { $0.identifier } : []
  return (lines, Array(looks))
}
// what the window shows inside this box (screen points), even when another window covers it
func shot(_ pid: pid_t, _ window: CGRect, _ box: CGRect, _ scale: CGFloat = 9) -> CGImage? {
  guard #available(macOS 14.0, *) else { return nil }
  _ = CGMainDisplayID()                          // connects this small program to the screen; without it the next call stops it
  let done = DispatchSemaphore(value: 0)
  var out: CGImage?
  Task.detached {
    defer { done.signal() }
    guard let all = try? await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true) else { return }
    let mine = all.windows.filter { $0.owningApplication?.processID == pid && $0.windowLayer == 0 }
    func off(_ w: SCWindow) -> CGFloat { abs(w.frame.minX - window.minX) + abs(w.frame.minY - window.minY) + abs(w.frame.width - window.width) + abs(w.frame.height - window.height) }
    guard let w = mine.min(by: { off($0) < off($1) }), off(w) < 40 else { return }
    let filter = SCContentFilter(desktopIndependentWindow: w), c = SCStreamConfiguration(), k = min(scale, CGFloat(filter.pointPixelScale))
    c.width = Int(w.frame.width * k); c.height = Int(w.frame.height * k); c.showsCursor = false; c.ignoreShadowsSingleWindow = true
    guard let all = try? await SCScreenshotManager.captureImage(contentFilter: filter, configuration: c) else { return }
    out = all.cropping(to: CGRect(x: (box.minX - w.frame.minX) * k, y: (box.minY - w.frame.minY) * k, width: box.width * k, height: box.height * k))
  }
  return done.wait(timeout: .now() + 12) == .success ? out : nil
}

// one line of a PDF, cut where a wide gap stands between the words: the cells of a table row share a line
let WORD = try! NSRegularExpression(pattern: "\\S+")
func figure(_ t: String) -> Bool { t.count < 10 && t.contains { $0.isNumber } && t.filter { $0.isLetter }.count < 3 }      // two numbers side by side are seldom one
func pieces(_ s: PDFSelection, _ page: PDFPage, _ all: NSString, _ size: Double) -> [(t: String, x: Double, w: Double)] {
  var out: [(t: String, x: Double, w: Double)] = [], end = -1.0
  for n in 0..<s.numberOfTextRanges(on: page) {
    let r = s.range(at: n, on: page)
    guard r.location != NSNotFound, NSMaxRange(r) <= all.length, r.length < 2000 else { return [] }
    for m in WORD.matches(in: all as String, range: r) {          // where a word is; the places of single letters are not reliable
      guard let b = page.selection(for: m.range)?.bounds(for: page), b.width > 0 else { continue }
      let t = all.substring(with: m.range), a = Double(b.minX), z = Double(b.maxX)
      if let l = out.last, a - end < size * (figure(t) && figure(String(l.t.split(separator: " ").last ?? "")) ? 0.45 : 0.75), a > l.x - 1 { out[out.count - 1] = (l.t + " " + t, l.x, z - l.x) } else { out.append((t, a, z - a)) }
      end = z
    }
  }
  return out
}

func mainWindow(_ pid: pid_t) -> AXUIElement? {
  let app = AXUIElementCreateApplication(pid)
  AXUIElementSetMessagingTimeout(app, 3)
  for n in ["AXFocusedWindow", "AXMainWindow"] { if let w = attr(app, n), ["AXWindow", "AXSheet"].contains(str(w as! AXUIElement, "AXRole")) { return (w as! AXUIElement) } }
  return (attr(app, "AXWindows") as? [AXUIElement])?.first
}

// the page inside a browser window: the biggest web area, without going into the page itself
func webArea(_ root: AXUIElement) -> AXUIElement? {
  var queue = [root], best: AXUIElement?, size: CGFloat = 0, n = 0
  while !queue.isEmpty && n < 3000 {
    let e = queue.removeFirst(); n += 1
    if str(e, "AXRole") == "AXWebArea" {
      let f = frame(e) ?? .zero
      if best == nil || f.width * f.height > size { best = e; size = f.width * f.height }
      continue
    }
    queue.append(contentsOf: kids(e))
  }
  return best
}

// Chromium browsers (Brave, Chrome) only describe their pages once something asks for it.
func wake(_ pid: pid_t, _ window: AXUIElement) -> AXUIElement? {
  let app = AXUIElementCreateApplication(pid)
  func ready() -> AXUIElement? {
    guard let w = webArea(window) else { return nil }
    var queue = [w], n = 0
    while !queue.isEmpty && n < 400 { let e = queue.removeFirst(); n += 1; if str(e, "AXRole") == "AXStaticText" { return w }; queue.append(contentsOf: kids(e)) }
    return nil
  }
  if let w = ready() { return w }
  if let b = NSRunningApplication(processIdentifier: pid)?.bundleIdentifier, b.hasPrefix("com.apple."), b != "com.apple.Safari" { return webArea(window) }      // Apple's own apps need no waking
  for name in ["AXManualAccessibility", "AXEnhancedUserInterface"] {
    if AXUIElementSetAttributeValue(app, name as CFString, kCFBooleanTrue) == .success && name == "AXEnhancedUserInterface" && !wakened.contains(pid) { wakened.append(pid) }
    for _ in 0..<(name == "AXManualAccessibility" ? 5 : 20) { usleep(200_000); if let w = ready() { return w } }
  }
  return webArea(window)
}
func rest() {                       // leave the browser as it was
  for pid in wakened { AXUIElementSetAttributeValue(AXUIElementCreateApplication(pid), "AXEnhancedUserInterface" as CFString, kCFBooleanFalse) }
  wakened = []
}

let SKIP: Set<String> = ["AXButton", "AXMenuButton", "AXMenu", "AXMenuBar", "AXMenuItem", "AXToolbar", "AXTextField", "AXComboBox", "AXPopUpButton", "AXCheckBox",
  "AXRadioButton", "AXRadioGroup", "AXSlider", "AXIncrementor", "AXTabGroup", "AXScrollBar", "AXProgressIndicator", "AXVideo", "AXAudio", "AXColumn", "AXImage", "AXSplitter", "AXWindow", "AXSheet"]
let ZONE = ["AXLandmarkMain": "main", "AXLandmarkNavigation": "nav", "AXLandmarkComplementary": "aside", "AXLandmarkContentInfo": "footer", "AXLandmarkBanner": "header",
  "AXLandmarkSearch": "nav", "AXDocumentArticle": "article", "AXApplicationDialog": "dialog", "AXApplicationAlertDialog": "dialog", "AXApplicationAlert": "dialog", "AXApplicationStatus": "dialog", "AXUserInterfaceTooltip": "dialog"]
let INLINE: Set<String> = ["AXStrongStyleGroup", "AXEmphasisStyleGroup", "AXCodeStyleGroup", "AXSubscriptStyleGroup", "AXInsertStyleGroup", "AXDeleteStyleGroup", "AXKeyboardInputStyleGroup", "AXVariableStyleGroup", "AXSampleStyleGroup", "AXCiteStyleGroup", "AXTimeGroup", "AXDefinition"]

final class Walk {
  var blocks: [Block] = [], nodes = 0, nextId = 0
  var images: [[String: Any]] = []
  var password = false
  var inner: [AXUIElement] = []       // pages inside this page: often ads, but some sites (courses, documents) keep everything in one
  var pdf = false
  var editor = false                 // Obsidian: the lines of the note on screen, to know where to scroll
  let until = Date().addingTimeInterval(15)
  var text = "", links = 0, first: AXUIElement?, range: CFRange?

  func flush(_ kind: String, _ level: Int, _ zones: [String], _ path: [Int], _ names: String) {
    let t = text.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
    if !t.isEmpty, let f = first { blocks.append(Block(kind: kind, level: level, text: t, links: links, zones: zones, path: path, names: names, el: f, range: range)) }
    text = ""; links = 0; first = nil; range = nil
  }

  // ---- tables: every row is one block, every cell keeps its column, how many it spans, and whether it is a heading
  static let CELL: Set<String> = ["AXCell", "AXColumnHeader", "AXRowHeader"]
  // the words of one cell. deep: it holds a table or headings of its own, so this is page layout and not a table of facts
  func cellText(_ e: AXUIElement, _ head: Bool, _ depth: Int, _ out: inout String, _ alt: inout String, _ deep: inout Bool) {
    nodes += 1
    if depth > 14 || nodes > 25000 || Date() > until { return }
    let i = info(e)
    if i.sub == "AXSecureTextField" { password = true; return }
    switch i.role {
    case "AXStaticText": out += (i.value as? String) ?? i.title; return
    case "AXImage": let d = str(e, "AXDescription"); if !d.contains("context menu") { alt += (alt.isEmpty ? "" : ", ") + (d.isEmpty ? i.title : d) }; return
    case "AXCheckBox": alt += (i.value as? NSNumber)?.intValue == 1 ? "yes" : "no"; return
    case "AXButton", "AXMenuButton", "AXPopUpButton": if head { out += i.title.isEmpty ? str(e, "AXDescription") : i.title }; return       // a heading you can click to sort
    case "AXTable", "AXHeading": deep = true; return
    default: break
    }
    if i.role == "AXListMarker" || SKIP.contains(i.role) || i.role == "AXWebArea" || i.role == "AXTextArea" { return }
    if i.sub == "AXSuperscriptStyleGroup" {                                  // 10 to the power 6 and square metres count; a footnote is a link
      var t = "", a = "", d = false
      for k in i.kids { if str(k, "AXRole") == "AXLink" { return }; cellText(k, head, depth + 1, &t, &a, &d) }
      if !t.isEmpty { out += "^" + t }
      return
    }
    let inline = i.role == "AXLink" || INLINE.contains(i.sub)
    if !inline && !out.isEmpty && !out.hasSuffix("\n") { out += "\n" }
    for k in i.kids { cellText(k, head, depth + 1, &out, &alt, &deep) }
    if !inline && !out.isEmpty && !out.hasSuffix("\n") { out += "\n" }
  }
  func span(_ e: AXUIElement, _ n: String) -> CFRange? {
    guard let v = attr(e, n), CFGetTypeID(v) == AXValueGetTypeID() else { return nil }
    var r = CFRange(); return AXValueGetValue(v as! AXValue, .cfRange, &r) && r.location >= 0 && r.length > 0 && r.length < 1000 ? r : nil
  }
  // false: only used to lay out the page, so its words are read like any others
  func table(_ e: AXUIElement, _ i: Info, _ zones: [String], _ path: [Int], _ names: String) -> Bool {
    var rows = i.kids.filter { str($0, "AXRole") == "AXRow" }
    if rows.isEmpty { rows = (attr(e, "AXRows") as? [AXUIElement]) ?? [] }
    let heads = (attr(e, "AXColumnHeaderUIElements") as? [AXUIElement]) ?? []
    var made: [Block] = [], wide = 0, longest = 0, headed = false, deep = false
    nextId += 1
    let id = nextId
    for (n, row) in rows.prefix(600).enumerated() {
      if nodes > 25000 || Date() > until { break }
      var cells: [[String: Any]] = [], at = 0
      for c in kids(row) where Walk.CELL.contains(str(c, "AXRole")) {
        let d = str(c, "AXRoleDescription").lowercased(), top = d == "column header" || heads.contains { CFEqual($0, c) }, side = d == "row header"
        var t = "", alt = ""
        cellText(c, top, 0, &t, &alt, &deep)
        if t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { t = alt }
        t = t.trimmingCharacters(in: .whitespacesAndNewlines)
        let col = span(c, "AXColumnIndexRange") ?? CFRange(location: at, length: 1), down = span(c, "AXRowIndexRange")
        at = col.location + col.length
        wide = max(wide, at); longest = max(longest, t.count); headed = headed || top
        cells.append(["t": t, "c": col.location, "s": col.length, "d": down?.length ?? 1, "h": top ? 1 : side ? 2 : 0])
      }
      let words = cells.compactMap { $0["t"] as? String }.filter { !$0.isEmpty }.joined(separator: " ").replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
      if !words.isEmpty { made.append(Block(kind: "tr", level: n, text: words, links: 0, zones: zones, path: path + [id], names: names, el: row, range: nil, cells: cells, table: id, caption: i.title)) }
    }
    if deep || made.count < 2 || wide < 2 || (!headed && longest > 400) { return false }
    blocks += made
    return true
  }

  func go(_ e: AXUIElement, _ kind: String, _ level: Int, _ zones: [String], _ path: [Int], _ names: String, _ inLink: Bool) {
    nodes += 1
    if nodes > 25000 || blocks.count > 4000 || Date() > until { return }
    let i = info(e)
    if i.sub == "AXSecureTextField" { password = true; return }
    if i.role == "AXStaticText" {
      let v = (i.value as? String) ?? i.title
      if v.isEmpty { return }
      if first == nil { first = e }
      text += v; if inLink { links += v.count }
      return
    }
    if i.role == "AXImage" {
      if images.count < 200, let f = frame(e), f.width >= 100, f.height >= 50 || f.minY >= view.maxY - 60 || f.maxY <= view.minY + 60 {       // out of view only a strip is reported: its size is checked when she gets there
        let n = pics.firstIndex { CFEqual($0, e) } ?? { pics.append(e); return pics.count - 1 }()
        let alt = [str(e, "AXDescription"), i.title].first { !$0.isEmpty && !$0.contains("context menu") } ?? ""          // Chromium's own hint is not a description
        images.append(["pic": n, "after": blocks.count + (text.isEmpty ? 0 : 1), "alt": alt, "z": zones, "n": names + " " + i.names, "y": f.minY - view.minY, "x": f.minX, "w": f.width, "h": f.height])
      }
      return
    }
    if i.role == "AXListMarker" || i.sub == "AXSuperscriptStyleGroup" || SKIP.contains(i.role) { return }
    if i.role == "AXWebArea" && nodes > 1 { inner.append(e); return }        // ads, embeds, comments: looked at afterwards, see innerPage
    if i.role == "AXTextArea" && editor {
      for c in i.kids { go(c, "p", 0, zones, path + [-1], names, false); flush("p", 0, zones, path + [-1], names) }
      return
    }
    if i.role == "AXTextArea" {                                              // what you typed is not an article; a document window is
      if path.isEmpty || zones.contains("document"), let v = i.value as? String, v.count > 80 {
        var at = 0
        for p in v.components(separatedBy: CharacterSet.newlines) {
          let n = (p as NSString).length
          if n > 0 { first = e; text = p; range = CFRange(location: at, length: n); flush("p", 0, zones, path, names) }
          at += n + 1
        }
      }
      return
    }
    if i.role == "AXLink" || INLINE.contains(i.sub) {
      for k in i.kids { go(k, kind, level, zones, path, names, inLink || i.role == "AXLink") }
      return
    }
    // anything else starts its own block
    flush(kind, level, zones, path, names)
    if i.role == "AXTable" {
      let own = String((names + " " + i.names.trimmingCharacters(in: .whitespaces)).suffix(500))
      if table(e, i, zones, path, own) { return }
      for r in i.kids where str(r, "AXRole") == "AXRow" { go(r, "p", 0, zones, path, own, false) }
      return
    }
    var z = zones, k = kind, l = level
    if let name = ZONE[i.sub] { z.append(name) }
    if pdf && i.sub == "AXLandmarkBanner" { return }                          // the viewer's own notices
    let d = i.desc.lowercased()
    if d == "figure" || i.sub == "AXFigure" || d == "caption" || d == "figcaption" { z.append("figure") }
    if d == "blockquote" { z.append("quote") }
    if i.role == "AXHeading" { k = "h"; l = (i.value as? NSNumber)?.intValue ?? 2 }
    else if i.role == "AXList" { z.append("list"); k = "li" }
    else if k == "h" { k = "p"; l = 0 }
    nextId += 1
    let p = path + [nextId]
    let nm = i.names.trimmingCharacters(in: .whitespaces)
    let n = String((names + " " + nm).suffix(500))
    for c in i.kids { go(c, k, l, z, p, n, inLink) }
    flush(k, l, z, p, n)
  }
}

// A page inside the page that fills much of the window and holds more words than what is around it is the real one.
func innerPage(_ outer: Walk) -> (walk: Walk, el: AXUIElement)? {
  let words = { (w: Walk) in w.blocks.reduce(0) { $0 + $1.text.count } }
  var best = outer, el: AXUIElement?, box = view
  for _ in 0..<3 {
    let big = best.inner.compactMap { e in frame(e).map { (e, $0.intersection(box)) } }.filter { !$0.1.isNull && $0.1.width * $0.1.height >= box.width * box.height * 0.35 }
    guard let (e, f) = big.max(by: { $0.1.width * $0.1.height < $1.1.width * $1.1.height }) else { break }
    let w = Walk()
    w.go(e, "p", 0, [], [], "", false)
    w.password = w.password || outer.password
    if words(w) <= words(best) && w.inner.isEmpty { break }
    best = w; el = e; box = f
  }
  guard let e = el, words(best) > words(outer) else { return nil }
  view = box
  return (best, e)
}

func reply(_ o: [String: Any]) {
  if let d = try? JSONSerialization.data(withJSONObject: o) { FileHandle.standardOutput.write(d + Data([10])) }
}

func handle(_ m: [String: Any]) {
  let id = m["id"] ?? 0
  let pid = pid_t((m["pid"] as? NSNumber)?.intValue ?? 0)
  if !AXIsProcessTrusted() && !["pdf", "scan", "windows"].contains(m["do"] as? String ?? "") && m["file"] == nil { reply(["id": id, "error": "notrust"]); return }
  switch m["do"] as? String {
  case "window":
    guard let w = mainWindow(pid) else { reply(["id": id, "error": "nowindow"]); return }
    let d = str(w, "AXDocument"), file = URL(string: d).map { $0.isFileURL ? $0.path : "" } ?? ""
    if file.lowercased().hasSuffix(".pdf") && NSRunningApplication(processIdentifier: pid)?.bundleIdentifier == "com.apple.Preview" { reply(["id": id, "title": str(w, "AXTitle"), "page": "", "url": "", "web": false, "doc": file]); return }
    let page = wake(pid, w)
    reply(["id": id, "title": str(w, "AXTitle"), "page": page.map { str($0, "AXTitle") } ?? "", "url": page.flatMap { (attr($0, "AXURL") as? URL)?.absoluteString } ?? "", "web": page != nil,
      "doc": file])
  case "pdf":
    guard let doc = PDFDocument(url: URL(fileURLWithPath: m["file"] as? String ?? "")) else { reply(["id": id, "error": "nofile"]); return }
    if doc.isLocked { reply(["id": id, "error": "locked"]); return }
    var lines: [[String: Any]] = []
    let until = Date().addingTimeInterval(40)
    for n in 0..<min(doc.pageCount, 400) {
      if Date() > until { break }
      autoreleasepool {
        guard let page = doc.page(at: n) else { return }
        let box = page.bounds(for: .cropBox), chars = (page.string ?? "") as NSString
        guard let all = page.selection(for: box), box.height > 0 else { return }
        for s in all.selectionsByLine() {
          guard let t = s.string, !t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { continue }
          let r = s.bounds(for: page)
          var size = 0.0, bold = false
          if let a = s.attributedString, a.length > 0, let f = a.attribute(.font, at: a.length / 2, effectiveRange: nil) as? NSFont { size = Double(f.pointSize); bold = f.fontDescriptor.symbolicTraits.contains(.bold) || f.fontName.lowercased().contains("bold") }
          var one: [String: Any] = ["t": t, "p": n + 1, "y": Double((box.maxY - r.maxY) / box.height), "h": Double(r.height / box.height), "x": Double((r.minX - box.minX) / box.width), "w": Double(r.width / box.width), "s": (size * 2).rounded() / 2, "b": bold]
          let bits = pieces(s, page, chars, size > 0 ? size : Double(r.height))
          if bits.count > 1 { one["bits"] = bits.map { ["t": $0.t, "x": ($0.x - Double(box.minX)) / Double(box.width), "w": $0.w / Double(box.width)] as [String: Any] } }
          lines.append(one)
        }
      }
    }
    var marks: [[String: Any]] = []
    func marked(_ o: PDFOutline, _ level: Int) {
      for i in 0..<o.numberOfChildren { if let c = o.child(at: i), marks.count < 1000 { marks.append(["t": c.label ?? "", "l": level]); if level < 4 { marked(c, level + 1) } } }
    }
    if let top = doc.outlineRoot { marked(top, 1) }
    reply(["id": id, "lines": lines, "pages": doc.pageCount, "marks": marks])
  case "selected":                  // only the words you have selected, for windows whose text comes from the file
    var t = ""
    if let e = attr(AXUIElementCreateApplication(pid), "AXFocusedUIElement") { let el = e as! AXUIElement; if str(el, "AXSubrole") != "AXSecureTextField" { t = str(el, "AXSelectedText") } }
    reply(["id": id, "selected": t])
  case "blocks":
    guard let w = mainWindow(pid) else { reply(["id": id, "error": "nowindow"]); return }
    let page = wake(pid, w), paper = page.flatMap { browserPdf($0) }, root = paper ?? page ?? w
    view = frame(w) ?? .zero
    var up: AXUIElement? = root
    for _ in 0..<8 { guard let x = up else { break }; if str(x, "AXRole") == "AXScrollArea" || (paper != nil && str(x, "AXRole") == "AXWebArea"), let a = frame(x) { view = view.intersection(a); break }; up = attr(x, "AXParent").map { $0 as! AXUIElement } }
    var selected = page.map { str($0, "AXSelectedText") } ?? ""
    if selected.isEmpty, let e = attr(AXUIElementCreateApplication(pid), "AXFocusedUIElement") {
      let el = e as! AXUIElement
      if str(el, "AXSubrole") != "AXSecureTextField" { selected = str(el, "AXSelectedText") }
    }
    var walk = Walk(), inside = ""
    walk.pdf = paper != nil
    walk.editor = (m["editor"] as? Bool) ?? false
    if page == nil { for k in kids(w) { walk.go(k, "p", 0, ["document"], [], "", false); walk.flush("p", 0, ["document"], [], "") } }
    else {
      walk.go(root, "p", 0, [], [], "", false)
      if paper == nil, let i = innerPage(walk) { walk = i.walk; inside = str(i.el, "AXTitle") }
    }
    kept = walk.blocks.map { ($0.el, $0.range) }
    if page == nil, let big = walk.blocks.max(by: { $0.text.count < $1.text.count }), let a = scroller(big.el).flatMap({ frame($0) }) { view = view.intersection(a) }
    reply(["id": id, "selected": selected, "password": walk.password, "nodes": walk.nodes, "pdf": paper != nil, "inside": inside, "height": view.height, "images": walk.images, "blocks": walk.blocks.enumerated().map { (i, b) -> [String: Any] in
      let f = place(i, 0)
      var o: [String: Any] = ["k": b.kind, "l": b.level, "t": b.text, "links": b.links, "z": b.zones, "p": b.path, "n": b.names, "y": (f?.minY ?? -99999) - view.minY, "h": f?.height ?? 0]
      if let c = b.cells { o["cells"] = c; o["tb"] = b.table; o["cap"] = b.caption }
      return o
    }])
  case "where":                     // where one block is in the visible part now, from its top edge
    let i = (m["block"] as? NSNumber)?.intValue ?? -1
    guard kept.indices.contains(i), let f = place(i, (m["at"] as? NSNumber)?.doubleValue ?? 0) else { reply(["id": id, "error": "gone"]); return }
    reply(["id": id, "y": f.minY - view.minY, "h": f.height, "window": view.height])
  case "show":
    let i = (m["block"] as? NSNumber)?.intValue ?? -1
    guard kept.indices.contains(i) else { reply(["id": id, "error": "gone"]); return }
    let k = kept[i]
    if k.range == nil && AXUIElementPerformAction(k.el, "AXScrollToVisible" as CFString) == .success { reply(["id": id, "ok": true]); return }
    guard let f = place(i, (m["at"] as? NSNumber)?.doubleValue ?? 0), let area = scroller(k.el) else { reply(["id": id, "ok": false]); return }
    reply(["id": id, "ok": move(area, f.minY - view.minY - view.height * 0.18)])
  case "sheet", "turn":
    guard let w = mainWindow(pid), let d = pdfPages(w), let box = frame(d.area) else { reply(["id": id, "error": "nosheet"]); return }
    view = (frame(w) ?? box).intersection(box)
    if m["do"] as? String == "turn" {
      let want = (m["page"] as? NSNumber)?.intValue ?? 1, y = CGFloat((m["y"] as? NSNumber)?.doubleValue ?? 0)
      guard let p = (d.pages.indices.contains(want - 1) ? d.pages[want - 1] : nil), let f = frame(p) else { reply(["id": id, "error": "gone"]); return }
      let dy = f.minY + f.height * y - view.minY - view.height * 0.18
      if !move(d.area, dy) { AXUIElementPerformAction(p, "AXScrollToVisible" as CFString) }
    }
    var out: [[String: Any]] = []
    for (n, e) in d.pages.enumerated() { if let f = frame(e) { out.append(["p": n + 1, "y": f.minY - view.minY, "h": f.height]) } }
    reply(["id": id, "pages": out, "window": view.height])
  case "picture":
    let describe = (m["describe"] as? Bool) ?? false
    if let file = m["file"] as? String {
      guard let s = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil), let im = CGImageSourceCreateImageAtIndex(s, 0, nil) else { reply(["id": id, "error": "nofile"]); return }
      let w = words(im, describe); reply(["id": id, "lines": w.lines, "looks": w.looks, "high": im.height]); return
    }
    guard let win = mainWindow(pid), let whole = frame(win) else { reply(["id": id, "error": "nowindow"]); return }
    if !CGPreflightScreenCaptureAccess() { if (m["ask"] as? Bool) ?? false { CGRequestScreenCaptureAccess() }; reply(["id": id, "error": "noshot"]); return }
    var box = view.isEmpty ? whole : view.intersection(whole)
    if let p = m["piece"] as? [Double], p.count == 4 { box = CGRect(x: whole.minX + whole.width * p[0], y: whole.minY + whole.height * p[1], width: whole.width * p[2], height: whole.height * p[3]).intersection(whole) }       // x, y, width, height as parts of the window
    var im: CGImage?
    if let n = (m["pic"] as? NSNumber)?.intValue {
      guard pics.indices.contains(n), var f = frame(pics[n]) else { reply(["id": id, "error": "gone"]); return }
      let open = box
      // browsers report only the visible part of a picture, so one that touches the edge may go on beyond it
      func seen() -> Bool { let a = f.intersection(open); return !a.isNull && f.height >= 6 && (a.height >= open.height * 0.9 || (f.maxY < open.maxY - 2 && f.minY > open.minY + 2)) }
      for go in 0..<4 {                         // the page may be moving: the picture must be in the same place before and after the look
        if go > 0 { usleep(400_000); f = frame(pics[n]) ?? f }
        if !seen() {
          if (m["scroll"] as? Bool) ?? false { if go == 0 { AXUIElementPerformAction(pics[n], "AXScrollToVisible" as CFString); usleep(900_000); f = frame(pics[n]) ?? f } }       // smooth scrolling, and pictures that load only when they come into view
          else if !((m["part"] as? Bool) ?? false) { reply(["id": id, "error": "offscreen"]); return }
        }
        box = f.intersection(open)
        if box.isNull || f.width < 100 || f.height < 50 { if go < 3 { continue }; reply(["id": id, "error": "small"]); return }
        im = shot(pid, whole, box)
        if im == nil { break }
        if let now = frame(pics[n]), abs(now.minY - f.minY) < 2, abs(now.height - f.height) < 2 { break }
      }
    } else if box.width > 20, box.height > 15 { im = shot(pid, whole, box, CGFloat((m["scale"] as? NSNumber)?.doubleValue ?? 9)) }
    guard let im = im else { reply(["id": id, "error": "unseen"]); return }
    let w = words(im, describe, quick: m["scale"] != nil)
    reply(["id": id, "lines": w.lines, "looks": w.looks, "high": box.height])
  case "wheel":                     
    guard let win = mainWindow(pid), let whole = frame(win), AXIsProcessTrusted() else { reply(["id": id, "error": "nowindow"]); return }
    let at = CGPoint(x: whole.minX + whole.width * CGFloat((m["x"] as? NSNumber)?.doubleValue ?? 0.5), y: whole.minY + whole.height * CGFloat((m["y"] as? NSNumber)?.doubleValue ?? 0.5))
    let all = (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
    // only when that window is really the one on top there: the scroll must not land in something else
    let top = all.first { w in
      guard (w[kCGWindowLayer as String] as? NSNumber)?.intValue == 0, (w[kCGWindowOwnerName as String] as? String) != "Orca Pet", let b = w[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b) else { return false }
      return r.contains(at)
    }
    guard (top?[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value == pid else { reply(["id": id, "error": "covered"]); return }
    let back = CGEvent(source: nil)?.location
    var left = (m["by"] as? NSNumber)?.intValue ?? 0         // points; down is positive
    while left != 0 {
      let step = max(-120, min(120, left)); left -= step
      guard let e = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: Int32(-step), wheel2: 0, wheel3: 0) else { break }
      e.location = at
      e.post(tap: .cgSessionEventTap)
      usleep(8_000)
    }
    usleep(30_000)
    if let back = back { CGWarpMouseCursorPosition(back); CGAssociateMouseAndMouseCursorPosition(1) }       // a wheel event takes the pointer along: put it back where you had it
    reply(["id": id, "ok": true])
  case "scan":
    guard let doc = PDFDocument(url: URL(fileURLWithPath: m["file"] as? String ?? "")), !doc.isLocked else { reply(["id": id, "error": "nofile"]); return }
    let from = max(1, (m["from"] as? NSNumber)?.intValue ?? 1), count = (m["count"] as? NSNumber)?.intValue ?? 2
    var lines: [[String: Any]] = []
    for n in from..<(from + count) where n <= doc.pageCount {
      autoreleasepool {
        guard let page = doc.page(at: n - 1) else { return }
        let b = page.bounds(for: .cropBox), long = max(b.width, b.height), k = long > 0 ? min(4, 2400 / long) : 1
        let im = page.thumbnail(of: CGSize(width: b.width * k, height: b.height * k), for: .cropBox)
        guard let cg = im.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return }
        for var l in words(cg).lines { l["p"] = n; lines.append(l) }
      }
    }
    reply(["id": id, "lines": lines, "pages": doc.pageCount])
  case "windows":                   // which windows are where: places and sizes only, no titles
    let all = (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []
    reply(["id": id, "windows": all.compactMap { w -> [String: Any]? in
      guard let layer = (w[kCGWindowLayer as String] as? NSNumber)?.intValue, layer >= 0, layer < 1000, (w[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value != pid,
            ((w[kCGWindowAlpha as String] as? NSNumber)?.doubleValue ?? 1) > 0.05,
            let b = w[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b), r.width >= 100, r.height >= 80 else { return nil }
      return ["id": (w[kCGWindowNumber as String] as? NSNumber)?.intValue ?? 0, "owner": w[kCGWindowOwnerName as String] as? String ?? "", "layer": layer, "x": r.minX, "y": r.minY, "w": r.width, "h": r.height]
    }])
  case "rest":
    rest(); kept = []; pics = []; reply(["id": id, "ok": true])
  default: reply(["id": id, "error": "unknown"])
  }
}

while let line = readLine() {
  if let d = line.data(using: .utf8), let m = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] { autoreleasepool { handle(m) } }
}
rest()
