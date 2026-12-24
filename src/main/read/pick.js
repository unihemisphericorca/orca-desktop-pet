// Decides what to read and what to leave out, from the labelled blocks of a page. Plain rules, no AI, nothing sent anywhere.
// The article is the smallest part of the page that holds most of its real paragraphs; scraps inside it are dropped.
const SKIP_ZONE = new Set(['nav', 'aside', 'footer', 'dialog', 'figure']);
const SKIP_NAME = /(?:^|[\s_-])(?:ad|ads|advert\w*|sponsor\w*|promo\w*|share|sharing|social|related|recommend\w*|newsletter|subscribe|signup|sign-up|comments?|disqus|cookie\w*|consent|banner|breadcrumbs?|sidebar|menu|navbox|toc|table-of-contents|footer|paywall|popup|modal|byline|author-bio|tags|reflist|references|mw-editsection|hatnote|infobox|metadata|noprint|caption|thumbcaption|outbrain|taboola)(?=$|[\s_-])/i;
const END_HEADING = /^(?:related(?: \w+)*|read (?:more|next)|more (?:from|stories|on|news)\b.*|you (?:may|might) (?:also )?like.*|recommended.*|references|notes|footnotes|citations|external links|see also|further reading|bibliography|sources|comments?(?: \(\d+\))?|\d+ comments?|leave a (?:reply|comment)|share this.*|about the author|latest (?:news|stories).*|popular.*|trending.*|most read.*|sign up.*|subscribe.*)$/i;
const SCRAP = /^(?:share|tweet|print|save|copy link|listen|advert\w*|sponsored(?: content)?|read more.*|read also.*|also read.*|see also:.*|click here.*|sign (?:up|in).*|log in.*|subscribe.*|follow us.*|getty images.*|image(?: source| credit)?:.*|photo(?: credit| by)?\b.*|credit:.*|illustration:.*|by [\w.' -]{3,40}|(?:updated|published|posted|last updated)\b.*|\d+ min(?:ute)?s? read|\d+ comments?|edit|\[edit\]|continue reading.*|found this article interesting.*|this entry was posted.*|in this article:?|(?:\d{1,2} \w+ \d{4} )?by [A-Z].{3,60}|skip (?:to|past) .*|we use cookies.*|all rights reserved.*|©.*)$/i;

const count = (s) => s.replace(/\s/g, '').length;
const real = (b) => b.k !== 'h' && b.k !== 'tr' && count(b.t) >= 60 && b.links / b.t.length < 0.4 && /[.!?:;,"”)]/.test(b.t);
const dropped = (b, figures) => b.z.some((z) => SKIP_ZONE.has(z) && !(figures && z === 'figure')) || SKIP_NAME.test(b.n);

// A name, unit or footnote in its own little box cuts a sentence in two. Pieces that share a container and do not
// start a new sentence are put back together.
function mend(all) {
  const out = [];
  const within = (a, b) => a.every((id, i) => b[i] === id);
  for (const b of all) {
    const a = out[out.length - 1];
    const joined = a && a.k !== 'tr' && a.k !== 'h' && b.k !== 'h' && a.k === b.k && (within(a.p, b.p) || within(b.p, a.p) || (a.home && within(a.home, b.p)));
    if (joined && (/^[,.;:)\]’”%]/.test(b.t) || (!/[.!?:”"]$/.test(a.t) && (/^[\p{Ll}(]/u.test(b.t) || /^[\p{Ll}(,]/u.test(a.t) || count(a.t) < 40 || count(b.t) < 12)))) {
      if (within(b.p, a.p)) a.home = b.p; else if (!a.home) a.home = a.p;
      a.t += (/^[,.;:)\]’”%]/.test(b.t) ? '' : ' ') + b.t; a.links += b.links;
      if (a.home.length < a.p.length) { a.p = a.home; a.n = b.n; a.z = b.z; }
    } else out.push({ ...b });
  }
  return out;
}

// page: what the helper sent. Returns { title, blocks: [{ i, kind, text }], skipped } in reading order.
function pick(page, pageTitle = '') {
  const all = mend(page.blocks.map((b, i) => ({ ...b, i })));
  const chosen = String(page.selected || '').trim();
  if (chosen.length > 1) {                                   // you selected something: read exactly that
    const at = all.find((b) => count(b.t) > 20 && chosen.includes(b.t.slice(0, 60)));
    return { title: '', selected: true, blocks: chosen.split(/\n+/).filter((t) => t.trim()).map((t) => ({ i: at ? at.i : -1, kind: 'p', text: t.trim() })), skipped: [] };
  }
  const weigh = (list) => list.filter(real).reduce((n, b) => n + count(b.t), 0);
  let body = all.filter((b) => !dropped(b));
  const withFigures = all.filter((b) => !dropped(b, true));
  if (weigh(withFigures) > weigh(body) * 2.5) body = withFigures;         // some sites put the whole story in a figure box
  if (weigh(body) < 200) body = all.filter((b) => !b.z.includes('nav') && !b.z.includes('dialog'));   // oddly named page: be less strict
  const main = body.filter((b) => b.z.includes('main') || b.z.includes('article'));
  if (weigh(main) > weigh(body) * 0.5) body = main;

  // the smallest container with most of the paragraphs
  const total = weigh(body), sum = new Map(), depth = new Map();
  for (const b of body.filter(real)) b.p.forEach((id, d) => { sum.set(id, (sum.get(id) || 0) + count(b.t)); depth.set(id, d); });
  let home = null;
  for (const [id, n] of sum) if (n >= total * 0.7 && (home === null || depth.get(id) > depth.get(home))) home = id;
  if (home === null) {                                       // no clear winner (a page of several articles): take the largest
    const arts = [...sum].filter(([, n]) => n >= total * 0.2).sort((a, b) => b[1] - a[1] || depth.get(b[0]) - depth.get(a[0]));
    if (arts.length) home = arts[0][0];
  }
  const inside = home === null ? body : body.filter((b) => b.p.includes(home));

  // the headline: the top heading that looks most like the page's own title
  const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
  const want = words(pageTitle);
  const like = (b) => { const w = [...words(b.t)]; return w.length ? w.filter((x) => want.has(x)).length / w.length : 0; };
  const firstReal = (inside.find(real) || { i: Infinity }).i;
  const tops = all.filter((b) => b.k === 'h' && b.l <= 2 && b.i < firstReal && !b.z.includes('nav') && !b.z.includes('dialog'));
  const head = tops.sort((a, b) => (like(b) - like(a)) || (a.l - b.l) || (b.i - a.i))[0];

  if (head) {                                                // the introduction often sits just above the story's own box
    const start = inside.find((b) => b.i > head.i);
    if (start) inside.unshift(...body.filter((b) => b.i > head.i && b.i < start.i && real(b) && b.links === 0 && !inside.includes(b)));
  }

  // a table between the paragraphs often has a box of its own beside theirs
  if (home !== null && inside.length) {
    const from = inside[0].i, to = inside[inside.length - 1].i, have = new Set(inside);
    const more = body.filter((b) => b.k === 'tr' && !have.has(b) && ((b.i > from && b.i < to) || b.z.includes('main') || b.z.includes('article')));
    if (more.length) { inside.push(...more); inside.sort((a, b) => a.i - b.i); }
  }

  const out = [];
  let ended = 0;                                             // level of a heading like "Related", whose section is left out
  for (const b of inside) {
    if (head && b.i <= head.i) continue;
    const t = b.t.trim().replace(/\s*[#¶§]$/, '').replace(/^\]\s*/, '');        // the little link signs after headings
    if (b.k === 'h') {
      if (ended && b.l > ended) continue;
      ended = END_HEADING.test(t) ? b.l : 0;
      if (!ended && count(t) > 1) out.push({ i: b.i, kind: 'h', l: b.l, text: t });
      continue;
    }
    if (ended) continue;
    if (b.k === 'tr') { out.push({ i: b.i, kind: 'tr', text: t, row: b.row }); continue; }
    if (SCRAP.test(t)) continue;
    if (b.links / t.length > 0.6) continue;                  // only links: a menu or a "more stories" line
    if (b.k === 'li' ? count(t) < 3 : count(t) < 25 && !/[.!?:”"]$/.test(t)) continue;
    if (out.length && out[out.length - 1].text === t) continue;
    out.push({ i: b.i, kind: b.k, text: t });
  }
  // a heading with nothing under it is not worth saying
  const blocks = out.filter((b, n) => b.kind !== 'h' || (out[n + 1] && (out[n + 1].kind !== 'h' || out[n + 1].l > b.l)));
  // a status bar or a few labels is not an article: better to say so than to read scraps
  if (blocks.filter((b) => b.kind !== 'h').reduce((n, b) => n + count(b.text), 0) < 150) return { title: '', blocks: [], skipped: [] };
  const title = head ? head.t : '';
  if (title) blocks.unshift({ i: head.i, kind: 'h', l: 1, text: title });
  const read = new Set(blocks.map((b) => b.i));
  return { title, blocks, skipped: all.filter((b) => !read.has(b.i)).map((b) => b.t) };
}

// pictures that belong to the words being read, put in their place between the paragraphs. Not logos, faces, ads or menus
const NO_PIC = /\b(?:avatar|logo|icon|profile (?:photo|picture|image)|headshot|emoji|badge)\b/i;
function withPictures(blocks, images = [], high = 0) {
  const at = blocks.map((b) => b.i).filter((i) => i >= 0);
  if (!at.length || !images.length) return blocks;
  for (const p of images) p.edge = p.y <= 2 || p.y + p.h >= high - 2;      // cut off by the edge of the window, so its real height is not known yet
  const first = Math.min(...at), end = Math.max(...at);
  const mine = images.filter((p) => p.w >= 160 && (p.h >= 70 || p.edge) && p.after > first && p.after <= end + 2 && !NO_PIC.test(p.alt + ' ' + p.n) && !p.z.some((z) => z !== 'figure' && SKIP_ZONE.has(z)) && !SKIP_NAME.test(p.n));
  const out = [];
  let n = 0;
  for (const b of blocks) {
    while (n < mine.length && b.i >= 0 && mine[n].after <= b.i) out.push({ kind: 'img', i: -1, text: '', ...pic(mine[n++]) });
    out.push(b);
  }
  while (n < mine.length) out.push({ kind: 'img', i: -1, text: '', ...pic(mine[n++]) });
  return out;
}
const pic = (p) => ({ pic: p.pic, alt: p.alt, y: p.y, h: p.h });

// what she says in one breath: sentences, with very long ones split where you would pause
const ABBR = /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|etc|e\.g|i\.e|Inc|Ltd|Co|Corp|No|Fig|al|approx|U\.S|U\.K|a\.m|p\.m|Jan|Feb|Mar|Apr|Aug|Sept?|Oct|Nov|Dec)|\b[A-Z])\.$/;
function sentences(text, max = 240) {
  const out = [];
  for (const piece of String(text).split(/(?<=[.!?…]["”’')\]]*)\s+(?=["“‘'([]?[\p{Lu}\p{N}])/u)) {
    if (out.length && ABBR.test(out[out.length - 1])) out[out.length - 1] += ' ' + piece; else out.push(piece);
  }
  const short = [];
  for (let s of out) {
    while (s.length > max) {
      const near = s.slice(60, max);
      const at = Math.max(near.lastIndexOf('; '), near.lastIndexOf(': '), near.lastIndexOf(' — '), near.lastIndexOf(' – '), near.lastIndexOf(', '));
      const cut = at >= 0 ? 60 + at + 1 : s.lastIndexOf(' ', max) > 0 ? s.lastIndexOf(' ', max) : max;
      short.push(s.slice(0, cut).trim()); s = s.slice(cut).trim();
    }
    if (s) short.push(s);
  }
  return short;
}

module.exports = { pick, sentences, withPictures };
