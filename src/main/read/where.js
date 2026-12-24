// Which part do you want? "Only the pricing section", "start at the conclusion", "the second part", "just the main points".
// Plain rules on this Mac: your words are matched to the headings first, then to the paragraphs. When nothing fits, or two
// parts fit equally well, or the page is long and you did not say, it returns a question for her to ask instead of guessing.
const ASK_WORDS = 900;               // about five and a half minutes: longer than this and she asks where to start
const PER_MINUTE = 165;
const MOST = 6;                      // parts she names out loud

const norm = (t) => String(t).toLowerCase().replace(/[’]/g, "'").replace(/(\d)(?:st|nd|rd|th)\b/g, '$1').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const NTH = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, last: -1, final: -1 };
const num = (w) => (/^\d+$/.test(w) ? +w : NTH[w]);
const N = `(?:${Object.keys(NTH).join('|')}|\\d{1,2})`;
const PART = '(?:sections?|parts?|bits?|chapters?|headings?|pieces?|topics?)';
const FILL = /\b(?:hey|hello|okay|ok|please|orca|oh|um+|uh+|for me|to me|out loud|aloud|thanks|thank you|can you|could you|will you|would you|i want you to|i'd like you to|i want to hear|let's|maybe|now|then|first of all)\b/g;
const bare = (t) => norm(t).replace(FILL, ' ').replace(/\s+/g, ' ').trim();
const trim = (q) => q.replace(/^(?:(?:the|a|an|this|that|my|only|just|read|reed|me|about|on|of|to|at|from|with|called|titled|named|one|it|where|says?|talks?) )+/, '').replace(new RegExp(`(?: (?:${PART}|one|first|only|please|instead|in (?:this|the) (?:article|page|note)|of (?:this|the) (?:article|page|note)|(?:and )?(?:go|read|continue) (?:on )?from there|onwards?))+$`), '').trim();

// what a request asks for, or null when it names no part
function wanted(text) {
  const t = bare(text);
  const only = !/\b(?:start|begin|from|go to|jump|skip to|move to|first(?! (?:section|part|chapter|\w+ paragraphs?|paragraphs?)))\b/.test(t) || /\b(?:only|just)\b/.test(t);
  let m;
  if (/\b(?:what(?:'s| is| are)?|which|list|tell me|name)\b.*\b(?:sections|parts|headings|chapters|topics)\b/.test(t)) return { list: true };
  if (/\b(?:main|key|important|most important|big) (?:points?|parts?|ideas?|bits?|stuff|things?)\b|\b(?:skim|the gist|quick version|short version|highlights)\b/.test(t)) return { gist: true };
  if (/\b(?:only|just) (?:read )?(?:me )?(?:the )?(?:headings|headlines|titles|section names)\b|^read (?:me )?(?:the )?(?:headings|headlines)$/.test(t)) return { heads: true };
  if ((m = new RegExp(`\\b(?:(${N}) )?tables?\\b(?! of contents\\b)(?: (?:number )?(${N})\\b)?`).exec(t)) && /\b(?:read|reed|red|reading|hear|start|begin|go|jump|move|to|say|tell)\b/.test(t) && !/\b(?:except|without|skip(?! to)|don't|do not|leave|leaving|about|time ?table)\b/.test(t)) return { table: num(m[1] || m[2]) || 0, only };
  if ((m = /\b(?:except|apart from|but not|but skip|without|leave out|leaving out|don't read|do not read)(?: for)? (.{3,})$/.exec(t))) return { without: trim(m[1]) };
  if (/\b(?:whole|entire|everything|all of (?:it|this)|from (?:the )?(?:very )?(?:top|beginning|start)|(?:start|begin) (?:at|from) (?:the )?(?:very )?(?:top|beginning))\b/.test(t)) return { whole: true };
  if ((m = new RegExp(`\\b(?:this|that|current) (section|part|chapter|paragraph|bit)\\b`).exec(t))) return { here: true, unit: /para/.test(m[1]) ? 'paragraph' : 'section' };
  if (/\b(?:from (?:here|there)|rest of|where i am|what i can see|what i see|what i'm looking at)\b/.test(t)) return { here: true };
  if ((m = /\bpage (?:number )?(\d{1,4}|[a-z]+)\b/.exec(t)) && num(m[1]) > 0) return { page: num(m[1]), only };
  if ((m = new RegExp(`\\b(first|last) (${N}) paragraphs\\b`).exec(t)) && num(m[2]) > 0) return { paras: num(m[2]), end: m[1] === 'last', only: true };
  if ((m = new RegExp(`\\b(${N}) paragraph\\b|\\bparagraph (?:number )?(${N})\\b`).exec(t))) return { para: num(m[1] || m[2]), only };
  if ((m = new RegExp(`\\b(${N}) ${PART}\\b(?! (?:about|on|called|of))|\\b(?:section|part|chapter|number) (?:number )?(${N})\\b`).exec(t))) return { nth: num(m[1] || m[2]), only };
  if ((m = new RegExp(`\\b${PART} (?:that (?:is |talks |says )?|which (?:is |talks )?|where (?:it|they|he|she) (?:talks?|says?|explains?|writes?) )?(?:about|on|called|titled|named|with|regarding|for|explaining)? ?(.{3,})$`).exec(t)) && trim(m[1])) return { about: trim(m[1]), only };
  if ((m = new RegExp(`\\b(?:read|hear|reed|to|at|from|only|just) (?:me )?(?:only |just )?(?:the |its |their )?(.{3,}?) ${PART}$`).exec(t)) && trim(m[1])) return { about: trim(m[1]), only };
  if ((m = /\b(?:introduction|intro|conclusions?|summary|abstract|ending|tl ?dr|takeaways)\b/.exec(t))) return { about: m[0], only };
  if ((m = /^(?:read|reed|start|begin|go|jump|skip|move)(?: (?:me|reading|only|just|ahead|down|straight))* (?:about|what (?:it|they|he|she) says? about|to|at|from|with) (.{3,})$/.exec(t)) && trim(m[1]) && !/^(?:me|it|this|that|the|here|there)$/.test(m[1])) return { about: trim(m[1]), only };
  return null;
}

// ---- matching words
const STOP = new Set('the a an of and or to in on for with is are was be it its this that how what why when where who does do did about from at by as your my our their his her you we they i he she them not can will some any part section says say talks talk thing things stuff there have has much really very'.split(' '));
const SAME = ['money cost price pricing pay fee budget expensive cheap afford salary finance financial', 'danger risk safety hazard threat harm concern dangerous', 'setup install installation configure start started getting setting', 'problem issue bug error trouble challenge limitation drawback downside', 'advantage benefit pro upside strength', 'fix solution solve remedy mitigation patch', 'history background origin past', 'future next upcoming roadmap', 'people person team staff employee who', 'conclusion ending end closing final wrap summary takeaway', 'summary overview glance abstract tldr takeaway key', 'introduction intro beginning opening', 'critic criticism disagree controversy opponent against debate', 'example case sample demo', 'law legal regulation rule policy', 'health medical doctor medicine', 'compare comparison versus vs difference alternative', 'result finding outcome', 'method methodology approach process', 'attack breach hack intrusion exploit', 'protect defend defence defense prevent prevention secure security'];
const stem = (w) => { const s = w.replace(/'s?$/, '').replace(/(?:ations?|ating|ings?|edly|ies|ied|ed|ers?|es|s|ly|e|y)$/, ''); return s.length >= 3 ? s : w; };
const GROUP = new Map();
SAME.forEach((g, i) => g.split(' ').forEach((w) => { const k = stem(w); GROUP.set(k, (GROUP.get(k) || []).concat(i)); }));
const tokens = (t) => norm(t).split(' ').filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
function apart(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const o = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = o; } }
  return d[b.length];
}
function near(a, b) {
  if (a === b) return 1;
  if ((GROUP.get(a) || []).some((g) => (GROUP.get(b) || []).includes(g))) return 0.8;
  if (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))) return 0.8;
  const long = Math.max(a.length, b.length);
  return long >= 5 && apart(a, b) / long <= 0.3 ? 0.75 : 0;              // heard slightly wrong
}
function fit(q, h) {
  if (!q.length || !h.length) return 0;
  const said = q.reduce((n, w) => n + Math.max(...h.map((x) => near(w, x))), 0) / q.length;
  const full = h.reduce((n, w) => n + Math.max(...q.map((x) => near(x, w))), 0) / h.length;
  return 0.8 * said + 0.2 * full;
}

// ---- the parts of what is open. lines: the reader's sentences, { text, kind, l, first, head }
const wordsIn = (lines, a = 0, b = lines.length) => lines.slice(a, b).reduce((n, l) => n + l.text.split(/\s+/).length, 0);
function outline(lines, title = '') {
  let heads = [];
  lines.forEach((l, i) => { if (l.kind === 'h' && l.first) heads.push({ at: i, l: l.l, title: l.head || l.text }); });
  if (heads.length && heads[0].at === 0 && (heads[0].title === title || !heads.slice(1).some((h) => h.l <= heads[0].l))) heads = heads.slice(1);     // the headline is not a part
  heads.forEach((h, i) => { const next = heads.slice(i + 1).find((x) => x.l <= h.l); h.to = next ? next.at : lines.length; h.open = !next; });
  const level = [1, 2, 3, 4, 5, 6, 9].find((l) => heads.filter((h) => h.l <= l).length >= 2);
  const parts = level ? heads.filter((h) => h.l <= level) : heads.slice();
  if (parts.length && wordsIn(lines, 0, parts[0].at) > 40) parts.unshift({ at: 0, to: parts[0].at, l: 1, title: 'The introduction', intro: true });
  return { heads, parts };
}

const paragraphs = (lines) => { const p = []; lines.forEach((l, i) => { if (l.first) p.push({ at: i, to: i + 1, kind: l.kind }); else if (p.length) p[p.length - 1].to = i + 1; }); return p.filter((x) => x.kind !== 'h'); };

// finds the part you named: { at, to, title }, { many: [parts] } or null
function find(lines, about, title) {
  const { heads, parts } = outline(lines, title);
  const q = tokens(about), n = norm(about);
  if (/^(?:introduction|intro|opening|beginning)$/.test(n)) { const real = heads.find((h) => /\bintro/i.test(h.title)); return real || parts.find((p) => p.intro) || (heads[0] ? { at: 0, to: heads[0].at, title: 'The introduction' } : { at: 0, to: (paragraphs(lines)[2] || { at: lines.length }).at, title: 'The introduction' }); }
  if (!q.length) return null;
  const scored = heads.map((h) => ({ h, s: fit(q, tokens(h.title)) })).filter((x) => x.s >= 0.6).sort((a, b) => b.s - a.s || a.h.at - b.h.at);
  if (scored.length) {
    const top = scored.filter((x) => x.s > scored[0].s - 0.08).map((x) => x.h);
    const outer = top.filter((h) => !top.some((o) => o !== h && o.at < h.at && o.to >= h.to));          // a part and its own sub-part: the whole part
    return outer.length === 1 ? outer[0] : { many: outer.slice(0, MOST) };
  }
  if (/^(?:conclusions?|ending|end)$/.test(n) && parts.length) return parts[parts.length - 1];
  if (/^(?:conclusions?|ending|end)$/.test(n)) { const p = paragraphs(lines); const a = p[Math.max(0, p.length - 2)]; return a ? { at: a.at, to: lines.length, open: true, title: 'the ending' } : null; }
  // no such heading: the stretch of paragraphs that says it most
  const paras = paragraphs(lines).map((p) => { const w = tokens(lines.slice(p.at, p.to).map((l) => l.text).join(' ')); const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 5 && (a.startsWith(b) || b.startsWith(a))); return { ...p, all: q.filter((x) => w.some((y) => same(x, y))).length / q.length, hits: w.filter((y) => q.some((x) => same(x, y))).length }; });
  const good = paras.filter((p) => p.all >= (q.length > 2 ? 0.66 : 1));
  if (!good.length) return null;
  const runs = [];
  for (const p of good) { const i = paras.indexOf(p), r = runs[runs.length - 1]; if (r && i - r.b <= 2) { r.b = i; r.hits += p.hits; } else runs.push({ a: i, b: i, hits: p.hits }); }
  const best = runs.sort((x, y) => y.hits - x.hits || x.a - y.a)[0];
  return { at: paras[best.a].at, to: paras[best.b].to, title: about };
}

// ---- deciding. Returns { on: [[from, to]], at, open, part } to read, or { ask, options } to ask you first.
const short = (t) => { const w = String(t).replace(/[.:;,]+$/, '').split(/\s+/); return w.length > 9 ? w.slice(0, 8).join(' ') : w.join(' '); };
const COUNT = ['zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
function say(options) {
  const some = options.slice(0, MOST);
  return some.map((o, i) => `${COUNT[i + 1]}, ${short(o.title)}.`).join(' ') + (options.length > MOST ? ` And ${options.length - MOST} more.` : '');
}
function decide(lines, want, { title = '', askLong = true, speed = 1, here = 0 } = {}) {
  want = want || {};
  const end = lines.length, all = { on: [[0, end]], at: 0, open: true };
  const { heads, parts } = outline(lines, title);
  const minutes = Math.max(1, Math.round(wordsIn(lines) / (PER_MINUTE * speed)));
  const question = (lead, options) => ({ options, ask: options.length
    ? `${lead} ${say(options)} Which one first? Or say, from the top.`
    : `${lead} Shall I start at the top, from what you see, or at a part you name?` });
  const part = (p, only) => (only ? { on: [[p.at, p.to]], at: p.at, open: !!p.open, part: p.title } : { on: [[0, end]], at: p.at, open: true });
  const long = `This is about ${minutes} minute${minutes > 1 ? 's' : ''} long.`;
  if (want.list) return question(parts.length ? `It has ${parts.length} part${parts.length > 1 ? 's' : ''}.` : long + ' It has no headings.', parts);
  if (want.whole) return all;
  if (want.here) {
    if (!want.unit) return { ...all, at: here };
    const inside = want.unit === 'section' ? heads.filter((h) => h.at <= here && here < h.to).pop() || (parts[0] && parts[0].intro ? parts[0] : null) : null;
    const p = inside || paragraphs(lines).find((x) => x.to > here);
    return p ? part({ title: 'that', ...p }, true) : all;
  }
  if (want.thisPage && here && lines[here] && lines[here].page) want = { page: lines[here].page, only: true };
  if (want.table !== undefined) {                            // the one you see, or the one you count to
    const t = [];
    lines.forEach((l, i) => { if (!l.table) return; const p = t[t.length - 1]; if (p && p.id === l.table) p.to = i + 1; else t.push({ id: l.table, at: i, to: i + 1, title: 'the table' }); });
    const p = want.table < 0 ? t[t.length - 1] : want.table ? t[want.table - 1] : t.find((x) => x.to > here) || t[t.length - 1];
    return p ? part(p, want.only) : question(t.length ? `I can find only ${t.length} table${t.length > 1 ? 's' : ''}.` : "I can't find a table here.", parts);
  }
  if (want.page) {
    const a = lines.findIndex((l) => l.page >= want.page), b = lines.findIndex((l) => l.page > want.page);
    if (a >= 0) return part({ at: a, to: b < 0 ? end : b, title: 'that' }, want.only);
    return question(lines.some((l) => l.page) ? `I can't find page ${want.page}.` : 'This one has no page numbers.', parts);
  }
  if (want.heads) return heads.length ? { on: heads.map((h) => { const n = lines.findIndex((l, i) => i > h.at && l.first); return [h.at, n < 0 ? end : n]; }), at: heads[0].at, open: false } : question(long + ' It has no headings.', []);
  if (want.gist) {                                           // the headings and the sentence each part opens with
    const on = [];
    let fresh = true;
    const p = paragraphs(lines);
    lines.forEach((l, i) => { if (l.kind === 'h') { on.push([i, i + 1]); fresh = true; } else if (l.first && (fresh || !heads.length)) { on.push([i, i + 1]); fresh = false; } });
    if (heads.length && p.length) on.push([p[p.length - 1].at, p[p.length - 1].at + 1]);
    return { on, at: 0, open: false };
  }
  if (want.paras || want.para) {
    const p = paragraphs(lines);
    const a = want.paras ? (want.end ? Math.max(0, p.length - want.paras) : 0) : want.para < 0 ? p.length - 1 : want.para - 1;
    const b = want.paras ? Math.min(p.length - 1, a + want.paras - 1) : a;
    return p[a] ? part({ at: p[a].at, to: p[b].to, title: 'that' }, want.only) : question(`There are only ${p.length} paragraphs.`, parts);
  }
  if (want.nth) {
    const p = want.nth < 0 ? parts[parts.length - 1] : parts[want.nth - 1];
    return p ? part(p, want.only) : question(parts.length ? `It has only ${parts.length} parts.` : 'It has no headings, so I cannot count the parts.', parts);
  }
  if (want.without) {
    const f = find(lines, want.without, title);
    if (f && !f.many && heads.some((h) => h.at === f.at)) return { on: [[0, f.at], [f.to, end]], at: 0, open: !f.open };
    return question(`I can't tell which part to leave out.`, parts);
  }
  if (want.about) {
    const f = find(lines, want.about, title);
    if (f && f.many) return question('More than one part fits.', f.many);
    return f ? part(f, want.only) : question(`I can't find a part about ${want.about}.`, parts);
  }
  return askLong && wordsIn(lines) > ASK_WORDS * speed ? question(long, parts) : all;
}

// your answer to her question. Returns a request for decide(), { stop }, { pick: part } or null when it makes no sense to her.
function answer(text, options, lines, title) {
  const t = bare(text);
  const only = /\b(?:only|just)\b/.test(t);
  if (/^(?:stop|cancel|quit|no|nope|nothing|none|never ?mind|forget it|not now|leave it)\b/.test(t)) return { stop: true };
  if (/^(?:yes|yeah|yep|sure|go ahead|go|start|read|read it|read it all|all|all of them|top|the top|beginning|the beginning|you choose|you decide|any|anything|whatever|wherever)$/.test(t)) return { whole: true };
  if (/^(?:here|from here|what i see|what i can see|the screen|on (?:my|the) screen)$/.test(t)) return { here: true };
  const n = new RegExp(`^(?:(?:read|start|begin|go|with|at|from|to|the|only|just|number|part|section|option) )*(${N}|to|too|for|won)(?: (?:one|part|section|option|first|only))*$`).exec(t);
  if (n && options.length) {
    const i = { to: 2, too: 2, for: 4, won: 1 }[n[1]] || num(n[1]);
    const o = i < 0 ? options[options.length - 1] : options[i - 1];
    if (o) return { pick: o, only };
  }
  const w = wanted(text);
  if (w && !w.about) return w;
  const about = (w && w.about) || trim(t.replace(/^(?:(?:read|start|begin|go|jump|tell|skip|with|reading) )+/, ''));
  if (!about) return null;
  const q = tokens(about);
  const s = options.map((o) => ({ o, s: fit(q, tokens(o.title)) })).sort((a, b) => b.s - a.s);
  if (s.length && s[0].s >= 0.55 && (!s[1] || s[0].s - s[1].s >= 0.05)) return { pick: s[0].o, only };
  return q.length && q.length <= 6 && find(lines, about, title) ? { about, only } : null;
}

module.exports = { tokens, near, fit, wanted, outline, find, decide, answer, wordsIn };
