// Documents on this Mac: PDFs (through the helper, which uses macOS's own PDF reader) and Word, RTF, OpenDocument and
// plain text files (through macOS textutil). Read only. Nothing in a folder called Private is opened.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { noteBlocks } = require('./note');

const DOC = /\.(?:docx?|rtf|rtfd|odt|txt|md|markdown)$/i;
const isPdf = (f) => /\.pdf$/i.test(f);
const isDoc = (f) => DOC.test(f);
const isPrivate = (f) => path.resolve(f).split(path.sep).slice(2).some((p) => /^private$/i.test(p));
const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 32e6, timeout: 30000 }, (e, out) => (e ? rej(e) : res(out))));

async function docBlocks(file) {
  const name = path.basename(file).replace(/\.\w+$/, '');
  if (/\.(?:md|markdown)$/i.test(file)) return noteBlocks(fs.readFileSync(file, 'utf8'), name);
  const text = /\.txt$/i.test(file) ? fs.readFileSync(file, 'utf8') : await run('/usr/bin/textutil', ['-convert', 'txt', '-stdout', file]);
  const out = [];
  for (const p of text.split(/\n+/)) {
    const t = p.replace(/\s+/g, ' ').replace(/^[•·▪◦-]\s*/, '').trim();
    if (!/[\p{L}\p{N}]/u.test(t)) continue;
    out.push({ i: -1, kind: t.length < 70 && !/[.!?:;,]$/.test(t) ? 'h' : 'p', l: 2, text: t });
  }
  return out.filter((b, n) => b.kind !== 'h' || (out[n + 1] && out[n + 1].kind !== 'h') || n === 0);
}

// Lines of a PDF, { t, p page, y from the top 0..1, x, w, s type size, b bold }, to headings and paragraphs.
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
  const wide = [...keep.map((l) => l.w)].sort((a, b) => a - b)[Math.floor(keep.length * 0.8)] || 1;
  const out = [];
  let cur = null, prev = null, ended = false;
  const push = () => { if (cur) { cur.text = cur.text.replace(/\s+/g, ' ').replace(/\s?\[\d+(?:[,–-]\s?\d+)*\]/g, '').trim(); if (cur.text.length > 1) out.push(cur); } cur = null; };
  for (const l of keep) {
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
