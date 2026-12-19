// Words found inside a picture, put back into reading order: lines to paragraphs, columns one after the other.
// Each line: { t, x, y, w, h } as parts of the picture, 0 to 1 from the top left.
const letters = (t) => (String(t).match(/\p{L}/gu) || []).length;

function paragraphs(lines, ratio = 1) {
  const groups = [];
  for (const l of lines.filter((x) => /[\p{L}\p{N}]/u.test(x.t)).sort((a, b) => a.y - b.y || a.x - b.x)) {
    // the paragraph just above it: close, about the same size of type, and over the same stretch of the width
    const near = groups.filter((g) => {
      const p = g[g.length - 1], gap = l.y - (p.y + p.h), over = Math.min(p.x + p.w, l.x + l.w) - Math.max(p.x, l.x);
      return gap > -0.5 * l.h && gap < 0.95 * Math.min(l.h, p.h) && over > 0.4 * Math.min(p.w, l.w) && Math.max(l.h, p.h) / Math.min(l.h, p.h) < 1.6;
    }).sort((a, b) => b[b.length - 1].y - a[a.length - 1].y)[0];
    if (near) near.push(l); else groups.push([l]);
  }
  const boxes = groups.map((g) => ({ g, x: Math.min(...g.map((l) => l.x)), y: g[0].y, r: Math.max(...g.map((l) => l.x + l.w)), b: Math.max(...g.map((l) => l.y + l.h)) }));
  // a box is read before another when it is above it, or beside it on the left
  const first = (a, b) => (Math.abs(a.y - b.y) < 0.03 ? a.x - b.x : a.y - b.y);
  const out = [];
  while (boxes.length) {
    const free = boxes.filter((a) => !boxes.some((b) => b !== a && Math.min(a.r, b.r) - Math.max(a.x, b.x) > 0.15 * Math.min(a.r - a.x, b.r - b.x) && b.y < a.y));
    const last = out[out.length - 1];
    const next = (last && free.filter((a) => Math.min(a.r, last.r) - Math.max(a.x, last.x) > 0.3 * Math.min(a.r - a.x, last.r - last.x) && a.y - last.b < 0.2 && a.r - a.x < 0.7).sort(first)[0])
      || free.sort(first)[0] || boxes[0];
    boxes.splice(boxes.indexOf(next), 1); out.push(next);
  }
  return out.map(({ g }) => g.map((l) => l.t.trim()).reduce((t, n) => (/\p{L}[-‐]$/u.test(t) && /^\p{Ll}/u.test(n) ? t.slice(0, -1) + n : t ? t + ' ' + n : n), '')).filter((t) => letters(t) > 1 || /\d/.test(t));
}

// worth saying in the middle of an article: real words, not a logo or a stray letter
const worth = (list) => letters(list.join(' ')) >= 8 && list.join(' ').split(/\s+/).filter((w) => letters(w) > 1).length >= 2;
// a window without readable text, read by looking at it: at least one real sentence, and no buttons or labels
function prose(list) { const keep = list.filter((t) => t.split(/\s+/).length >= 4); return letters(keep.join(' ')) >= 80 && keep.some((t) => t.split(/\s+/).length >= 8) ? keep : []; }

// scanned pages look like the lines of a normal PDF to file.js; type size from the height of a line is rough, so only clearly bigger lines count
function asPdf(lines) {
  const hs = lines.map((l) => l.h).sort((a, b) => a - b), mid = hs[hs.length >> 1] || 0.015;
  return lines.map((l) => ({ ...l, b: false, s: l.h > mid * 1.5 ? 18 : 12 }));
}

// what the Mac thinks is in it, in plain words
const DULL = /^(?:document|printed_page|text|screenshot|material|structure|illustrations?|art|adult|people|machine|consumer_electronics|textile|raw_glass|conveyance|animal|mammal)$/;
function looksLike(alt, looks = []) {
  const a = String(alt || '').trim();
  if (a.length > 3 && !/^(?:image|picture|photo|img|figure|untitled|screenshot)\b[\s\d._-]*$|\.(?:png|jpe?g|gif|webp|svg)$|unlabell?ed/i.test(a)) return a.slice(0, 220);
  const l = looks.filter((x) => !DULL.test(x)).map((x) => x.replace(/_/g, ' ')).slice(0, 3);
  return l.length ? `It looks like ${l.join(', ').replace(/, ([^,]+)$/, ' and $1')}` : '';
}
module.exports = { paragraphs, worth, prose, asPdf, looksLike };
