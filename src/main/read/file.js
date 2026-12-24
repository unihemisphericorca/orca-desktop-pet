// Documents on this Mac: PDFs (through the helper, which uses macOS's own PDF reader) and Word, RTF, OpenDocument and
// plain text files (through macOS textutil). Read only. Nothing in a folder called Private is opened.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { noteBlocks } = require('./note');
const { blocksOf, grids } = require('./table');

const DOC = /\.(?:docx?|rtf|rtfd|odt|txt|md|markdown)$/i;
const isPdf = (f) => /\.pdf$/i.test(f);
const isDoc = (f) => DOC.test(f);
const isPrivate = (f) => path.resolve(f).split(path.sep).slice(2).some((p) => /^private$/i.test(p));
const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 32e6, timeout: 30000 }, (e, out) => (e ? rej(e) : res(out))));

// Word and the like, through the Mac's own converter: tables keep their rows and cells, the rest is one paragraph a line
const SIGN = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const words = (h) => h.replace(/<[^>]+>/g, '').replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, x, n) => (n ? SIGN[n.toLowerCase()] || m : String.fromCodePoint(d ? +d : parseInt(x, 16))));
function fromHtml(html, tables) {
  const lines = (h) => words(h.replace(/\s+/g, ' ').replace(/<br\b[^>]*>|<\/(?:p|h\d|li|div)>/gi, '\n'));
  let h = html.replace(/<(head|style)\b[\s\S]*?<\/\1>/gi, '');
  for (let was = ''; was !== h;) {                           // the innermost table first
    was = h;
    h = h.replace(/<table\b[^>]*>((?:(?!<table\b)[\s\S])*?)<\/table>/i, (_m, t) => {
      const num = (a, n) => +(new RegExp(`${n}="?(\\d+)`, 'i').exec(a) || [])[1] || 1;
      const rows = [...t.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<(t[dh])\b([^>]*)>([\s\S]*?)<\/\1>/gi)].map((c) => ({ t: lines(c[3]).trim(), s: num(c[2], 'colspan'), d: num(c[2], 'rowspan'), b: /<b>/i.test(c[3]), h: /h/i.test(c[1]) ? 1 : 0 })));
      const b = rows.some((r) => r.some((c) => c.t.includes('\u0001') || c.t.length > 600)) ? null : blocksOf(rows);
      return b ? `<p>\u0001${tables.push(b) - 1}</p>` : t.replace(/<\/t[dh]>/gi, '</p>');
    });
  }
  return lines(h);
}

async function docBlocks(file) {
  const name = path.basename(file).replace(/\.\w+$/, '');
  if (/\.(?:md|markdown)$/i.test(file)) return noteBlocks(fs.readFileSync(file, 'utf8'), name);
  const tables = [];
  const text = /\.txt$/i.test(file) ? fs.readFileSync(file, 'utf8') : fromHtml(await run('/usr/bin/textutil', ['-convert', 'html', '-stdout', file]), tables);
  const out = [];
  for (const p of text.split(/\n+/)) {
    const m = /^\u0001(\d+)$/.exec(p.trim());
    if (m) { out.push(...tables[+m[1]]); continue; }
    const t = p.replace(/\s+/g, ' ').replace(/^[•·▪◦-]\s*/, '').trim();
    if (!/[\p{L}\p{N}]/u.test(t)) continue;
    out.push({ i: -1, kind: t.length < 70 && !/[.!?:;,]$/.test(t) ? 'h' : 'p', l: 2, text: t });
  }
  return out.filter((b, n) => b.kind !== 'h' || (out[n + 1] && out[n + 1].kind !== 'h') || n === 0);
}

// Lines of a PDF, { t, p page, y from the top 0..1, x, w, s type size, b bold }, to headings and paragraphs.
const MARK = /^(?:[•·▪◦‣o–-]|\(?(?:\d{1,2}|[a-z])[.)]|\d+(?:\.\d+)+\.?)$/;
const TITLED = /^table\s+[\dIVX]+/i;
const END = /^(?:\d+\.?\s+)?(?:references|bibliography|works cited)$/i;
const CONTENTS = /^(.{3,}?)\s*(?:\.\s?){4,}\s*[\divxl]*$/i;        // "2. Scope ........ 7"
const plain = (t) => t.toLowerCase().replace(/^(?:section|chapter)\s+/, '').replace(/[^\p{L}\p{N}]/gu, '');
function paper(lines, marks = []) {
  if (!lines.length) return [];
  // the document's own list of headings: its bookmarks, or the contents page
  const named = new Map();
  const depth = (t) => { const m = /^(\d+(?:\.\d+)*)\.?\s/.exec(t); return m ? Math.min(6, m[1].split('.').length + 1) : 2; };
  for (const m of marks) if (plain(m.t).length > 2) named.set(plain(m.t), Math.min(6, m.l + 1));
  if (!marks.length) for (const l of lines) { const m = CONTENTS.exec(l.t.trim()); if (m) named.set(plain(m[1]), depth(m[1])); }
  const sizes = new Map();
  for (const l of lines) sizes.set(l.s, (sizes.get(l.s) || 0) + l.t.length);
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
  const pages = Math.max(...lines.map((l) => l.p));
  // the same words at the top or bottom of many pages: running headers, footers, page numbers
  const edge = (l) => l.y < 0.08 || l.y > 0.91, key = (l) => l.t.toLowerCase().replace(/\d+/g, '#').trim();
  const seen = new Map();
  for (const l of lines) if (edge(l)) seen.set(key(l), (seen.get(key(l)) || new Set()).add(l.p));
  const keep = lines.filter((l) => /[\p{L}\p{N}]/u.test(l.t) && l.x < 0.95 && l.h < 0.3 && !/^(?:arxiv:|doi:)/i.test(l.t) && !CONTENTS.test(l.t.trim()) && !(edge(l) && (/^(?:page )?[\divxlc]+(?: (?:of|\/) \d+)?$/i.test(l.t.trim()) || (pages > 2 && seen.get(key(l)).size >= Math.max(2, pages * 0.25))))
    && !(l.s < body * 0.87 && !(l.p === 1 && l.y < 0.3)));   // footnotes, captions, small print
  // tables first: their rows go in as they are, and a line that belongs to one is not writing any more
  const inside = new Map(), titled = new Set();
  for (let p = 1; p <= pages; p++) {
    const here = lines.filter((l) => l.p === p && !CONTENTS.test(l.t.trim()) && l.h < 0.3 && !(edge(l) && pages > 2 && seen.get(key(l)).size >= Math.max(2, pages * 0.25))), items = [];
    for (const l of here) {
      if (l.s > body * 1.12 && l.t.length < 100) continue;                    // a heading
      const bits = (l.bits || [{ t: l.t, x: l.x, w: l.w }]).slice();
      if (bits.length > 1 && MARK.test(bits[0].t)) { const [a, b] = bits; bits.splice(0, 2, { t: `${a.t} ${b.t}`, x: a.x, w: b.x + b.w - a.x }); }       // a bullet or a number and its words
      for (const b of bits) items.push({ ...b, y: l.y, h: Math.min(l.h, l.s / 500 || l.h), b: l.b, line: l });
    }
    for (const g of grids(items)) {
      const mine = [...new Set(g.items.map((x) => x.line))].sort((a, b) => a.y - b.y);
      const near = here.filter((l) => TITLED.test(l.t.trim()) && !mine.includes(l) && (g.top - l.y > 0 ? g.top - l.y < 0.09 : l.y - g.bottom < 0.05)).sort((a, b) => Math.abs(a.y - g.top) - Math.abs(b.y - g.top))[0];
      let name = near ? near.t.trim() : '';                  // a title over two or three lines, up to the end of its first sentence
      if (near) for (let k = here.indexOf(near) + 1, last = near; k < here.length && k < here.indexOf(near) + 3 && !/[.:]\s*$/.test(name.slice(12)) && !mine.includes(here[k]) && here[k].y > last.y && here[k].y - last.y < 2.2 * last.h && here[k].s === near.s; k++) { name += ' ' + here[k].t.trim(); last = here[k]; titled.add(last); }
      name = (/^table\s+[\dIVX.]+.{12,}?[.!?](?=\s+\p{Lu})/iu.exec(name) || [name])[0];
      const rows = g.down ? g.down.map((text) => ({ i: -1, kind: 'p', l: 0, text, page: p, spots: [{ c: 0, page: p, y: g.top }] })) : blocksOf(g.rows, near ? name.replace(/^(table\s+[\dIVX.]+)\s*[:.|–-]*\s*/i, '$1, ').replace(/, $/, '') : '', (n) => ({ page: p, spots: [{ c: 0, page: p, y: g.ys[n] }] }));
      if (!rows) continue;
      if (near) titled.add(near);
      mine.forEach((l, n) => inside.set(l, n ? [] : rows));
    }
  }
  const flow = inside.size ? lines.filter((l) => inside.has(l) || (keep.includes(l) && !titled.has(l))) : keep;
  const wide = [...keep.map((l) => l.w)].sort((a, b) => a - b)[Math.floor(keep.length * 0.8)] || 1;
  const out = [];
  let cur = null, prev = null, ended = false;
  const push = () => { if (cur) { cur.text = cur.text.replace(/\s+/g, ' ').replace(/\s?\[\d+(?:[,–-]\s?\d+)*\]/g, '').trim(); if (cur.text.length > 1) out.push(cur); } cur = null; };
  for (const l of flow) {
    if (inside.has(l)) { const rows = inside.get(l); if (rows.length && !ended) { push(); out.push(...rows); prev = null; } continue; }
    const t = l.t.trim(), words = t.split(/\s+/).length;
    const big = l.s > body * 1.12, strong = l.b && words <= 12 && !/[.,;]$/.test(t), numbered = /^\d{1,2}(?:\.\d{1,2})*\.?\s+\p{Lu}/u.test(t) && words <= 10 && (l.b || big);
    const listed = named.get(plain(t)) || (named.size && [...named].find(([k]) => /^\d/.test(k) ? k.replace(/^\d+/, '') === plain(t) && plain(t).length > 5 : /^\d/.test(plain(t)) && plain(t).replace(/^\d+/, '') === k && k.length > 5) || [])[1];
    const label = /^(?:abstract|keywords|summary|executive summary|introduction|preface|foreword|acknowledge?ments?|conclusions?)$/i.test(t);
    const head = (listed || label || ((big || strong || numbered) && !(named.size > 4 && !big))) && words <= 25;
    if (head) {
      if (END.test(t)) { push(); ended = true; prev = l; continue; }
      ended = ended && !/^(?:appendix|[A-Z]\.?\s)/i.test(t);
      const level = listed || label ? listed || 2 : l.s > body * 1.6 ? 1 : l.s > body * 1.25 ? 2 : 3;
      if (cur && cur.kind === 'h' && prev && prev.s === l.s && prev.p === l.p && l.y - prev.y < 0.05 && !/^\d/.test(t)) cur.text += ' ' + t;       // a heading over two lines
      else { push(); cur = { i: -1, kind: 'h', l: level, text: t, page: l.p, spots: [{ c: 0, page: l.p, y: l.y }] }; }
      prev = l; continue;
    }
    if (ended || /^(?:figure|fig\.|table)\s+\d+\s*[:.|]/i.test(t)) { prev = l; continue; }
    const bullet = /^[•·▪◦‣–-]\s+|^\(?\d{1,2}[.)]\s+/.test(t);
    const same = prev && prev.p === l.p, gap = same ? l.y - prev.y : 0;
    const fresh = !cur || cur.kind === 'h' || bullet || (same && gap > (prev.h || 0.015) * 2.1)
      || (/[.!?:”"]$/.test(cur.text) && (prev.w < wide * 0.82 || (same && l.x - prev.x > 0.015 && l.x - prev.x < 0.08)));
    if (fresh) { push(); cur = { i: -1, kind: bullet ? 'li' : 'p', l: 0, text: t.replace(/^[•·▪◦‣–-]\s+/, ''), page: l.p, spots: [{ c: 0, page: l.p, y: l.y }] }; }
    else { cur.spots.push({ c: cur.text.length, page: l.p, y: l.y }); cur.text = /\p{L}[-‐]$/u.test(cur.text) && /^\p{Ll}/u.test(t) ? cur.text.slice(0, -1) + t : cur.text + ' ' + t; }
    prev = l;
  }
  push();
  // before the abstract: names and addresses. Contents pages are lists of headings, not reading.
  const a = out.findIndex((b) => b.kind === 'h' && /^abstract$/i.test(b.text));
  if (a > 1 && out[a].page <= 2) { const t = out.slice(0, a).filter((b) => b.kind === 'h').sort((x, y) => x.l - y.l)[0]; out.splice(0, a, ...(t ? [{ ...t, l: 1 }] : [])); }
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i].kind === 'h' && /^(?:table of )?contents$|^list of (?:figures|tables)$/i.test(out[i].text)) { let n = 1; while (out[i + n] && out[i + n].kind !== 'h') n++; out.splice(i, n); }
    else if (out[i].kind === 'tr') continue;
    else if (/^[∗*†‡§]\s?\p{Lu}/u.test(out[i].text) || (out[i].text.length < 160 && /\S+@\S+\.\w+/.test(out[i].text) && !/[.!?]$/.test(out[i].text))) out.splice(i, 1);
  }
  return out.filter((b, n) => b.kind !== 'h' || (out[n + 1] && (out[n + 1].kind !== 'h' || out[n + 1].l > b.l)) || n === 0);
}

// "the PDF called attention is all you need": by name, through Spotlight
async function findFile(name) {
  const words = (String(name).toLowerCase().match(/[a-z0-9]{2,}/g) || []).filter((w) => !/^(?:the|my|on|in|of|and|file|pdf|document|word|doc|laptop|mac|computer|called|named)$/.test(w)).slice(0, 8);
  if (!words.length) return null;
  const q = words.map((w) => `kMDItemFSName == "*${w}*"cd`).join(' && ');
  let out = '';
  try { out = await run('/usr/bin/mdfind', ['-onlyin', os.homedir(), `(${q})`]); } catch (_) { return null; }
  const hits = out.split('\n').filter((f) => f && (isPdf(f) || isDoc(f)) && !isPrivate(f) && !/\/(?:Library|node_modules|\.Trash|\.git)\//.test(f));
  const when = (f) => { try { const s = fs.statSync(f); return Math.max(s.atimeMs, s.mtimeMs); } catch (_) { return 0; } };
  return hits.sort((a, b) => (isPdf(b) - isPdf(a)) || path.basename(a).length - path.basename(b).length || when(b) - when(a))[0] || null;
}

module.exports = { isPdf, isDoc, isPrivate, docBlocks, paper, findFile };
