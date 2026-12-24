// Reads what is on your screen aloud: gets the text of the window in front, begins with what you can see, speaks it
// sentence by sentence, scrolls the window along, and keeps your place when you pause.
const { pick, sentences, withPictures } = require('./pick');
const { paragraphs, worth, prose, asPdf, looksLike } = require('./picture');
const { decide, answer, fit, tokens } = require('./where');
const { visible, about: aboutWhat, score, songTable, library, sameSong } = require('./screen');
const { prepare, expand, blocksOf, grids } = require('./table');
const { readNote } = require('./note');
const { isChat, pickChat } = require('./chat');
const { isPdf, isDoc, isPrivate, docBlocks, paper, findFile } = require('./file');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { GUARDED_APPS } = require('../screen/guard');

const AHEAD = 3;                     // sentences made before they are needed, so there are no gaps
const BROWSER = /^(?:Brave|Google Chrome|Chromium|Safari|Arc|Firefox|Microsoft Edge|Vivaldi|Opera|Orion|Dia)/i;
const PRIVATE = /\b(?:private browsing|incognito|inprivate|private window|new private tab)\b|\(private\)|\bprivate (?:window )?with tor\b/i;
const REST = { h: 0.55, p: 0.4, li: 0.25 };                  // quiet after a block, in seconds
const SLIVER = 5;                    // words outside the visible part are reported as a strip 0 or 1 high at its edge
const HOLD = 7000;                   // you scrolled: she leaves the page alone this long, then follows again
const spoken = (b) => b.parts || (b.one ? [b.text] : sentences(b.text));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// a page that is no article (a dashboard, a list, a message): the words from the first one you can see, without menus
function screenful(page, seen) {
  const body = page.blocks.map((b, i) => ({ ...b, i })).filter((b) => !b.z.some((z) => ['nav', 'aside', 'dialog', 'footer', 'header'].includes(z)) && (b.k === 'tr' || /\p{L}{2,}/u.test(b.t)));
  const a = body.findIndex((b) => seen(b));
  const near = body.filter((b) => seen(b)).reduce((n, b) => n + b.t.length, 0);
  return a < 0 || near < 60 ? [] : body.slice(a, a + 400).filter((b) => b.t.length > 12 || b.k === 'h' || b.k === 'tr').map((b) => ({ i: b.i, kind: b.k, l: b.l, text: b.t, row: b.row }));
}

// the words of a picture: tables row by row, and what stands above and below them as paragraphs.
// whole: it is a look at a whole window, so buttons and labels are left out
function inPicture(lines, whole = false) {
  const say = (part) => (whole ? prose(paragraphs(part)) : paragraphs(part)).map((text) => ({ i: -1, kind: 'p', text }));
  const found = grids(lines), out = [];
  let from = -1;
  for (const g of found) {
    const rows = g.down ? g.down.map((text) => ({ i: -1, kind: 'p', text })) : blocksOf(g.rows, '', undefined, 'nothing seen');
    if (!rows) continue;
    const mine = new Set(g.items);
    out.push(...say(lines.filter((l) => l.y >= from && l.y + l.h / 2 < g.top && !mine.has(l))), ...rows);
    from = g.bottom - 0.002;
  }
  return out.length ? [...out, ...say(lines.filter((l) => l.y >= from))] : say(lines);
}

// A few selected words left over from a double click are not a request to read only those. They count when you say so,
// when they make at least a sentence, or when the window has nothing more to read.
const POINTS = /\b(?:select\w*|highlight\w*|marked)\b/i;
function leftover(page, text, high) {
  const s = String(page.selected || '').trim();
  if (!s || POINTS.test(text)) return false;
  const all = page.blocks.reduce((n, b) => n + b.t.length, 0);
  if (all < s.length * 3 + 200) return false;
  if (s.length < 60) return true;
  const at = page.blocks.find((b) => b.t.length > 20 && (s.includes(b.t.slice(0, 60)) || b.t.includes(s.slice(0, 60))));
  return !!at && at.y > -90000 && (at.y > high || at.y + at.h < 0) && s.length < 400;       // out of sight: you forgot about it
}

class Reader {
  // hooks: targets() -> windows front to back, each { pid, owner, name }; say(text, mood); changed(); log()
  constructor(voice, helper, hooks) {
    this.voice = voice; this.helper = helper; this.hooks = hooks;
    this.state = 'off';              // off, finding, asking (where to start), reading, paused
    this.follow = true;              // scroll the page along (your choice in the menu)
    this.askLong = false;            // long page and you did not say which part: she asks instead of starting with what you see (your choice in the menu)
    this.textless = new Set();       // apps that give no text, only a picture of it
    this.reset();
  }
  reset() { this.open_ = true; this.part = ''; this.partEnd = 0; this.options = []; this.back_ = null; this.sent = []; this.lines = []; this.at = 0; this.epoch = 0; this.pid = 0; this.title = ''; this.shownLine = -1; this.lastY = null; this.hold = 0; this.seen = new Set(); this.more = true; this.by = 'block'; this.redrawn = false; this.scan = null; this.endsAt = 0; this.long = new Map(); this.looked = false; this.list = null; this.job = null; }       // by: how the window is followed: block (web page), words (note, PDF in a browser), sheet (PDF in Preview)
  set(state) { this.state = state; this.hooks.changed(state); }
  get active() { return this.state === 'reading' || this.state === 'paused'; }

  // The window in front is read. Only if it holds no article is a browser window behind it tried.
  // src: what you named ("read the PDF", "read what Claude said", "the PDF called ..."), see words.js
  // text: your whole sentence, to find the window it is about among everything you can see
  async start(want = {}, src = null, text = '') {
    const wins = visible(await this.hooks.targets());
    this.asked = text;
    if (src && src.file) {
      const f = await findFile(src.file);
      if (!f) return { ok: false, why: 'nofound' };
      if (isPrivate(f)) return { ok: false, why: 'guarded' };
      const w = await this.hooks.show(f);                    // put it on your screen first, then read it there
      return w ? this.open(w, want, f, true) : { ok: false, why: 'nofile' };
    }
    const named = src && wins.find((w) => src.app.test(w.owner) || (src.title && src.title.test(w.name)));
    if (src && (src.kind === 'songs' || want.songs || want.lists)) return named ? this.songs(named, want) : { ok: false, why: 'nosongs' };
    let front = named || wins[0];
    if (!named && (!src || src.words)) {
      const q = src ? src.words : aboutWhat(text), w = q.length && await this.windowAbout(wins, q);
      if (w) front = w; else if (src && src.must) return { ok: false, why: 'notopen' };
      if (w && w !== wins[0]) this.hooks.log('read: another window fits your words');
    } else if (src && src.must && !named) return { ok: false, why: 'notopen' };
    if (src && !src.file && /Claude|ChatGPT/i.test(src.app.source)) want = { newest: true, ...want };
    let r = await this.open(front, want);
    if (!r.ok && r.why === 'few') {
      r = await this.lookAtWindow(front);
      if (!r.ok && r.why !== 'stopped') { this.hooks.log(`read: little text in ${front.owner}, and looking did not help (${r.why})`); r = await this.open(front, want, '', true); }
    }
    if (!r.ok && r.why === 'noarticle') { const q = await this.lookAtWindow(front); if (q.ok || q.why === 'stopped') return q; }       // its words are a picture: a photo, a scan, a drawing app
    if (!r.ok && r.why === 'noarticle' && !named) {
      // nothing to read in front: the other windows you can see, a browser first
      const others = wins.slice(1).filter((w, n, a) => w.pid !== front.pid && w.h > 300 && a.findIndex((x) => x.pid === w.pid) === n && !GUARDED_APPS.some((g) => g.test(w.owner)) && !PRIVATE.test(w.name));
      for (const w of others.sort((a, b) => BROWSER.test(b.owner) - BROWSER.test(a.owner)).slice(0, 2)) { const q = await this.open(w, want, '', true); if (q.ok || q.why === 'stopped') { r = q; break; } }
    }
    return r;
  }

  // the window that shows what you named. The one in front wins when it fits as well as any other; null when none does
  async windowAbout(wins, q) {
    let best = null;
    for (const w of wins.slice(0, 6)) {
      if (GUARDED_APPS.some((g) => g.test(w.owner)) || PRIVATE.test(w.name)) continue;
      let s = score(q, `${w.owner} ${w.name}`);
      if (s < 1) {
        const page = this.textless.has(w.pid) ? { blocks: [] } : await this.helper.ask('blocks', { pid: w.pid });
        let shown = page.error || page.password ? '' : page.blocks.filter((b) => b.y > -20 && b.y < page.height).map((b) => b.t).join(' ');
        if (!page.error && !page.password && shown.length < 20) {       // it gives no text (Spotify, some games): look at it
          if (page.nodes < 60) this.textless.add(w.pid);
          const r = await this.helper.ask('picture', { pid: w.pid }, 40000);
          if (!r.error) shown = r.lines.map((l) => l.t).join(' ');
        }
        s = Math.max(s, score(q, shown));
      }
      if (s >= 0.6 && (!best || s > best.s + 0.25)) best = { w, s };
      if (best && best.s >= 1) break;
    }
    this.helper.ask('rest');
    return best && best.w;
  }

  // the songs of the playlist that is open, or the playlists you have. Spotify gives no text, so she looks at its window,
  // only at that window, on this Mac. She starts at the top and scrolls it along while she reads.
  async songs(w, want) {
    if (this.state === 'finding') return { ok: false, why: 'stopped' };
    this.voice.stopSpeaking(); this.reset(); this.set('finding');
    const fail = (why, says) => { this.helper.ask('rest'); this.set('off'); return says ? { ok: true, says } : { ok: false, why }; };
    this.pid = w.pid;
    this.hooks.looking();
    const high = w.h || 1000;
    if (!want.lists && this.follow) { await this.helper.ask('wheel', { pid: w.pid, x: 0.45, y: 0.6, by: -8000 }); await wait(700); }
    // the middle first, which is quicker; the whole window when the list is not there
    let r = await this.lookAt(want.lists ? [0, 0, 0.3, 1] : [0.14, 0.04, 0.5, 0.9]), t = r.error || want.lists ? null : songTable(r.lines, high);
    if (!r.error && !want.lists && !(t && t.rows.length) && this.state === 'finding') { r = await this.lookAt([0, 0, 1, 1]); t = r.error ? null : songTable(r.lines, high); }
    if (this.state !== 'finding') return { ok: false, why: 'stopped' };
    if (r.error) return fail(r.error === 'noshot' ? 'noshot' : 'failed');
    const mine = library(r.lines), all = (l) => l.slice(0, 8).join(', ').replace(/, ([^,]+)$/, ', and $1');
    if (want.lists) return mine.length ? fail('', `I can see ${mine.length === 1 ? 'one playlist' : mine.length + ' playlists'}: ${all(mine)}.`) : fail('nosongs');
    this.hooks.log(`read: songs, ${r.lines.length} lines seen, ${t ? t.rows.length : 'no'} songs`);       // counts only
    if (!t || !t.rows.length) return fail('', `No playlist is open in Spotify.${mine.length ? ` I can see ${all(mine)}.` : ''} Open one and ask me again.`);
    if (want.named && t.title && fit(tokens(want.named), tokens(t.title)) < 0.5 && !t.title.toLowerCase().includes(want.named)) return fail('', `${t.title} is open now, not ${want.named}. Open that one and ask me again.`);
    this.title = ''; this.more = false; this.looked = false;
    this.list = t.ended || !this.follow ? null : { col: t.col, high, rows: t.rows = t.rows.filter((s, n) => !t.rows.slice(0, n).some((o) => sameSong(o, s))), left: t.count, x: t.col.x, y: Math.min(0.145, t.top), misses: 0 };
    if (this.list && t.count && t.rows.length >= t.count) this.list = null;
    this.add([{ i: -1, kind: 'p', text: `${t.title || 'This playlist'}${t.count ? `, ${t.count} song${t.count === 1 ? '' : 's'}` : ''}.` }, ...t.rows.map((s) => this.song(s))]);
    for (const l of this.lines) l.still = true;
    return this.settle({ whole: true });
  }
  // the words in one piece of the window (x, y, width, height, as parts of it), with their places in the whole window
  async lookAt(p) {
    const r = await this.helper.ask('picture', { pid: this.pid, ask: true, piece: p }, 40000);
    return r.error ? r : { lines: r.lines.map((l) => ({ ...l, x: p[0] + l.x * p[2], y: p[1] + l.y * p[3], w: l.w * p[2], h: l.h * p[3] })) };
  }
  song(s) { return { i: -1, kind: 'li', text: `${s.title}${s.by ? `, by ${s.by}` : ''}.`, again: true, one: true }; }
  // the next songs, while she is still reading the ones before
  async moreSongs() {
    const L = this.list;
    const r0 = await this.helper.ask('wheel', { pid: this.pid, x: 0.45, y: 0.6, by: Math.round(L.high * (L.began ? 0.55 : 0.5)) });
    L.began = true;
    if (r0.error) { this.list = null; return []; }           // another window lies over it
    await wait(700);
    const p = [Math.max(0, L.col.x - 0.045), 0.06, 0.26, 0.86];      // only the column with the titles: quicker
    const r = await this.lookAt(p), t = r.error ? null : songTable(r.lines, L.high, L.col, L.y);
    if (!t) { this.list = null; return []; }
    const fresh = t.rows.filter((s, n) => !L.rows.slice(-25).some((o) => sameSong(o, s)) && !t.rows.slice(0, n).some((o) => sameSong(o, s)));
    L.rows.push(...fresh);
    if (t.ended || (L.left && L.rows.length >= L.left) || (!fresh.length && ++L.misses > 1) || L.rows.length > 2000) this.list = null;
    return fresh.map((s) => this.song(s));
  }

  async open(w, want, file = '', scraps = false) {
    if (this.state === 'finding') return { ok: false, why: 'stopped' };
    this.voice.stopSpeaking(); this.reset(); this.set('finding');
    const fail = (why) => { this.helper.ask('rest'); this.set('off'); return { ok: false, why }; };
    if (!w) return fail('nowindow');
    if (GUARDED_APPS.some((r) => r.test(w.owner)) || PRIVATE.test(w.name)) return fail('guarded');
    const about = await this.helper.ask('window', { pid: w.pid });
    if (about.error) return fail(about.error);
    if (PRIVATE.test(about.title) || PRIVATE.test(about.page)) return fail('guarded');
    this.pid = w.pid; this.pageTitle = about.page || about.title; this.url = about.url;
    const obsidian = /^Obsidian$/i.test(w.owner);
    if (!about.web && isPdf(file || about.doc)) {             // Preview: its own description of a long PDF takes half a minute, and only the pages' places are needed
      const sel = file ? '' : String((await this.helper.ask('selected', { pid: w.pid })).selected || '').trim();
      if (this.state !== 'finding') return { ok: false, why: 'stopped' };
      if (sel.length < 2) return this.openFile(file || about.doc, want, { onPage: +(/\bPage (\d+) of \d+/i.exec(about.title) || [])[1] || 0 });
      this.more = false; this.add(sel.split(/\n{2,}/).map((t) => ({ i: -1, kind: 'p', text: t.replace(/\s+/g, ' ').trim() })).filter((b) => b.text));
      return this.settle({ whole: true });
    }
    const page = await this.helper.ask('blocks', { pid: w.pid, editor: obsidian });
    if (page.error) return fail(page.error);
    prepare(page);
    if (leftover(page, this.asked || '', page.height || 800)) { page.selected = ''; this.hooks.log('read: a few words left selected, not only those'); }
    const chosen = file ? '' : String(page.selected || '').trim();
    this.high = page.height || 800;
    const shown = /\bPage (\d+) of \d+/i.exec([about.title, ...page.blocks.slice(0, 60).map((b) => b.t)].join(' | '));       // which page of a PDF is on screen
    if (!chosen && isChat(w.owner, about.url)) {
      const got = pickChat(page, { back: want.back || 0, all: !!(want.whole || want.here), looking: !want.newest && !want.back });
      if (this.state !== 'finding') return { ok: false, why: 'stopped' };
      if (got.length) {
        this.title = ''; this.more = false;
        this.add(withPictures(got, page.images, page.height));
        this.hooks.log(`read: conversation, ${got.length} blocks`);
        return this.settle(want, want.here ? this.inView(page.blocks) : 0, false);
      }
    }
    if (!chosen) {
      file = file || about.doc || (/^file:/.test(about.url) ? decodeURIComponent(new URL(about.url).pathname) : '');
      if (file && (isPdf(file) || (isDoc(file) && !page.blocks.length))) return this.openFile(file, want, { page, onPage: shown ? +shown[1] : 0 });
      if (/^https?:\/\/[^?#]+\.pdf(?:[?#]|$)|^https?:\/\/arxiv\.org\/pdf\//i.test(about.url)) return this.openWebPdf(about.url, want, page);
    }
    if (obsidian && !chosen) {
      let note = null;
      try { note = readNote(about.title); } catch (e) { this.hooks.log('read: note file', e.code || 'failed'); return fail('nofile'); }
      if (note && note.private) return fail('guarded');
      this.redrawn = true;
      if (note && note.pdf) return this.openFile(note.pdf, want, { page });
      if (!note || !note.blocks.length) return fail('noarticle');
      if (this.state !== 'finding') return { ok: false, why: 'stopped' };
      this.title = note.name; this.more = false; this.by = 'words'; this.redrawn = true;
      this.add(note.blocks);
      this.hooks.log(`read: note, ${note.blocks.length} blocks`);
      this.match(page.blocks);
      return this.settle(want, this.inView(page.blocks));
    }
    if (this.state !== 'finding') return { ok: false, why: 'stopped' };
    if (page.inside) this.pageTitle = page.inside;          // the words are in a page inside the page: a course, a document
    let got = pick(page, this.pageTitle), loose = false;
    if (page.password && !got.selected && got.blocks.length < 4) return fail('guarded');       // a sign-in page, not an article
    const seenNow = (b) => b.y > -8 && b.y < this.high && b.h > SLIVER;
    const plain = !Object.keys(want).some((k) => k !== 'newest' && k !== 'here');
    if (!got.selected && (!got.blocks.length || (plain && !got.blocks.some((b) => page.blocks[b.i] && seenNow(page.blocks[b.i]))))) {
      const rest = screenful(page, seenNow);                 // not an article, or you scrolled away from it: read what is in front of you
      if (rest.length) loose = !!(got = { title: '', skipped: [], blocks: rest });
    }
    // a big window with only a line or two of text: the rest is drawn, so it is better to look at it
    if (loose && !scraps && w.h > 400 && got.blocks.reduce((n, b) => n + b.text.length, 0) < 200) return fail('few');
    if (!got.blocks.length) return fail('noarticle');
    this.more = !got.selected && !loose && about.web;
    this.title = got.title || this.pageTitle;
    this.add(got.selected ? got.blocks : withPictures(got.blocks, page.images, page.height));
    this.hooks.log(`read: ${got.blocks.length} blocks picked, ${got.skipped.length} left out, ${page.nodes} looked at, ${this.lines.reduce((n, l) => n + l.text.length, 0)} letters, ${w.owner}${got.selected ? ', your selection' : loose ? ', what is in view' : ''}`);      // counts only, never the text
    if (got.selected) return this.settle({ whole: true }, 0);                                 // you already chose the words
    return this.settle(want, this.inView(page.blocks));
  }

  // a PDF or document you have open: the clean words come from the file, the place comes from the window, which she scrolls
  async openFile(file, want, { page = null, onPage = 0 } = {}) {
    const fail = (why) => { this.helper.ask('rest'); this.set('off'); return { ok: false, why }; };
    if (this.state !== 'finding') { this.voice.stopSpeaking(); this.reset(); this.set('finding'); }
    if (isPrivate(file)) return fail('guarded');
    let blocks;
    try {
      if (isPdf(file)) {
        const r = await this.helper.ask('pdf', { file }, 60000);
        if (r.error) return fail(r.error === 'nofile' ? 'nofile' : r.error === 'locked' ? 'guarded' : 'failed');
        blocks = paper(r.lines, r.marks);
        if (!blocks.length) {                                // scanned pages: pictures of words. One now, the rest while she reads
          const s = this.by === 'block' && !onPage ? await this.helper.ask('sheet', { pid: this.pid }) : { error: 1 };
          const on = onPage || (s.error ? 1 : (s.pages.find((p) => p.y + p.h > s.window * 0.3) || { p: 1 }).p);
          this.scan = { file, next: on, pages: r.pages };
          blocks = await this.scanMore();
          if (!blocks.length) blocks = await this.scanMore();
          if (!blocks.length) return fail('scanned');
        }
      } else blocks = await docBlocks(file);
    } catch (e) { this.hooks.log('read: file', e.code || 'failed'); return fail('nofile'); }
    if (!blocks.length) return fail('noarticle');
    if (this.state !== 'finding') return { ok: false, why: 'stopped' };
    this.title = blocks[0].kind === 'h' && blocks[0].l === 1 ? blocks[0].text : path.basename(file).replace(/\.\w+$/, ''); this.more = false;
    this.add(blocks);
    this.hooks.log(`read: ${isPdf(file) ? 'PDF' : 'document'}, ${blocks.length} blocks`);
    let at = onPage ? Math.max(0, this.lines.findIndex((l) => l.page >= onPage)) : 0;
    const sheet = isPdf(file) ? await this.helper.ask('sheet', { pid: this.pid }) : { error: 'nosheet' };
    if (!sheet.error) { this.by = 'sheet'; this.high = sheet.window; at = this.from((l) => this.onSheet(sheet, l)); }
    else if (page) { this.by = 'words'; if (this.match(page.blocks)) at = this.inView(page.blocks); }
    this.hooks.log(`read: following by ${this.by}`);
    return this.settle(want, at);
  }
  async scanMore() {
    const s = this.scan;
    if (!s || s.next > s.pages) { this.scan = null; return []; }
    const r = await this.helper.ask('scan', { file: s.file, from: s.next, count: s.begun ? 2 : 1 }, 60000);
    s.next += s.begun ? 2 : 1; s.begun = true;
    if (s.next > s.pages) this.scan = null;
    return r.error ? [] : paper(asPdf(r.lines));
  }

  // "can you read this picture", "what is in this photo": the biggest picture you can see. Without one, what the window shows.
  // Resolves to { ok, says } when there is something to say instead of words to read
  async picture(want = {}) {
    const w = (await this.hooks.targets())[0];
    return this.lookAtWindow(w, { describe: true, ...want });
  }
  async lookAtWindow(w, want = null) {
    if (this.state === 'finding') return { ok: false, why: 'stopped' };
    this.voice.stopSpeaking(); this.reset(); this.set('finding');
    const fail = (why) => { this.helper.ask('rest'); this.set('off'); return { ok: false, why }; };
    if (!w) return fail('nowindow');
    if (GUARDED_APPS.some((r) => r.test(w.owner)) || PRIVATE.test(w.name)) return fail('guarded');
    const about = await this.helper.ask('window', { pid: w.pid });
    if (about.error) return fail(about.error);
    if (PRIVATE.test(about.title) || PRIVATE.test(about.page)) return fail('guarded');
    this.pid = w.pid;
    let best = null;
    if (!about.web && isPdf(about.doc)) await this.helper.ask('sheet', { pid: w.pid });      // only to know which part of the window is the page
    else {
      const page = await this.helper.ask('blocks', { pid: w.pid });
      if (page.password) return fail('guarded');
      const shown = (p) => Math.max(0, Math.min(page.height, p.y + p.h) - Math.max(0, p.y)) * p.w;
      best = want && (page.images || []).filter((p) => shown(p) > 12000).sort((a, b) => shown(b) - shown(a))[0];
    }
    if (this.state !== 'finding') return { ok: false, why: 'stopped' };
    const r = await this.helper.ask('picture', { pid: w.pid, ask: !!want, describe: !!want, ...(best ? { pic: best.pic, scroll: best.h < 900, part: true } : {}) }, 40000);
    if (this.state !== 'finding') return { ok: false, why: 'stopped' };
    if (r.error) return fail(r.error === 'noshot' ? 'noshot' : 'noarticle');
    const list = inPicture(r.lines, !best);
    this.hooks.log(`read: picture, ${r.lines.length} lines of words`);       // a count only
    const looks = best ? looksLike(best.alt, r.looks) : '';
    if (!worth(list.map((b) => b.text))) return want && looks ? (fail(''), { ok: true, says: `${looks.replace(/[.\s]+$/, '')}. I see no words in it.` }) : fail(want ? 'nowords' : 'noarticle');
    this.title = ''; this.more = false; this.looked = true;
    this.add([...(want && want.what && looks ? [{ i: -1, kind: 'p', text: looks.replace(/[.\s]+$/, '') + '.' }, { i: -1, kind: 'p', text: 'It says:' }] : []), ...list]);
    for (const l of this.lines) l.still = true;
    return this.settle(want && want.table !== undefined ? want : { whole: true });
  }

  // a picture in the middle of what she is reading: its words are read in its place. Already in view: at once, ahead of time.
  // Otherwise she finishes her sentence, scrolls to it, and looks. Pictures without words are passed by.
  async readPicture(n, live) {
    const l = this.lines[n];
    const ask = (scroll) => this.helper.ask('picture', l.file ? { file: l.file } : { pid: this.pid, pic: l.pic, scroll }, 40000);
    let r = await ask(false);
    if (r.error === 'offscreen' && this.follow) {
      await this.spoken(live);
      if (!live()) return;
      this.moving = true;
      try { r = await ask(true); } finally { this.moving = false; }
      this.lastY = null;                                     // that scroll was hers, not yours
    }
    if (!live() || this.lines[n] !== l) return;
    l.on = false; l.done = true;
    const list = r.error ? [] : inPicture(r.lines);
    if (!worth(list.map((b) => b.text))) { this.hooks.log('read: picture passed by', r.error || 'no words'); return; }
    const was = this.lines;
    this.lines = [];
    this.add([{ i: -1, kind: 'p', text: 'This picture says:', again: true }, ...list]);
    const fresh = this.lines.map((x) => ({ ...x, still: true, first: false, on: true }));
    this.lines = [...was.slice(0, n + 1), ...fresh, ...was.slice(n + 1)];
    if (this.partEnd > n) this.partEnd += fresh.length;
    this.hooks.log(`read: words in a picture, ${fresh.length} sentences`);
  }
  // everything she has been given to say has been said
  async spoken(live) { const last = Math.max(-1, ...this.sent); while (live() && last >= 0 && (this.at < last || Date.now() < this.endsAt)) await wait(80); }

  // a PDF in the browser: fetched once more from the same address, read, and deleted
  async openWebPdf(url, want, page) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-pdf-')), file = path.join(dir, 'page.pdf');
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      const data = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
      if (data.slice(0, 5).toString() !== '%PDF-') return this.pdfWords(page, want);
      fs.writeFileSync(file, data);
      return await this.openFile(file, want, { page });
    } catch (_) { return this.pdfWords(page, want); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  // the address would not give it again (you are signed in there, say): the words the browser shows
  pdfWords(page, want) {
    const blocks = page.pdf ? page.blocks.map((b, i) => ({ i, kind: 'p', l: 0, text: b.t })).filter((b) => b.text.length > 2) : [];
    if (!blocks.length) { this.helper.ask('rest'); this.set('off'); return { ok: false, why: 'webpdf' }; }
    this.title = this.pageTitle; this.more = false;
    this.add(blocks);
    return this.settle(want, this.inView(page.blocks));
  }

  // read what was asked for, or ask. { ok, ask } means she has a question and waits for this.reply().
  settle(want, here = 0, screen = true) {
    if (want.thisPage && !(this.lines[here] && this.lines[here].page)) want = {};
    // you named no part: she begins with what you can see
    if (screen && !this.askLong && !Object.keys(want).some((k) => k !== 'newest')) want = { here: true };
    const d = decide(this.lines, want, { title: this.title, askLong: this.askLong, speed: this.voice.style.speed, here });
    if (d.ask) { this.options = d.options; this.set('asking'); return { ok: true, ask: d.ask }; }
    this.apply(d);
    return { ok: true, title: this.title };
  }
  apply(d) {
    this.lines.forEach((l, n) => { l.on = !l.done && d.on.some(([a, b]) => n >= a && n < b); });
    this.open_ = d.open; this.part = d.part || ''; this.partEnd = d.on[d.on.length - 1][1]; this.options = []; this.back_ = null;
    this.set('reading');
    this.jump(d.at);
  }
  // another part, while she reads: "skip to the conclusion"
  go(want) {
    if (!this.active) return { ok: false };
    const at = this.at;
    this.pause();
    const r = this.settle(want, at);
    if (r.ask) this.back_ = at;                              // if you change your mind, she goes back to where she was
    return r;
  }
  // your answer to her question: true when she understood it
  reply(text) {
    if (this.state !== 'asking') return false;
    const a = answer(text, this.options, this.lines, this.title);
    if (!a) return false;
    if (a.stop) { if (this.back_ !== null) { this.at = this.back_; this.back_ = null; this.set('paused'); this.resume(); return 'back'; } this.stop(); return 'stopped'; }
    if (a.pick) { this.choose(a.pick, a.only); return true; }
    if (a.here) { this.here(a); return true; }
    const d = decide(this.lines, a, { title: this.title, askLong: false, speed: this.voice.style.speed });
    if (d.ask) { this.options = d.options; return { ask: d.ask }; }
    this.apply(d);
    return true;
  }
  choose(part, only) { this.apply(only ? { on: [[part.at, part.to]], at: part.at, open: !!part.open, part: part.title } : { on: [[0, this.lines.length]], at: part.at, open: true }); }
  top() { if (this.state === 'asking') this.apply({ on: [[0, this.lines.length]], at: 0, open: true }); }
  async here(want) {
    let at = 0;
    if (this.by === 'sheet') { const s = await this.helper.ask('sheet', { pid: this.pid }); if (!s.error) at = this.from((l) => this.onSheet(s, l)); }
    else { const page = await this.helper.ask('blocks', { pid: this.pid, editor: true }); if (!page.error) { this.match(page.blocks); at = this.inView(page.blocks); } }
    if (this.state === 'asking') this.apply(decide(this.lines, want, { title: this.title, here: at }));
  }
  next(n) { while (n < this.lines.length && this.lines[n].on === false) n++; return n; }       // the next sentence you want

  add(blocks) {
    for (const b of expand(blocks)) {                        // the rows of a table become sentences
      if (b.kind === 'img') {
        const id = `img:${b.file || b.pic}`;
        if (this.seen.has(id)) continue;
        this.seen.add(id);
        this.lines.push({ text: '', pic: b.pic === undefined ? -1 : b.pic, file: b.file || '', y: b.y === undefined ? null : b.y, high: b.h || 0, block: -1, into: 0, kind: 'img', l: 9, head: '', page: 0, on: this.open_, first: false, rest: 0 });
        continue;
      }
      if (this.seen.has(b.text) && !b.again) continue;
      this.seen.add(b.text);
      const parts = spoken(b);
      let c = 0;
      parts.forEach((text, n) => { const at = Math.max(c, b.text.indexOf(text.slice(0, 20), c)), spot = (b.spots || []).filter((s) => s.c <= at + 2).pop() || {}; c = at + text.length; this.lines.push({ text, y: spot.y || 0, into: b.text.length ? Math.min(0.99, at / b.text.length) : 0, block: b.i, kind: b.kind, l: b.l || 9, head: b.kind === 'h' ? b.text : '', page: spot.page || b.page || 0, table: b.table || 0, find: b.find || '', on: this.open_, first: n === 0, rest: n === parts.length - 1 ? REST[b.kind] || 0.4 : 0.05 }); });
    }
  }

  // the first sentence to read, from where each paragraph sits now. spot(line) gives { y, h } from the top of the visible part, or null
  from(spot, pictures = false) {
    let n = this.firstShown(spot);
    // a picture you can see just above that paragraph comes first
    while (pictures && n > 0 && this.lines[n - 1].kind === 'img' && this.lines[n - 1].y !== null && this.lines[n - 1].y > -0.3 * this.lines[n - 1].high) n--;
    return n;
  }
  firstShown(spot) {
    const tops = [];
    this.lines.forEach((l, n) => { if (l.first) { const p = spot(l); if (p) tops.push({ n, y: p.y, h: p.h, kind: l.kind }); } });
    if (!tops.length) return 0;
    const i = tops.findIndex((p) => p.y > -8 && p.y < this.high && (p.y > 4 || p.h > 40 || p.kind === 'h'));
    if (i < 0) { const over = tops.filter((p) => p.y <= -8).pop(); return over ? over.n : 0; }      // one long paragraph fills the screen
    // a paragraph that began above the edge and still fills the top third is the one you are looking at
    return i > 0 && tops[i].y > this.high * 0.35 && tops[i - 1].n === this.before(tops[i].n) ? tops[i - 1].n : tops[i].n;
  }
  before(n) { n--; while (n > 0 && !this.lines[n].first) n--; return n; }
  inView(blocks) { return this.from((l) => { const b = l.block >= 0 && blocks[l.block]; return b && b.h > SLIVER && b.y > -90000 ? b : null; }, true); }
  onSheet(sheet, l) { const p = sheet.pages.find((x) => x.p === l.page); return p ? { y: p.y + l.y * p.h, h: 20 } : null; }

  // speak from this.at onward. Each run has its own number; a pause, skip or stop ends it.
  async run() {
    const epoch = this.epoch = ++this.voice.speechEpoch;
    const live = () => epoch === this.voice.speechEpoch && this.state === 'reading';
    let next = this.next(this.at);
    this.sent = []; this.told = false;
    while (live()) {
      if (next >= this.lines.length - 4 && this.more && this.open_) { await this.lookForMore(); next = this.next(next); }
      if (!live()) return;
      if (this.scan && next >= this.lines.length - 6) { const b = await this.scanMore(); if (!live()) return; this.add(b); next = this.next(next); if (next >= this.lines.length && this.scan) continue; }
      if (this.list && !this.job && next >= this.lines.length - 8) this.job = this.moreSongs();       // looked up while she reads on
      if (this.job && next >= this.lines.length - 1) { const j = this.job, b = await j; if (!live()) return; this.job = null; const n = this.lines.length; this.add(b); for (const l of this.lines.slice(n)) l.still = true; next = this.next(next); if (next >= this.lines.length && this.list) continue; }
      if (next >= this.lines.length) {                       // the last one is on its way; started() finishes up
        if (!this.told) { await this.spoken(live); if (live()) this.done(); }       // a picture without words came last
        return;
      }
      if (this.lines[next].kind === 'img') { await this.readPicture(next, live); next = this.next(next); continue; }
      if (this.sent.filter((n) => n > this.at).length >= AHEAD) { await wait(120); continue; }
      const line = this.lines[next];
      let m;
      try { m = await this.voice.make(line.text); } catch (e) { this.hooks.log('read: voice failed', e.message); if (live()) this.stop(); return; }
      if (!live()) return;
      const quiet = Math.round(line.rest * m.rate / this.voice.style.speed);
      const samples = new Float32Array(m.samples.length + quiet);
      samples.set(m.samples);
      const then = this.next(next + 1);
      this.sent.push(next); this.long.set(next, samples.length / m.rate * 1000);
      this.told = then >= this.lines.length && !(this.more && this.open_) && !this.scan && !this.list && !this.job;
      this.voice.send('voice-chunk', { epoch, samples, rate: m.rate, last: this.told, n: next });
      next = then;
    }
  }

  // the pet says sentence n has started to sound
  started(epoch, n) {
    if (epoch !== this.epoch || this.state !== 'reading') return;
    this.at = n; this.endsAt = Date.now() + (this.long.get(n) || 0);
    this.scroll(n);
  }
  finished() { if (this.state === 'reading' && this.next(this.at + 1) >= this.lines.length) this.done(); }
  done() {
    if (this.part && this.partEnd < this.lines.length) {      // the end of the part you asked for: "continue" reads on from there
      this.at = this.partEnd; this.part = ''; this.open_ = true;
      for (const l of this.lines) l.on = !l.done;
      this.set('paused'); this.hooks.partEnded();
      return;
    }
    const t = this.title, looked = this.looked;
    this.helper.ask('rest'); this.set('off'); this.reset();
    if (!looked) this.hooks.ended(t);
  }

  // a note, or a PDF in a browser: the words come from the file, so find each sentence among the words on screen
  match(blocks) {
    const key = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    let all = ''; const starts = [];
    blocks.forEach((b) => { starts.push(all.length); all += key(b.t); });
    const block = (at) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= at) lo = m; else hi = m - 1; } return lo; };
    let cursor = 0, found = 0;
    for (const l of this.lines) {
      if (l.still) continue;
      const k = key(l.find || l.text);                       // a row is said with its column names; on screen it is only the cells
      l.block = -1;
      if (k.length < 3) continue;
      const bit = k.slice(0, 28), tail = k.length > 60 ? k.slice(30, 54) : '';
      let at = all.indexOf(bit, cursor);
      if (at < 0 && tail) at = all.indexOf(tail, cursor);
      if (at < 0 && k.length > 12) at = all.indexOf(bit);
      if (at < 0) continue;
      l.block = block(at); found++;
      const span = (starts[l.block + 1] === undefined ? all.length : starts[l.block + 1]) - starts[l.block];
      l.into = span ? Math.min(0.99, Math.max(0, (at - starts[l.block]) / span)) : 0;
      if (at >= cursor && at - cursor < 20000) cursor = at;
    }
    return found;
  }

  // where sentence n is in the visible part now: { y, h }, or null when the window does not show it
  async spot(n) {
    const l = this.lines[n];
    if (!l) return null;
    if (this.by === 'sheet') { const s = await this.helper.ask('sheet', { pid: this.pid }); if (s.error) return null; this.high = s.window; return this.onSheet(s, l); }
    if (l.block < 0) return null;
    const p = await this.helper.ask('where', { pid: this.pid, block: l.block, at: l.into });
    if (p.error) return null;
    this.high = p.window;
    // how far into a web paragraph the sentence is: its top plus that share of its height (a Mac text view knows exactly)
    return { y: p.y + (p.h > 40 ? p.h * l.into : 0), h: p.h };
  }
  // keeps the sentence she is on in view, from the top edge down to two thirds of the window
  async scroll(n) {
    if (!this.follow || this.moving) return;
    this.moving = true;
    try { await this.bring(n); } catch (e) { this.hooks.log('read: scroll', String(e && e.message || e)); } finally { this.moving = false; }
  }
  async bring(n) {
    const epoch = this.epoch, live = () => epoch === this.epoch && this.state === 'reading' && this.lines[n];
    const line = this.lines[n];
    if (!line || line.still) return;
    const ok = (p) => p && p.h > SLIVER && p.y > 4 && p.y < this.high * 0.66;
    // the page is not where she left it: that was you. She leaves it alone for a moment, then follows again
    if (this.shownLine >= 0 && this.lastY !== null) {
      const q = await this.spot(this.shownLine);
      if (!live()) return;
      if (q && (q.h <= SLIVER || Math.abs(q.y - this.lastY) > 60)) { this.hold = Date.now() + HOLD; this.lastY = q.h > SLIVER ? q.y : null; this.hooks.log('read: you scrolled, waiting a moment'); }
    }
    if (Date.now() < this.hold) return;
    const look = async () => { const page = await this.helper.ask('blocks', { pid: this.pid, editor: true }); if (!page.error && live()) this.match(page.blocks); };
    let p = await this.spot(n);
    if (this.by === 'words' && (!p || (this.redrawn && (line.first || !(p.h > SLIVER))))) { await look(); if (!live()) return; p = await this.spot(n); }        // these windows only hold the words near the screen
    if (!live()) return;
    if (!ok(p)) {
      if (this.by === 'sheet') await this.helper.ask('turn', { pid: this.pid, page: line.page, y: line.y });
      else if (line.block >= 0) {
        // bring a later block in too, so the one being read does not sit on the bottom edge
        const later = this.lines.slice(n).map((l) => l.block).filter((b, i, a) => b >= 0 && b !== line.block && a.indexOf(b) === i).slice(0, 4);
        let good = false;
        if (p && p.y >= 4) for (const b of later.reverse()) {
          await this.helper.ask('show', { block: b, at: 0 });
          await wait(60);
          if (!live()) return;
          if ((good = ok(await this.spot(n)))) break;
        }
        if (!good) await this.helper.ask('show', { block: line.block, at: line.into });
      }
      await wait(350);                                       // smooth scrolling settles
      if (!live()) return;
      if (this.redrawn) await look();                 // the lines were redrawn
      if (!live()) return;
      p = await this.spot(n);
    }
    this.shownLine = n; this.lastY = p && p.h > SLIVER ? p.y : null;
  }

  // pages that load more as you go down: look again near the end and add what is new
  async lookForMore() {
    this.more = false;
    const page = await this.helper.ask('blocks', { pid: this.pid });
    if (page.error) return;
    const about = await this.helper.ask('window', { pid: this.pid });
    if (about.error || about.url !== this.url) { this.lost = true; return; }                  // you went to another page
    const got = pick({ ...prepare(page), selected: '' }, this.pageTitle);
    got.blocks = expand(got.blocks);
    if (!got.blocks.length || got.title !== this.title) return;
    const place = new Map(got.blocks.map((b) => [b.text, b]));
    const old = this.lines.length;
    for (const l of this.lines) l.block = -1;                // the numbers belong to the old look; match them up again below
    let cursor = 0;
    for (const [, b] of place) {
      const parts = spoken(b), i = b.i;
      const s = this.lines.findIndex((l, n) => n >= cursor && l.first && l.text === parts[0]);
      if (s >= 0) { for (let n = s; n < s + parts.length && n < old; n++) this.lines[n].block = i; cursor = s; }
    }
    if (!this.lines[this.shownLine] || this.lines[this.shownLine].block < 0) this.lastY = null;
    const last = got.blocks.map((b) => this.seen.has(b.text)).lastIndexOf(true);
    this.add(withPictures(got.blocks, page.images, page.height).slice(0).filter((b, n, a) => b.kind === 'img' ? a.indexOf(b) > a.indexOf(got.blocks[last]) : got.blocks.indexOf(b) > last));
    this.more = this.lines.length > old;                     // keep looking only while it keeps growing
  }

  // ---- what you can ask for
  pause() { if (this.state !== 'reading') return; this.set('paused'); this.voice.stopSpeaking(); }
  resume() { if (this.state !== 'paused') return; this.set('reading'); this.hold = 0; this.lastY = null; this.run(); }
  toggle() { if (this.state === 'reading') this.pause(); else if (this.state === 'paused') this.resume(); }
  stop() { if (this.state === 'off') return; this.set('off'); this.voice.stopSpeaking(); this.helper.ask('rest'); this.reset(); }
  jump(to) {
    this.at = this.next(Math.max(0, to)); this.hold = 0; this.lastY = null;
    this.voice.stopSpeaking();
    if (this.at >= this.lines.length) { this.done(); return; }
    if (this.state === 'paused') this.set('reading');
    this.run();
  }
  skip(by = 'paragraph') {
    if (!this.active) return;
    let n = this.at + 1;
    if (by === 'table') { const t = this.lines[this.at] && this.lines[this.at].table; if (t) while (n < this.lines.length && this.lines[n].table === t) n++; }
    while (n < this.lines.length && !(this.lines[n].on !== false && this.lines[n].first && (by !== 'section' || this.lines[n].kind === 'h'))) n++;
    this.jump(n);
  }
  back() {                                                   // to the start of this paragraph, or the one before if she has only begun it
    if (!this.active) return;
    let n = this.at;
    const start = (i) => this.lines[i].first && this.lines[i].on !== false;
    if (this.lines[n] && this.lines[n].first) n--;
    while (n > 0 && !start(n)) n--;
    this.jump(n);
  }
  respeed() { if (this.state === 'reading') this.jump(this.at); }     // sentences already made are at the old speed
  followAgain() { this.follow = true; this.hold = 0; this.lastY = null; if (this.state === 'reading') this.scroll(this.at); }
}

module.exports = { Reader, leftover, inPicture };
