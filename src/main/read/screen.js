// Knows what is showing on all your screens, and which window your words are about. Your words are compared with each
// window's name and with what it shows; plain rules on this Mac, nothing kept.
const { tokens, near } = require('./where');

// things you may ask for, and where they are usually shown
const PLACES = [
  [/\b(?:songs?|tracks?|play ?lists?|albums?|spotify|spotty fi|spot if i)\b/, /^(?:Spotify|Music)$/i, /\b(?:spotify|youtube music|apple music)\b/i, 'songs'],
  [/\b(?:calendar|schedule|appointments?|meetings?)\b/, /calendar|fantastical/i, /calendar/i],
  [/\b(?:reminders?|to ?do(?:s| list)?|tasks?)\b/, /^(?:Reminders|Things|Todoist|TickTick)$/i, /\bto-?do|tasks?\b/i],
  [/\b(?:emails?|e mails?|mails?|inbox)\b/, /^(?:Mail|Outlook|Microsoft Outlook|Spark|Nod)$/i, /\b(?:gmail|inbox|outlook|mail)\b/i],
  [/\b(?:discord|this cord)\b/, /^Discord$/i, /\bdiscord\b/i],
  [/\b(?:whats ?app|what's app)\b/, /whatsapp/i, /whatsapp/i],
  [/\btelegram\b/, /telegram/i, /telegram/i],
  [/\bslack\b/, /^Slack$/i, /\bslack\b/i],
  [/\b(?:dashboard)\b/, /dashboard/i, /dashboard/i]
];
const plain = (t) => String(t).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const WHOLE = /\b(?:article|website|web ?page|pdf|paragraph|story|blog|news|essay|chapter)\b/;        // an article about playlists is still an article
// { app, title, must, kind, words } or null
function placeOf(text) {
  const t = plain(text);
  if (WHOLE.test(t)) return null;
  for (const [said, app, title, kind] of PLACES) { const m = said.exec(t); if (m) return { app, title, must: true, kind, words: tokens(m[0]) }; }
  return null;
}

// "what songs do I have in my playlist", "read my gym playlist", "which playlists do I have", "what song is this"
function songsCommand(text) {
  const t = plain(text).replace(/\b(?:hey|hello|okay|ok|please|orca|oh|um+|uh+|so|well|like|just|and|now|thanks|thank you)\b/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:can|could|will|would) you (?:(?:read|tell me|say|see|check) (?=(?:what|which|who)\b))?/, '');
  if (!/\b(?:songs?|tracks?|play ?lists?|music|spotify|tune)\b/.test(t) || WHOLE.test(t)) return null;
  if (/^(?:what(?:'s| is)?|which|who(?:'s| is)?|tell me|do you know)\b.*\b(?:song|track|tune|music)\b.*\b(?:this|playing|on|called|now)\b|^(?:what(?:'s| is) (?:this|that) (?:song|track|tune)|who (?:sings|is singing|made) this\b.*|what(?:'s| is) playing\b.*)$/.test(t) && !/\b(?:in|on) (?:my|the|this) |\bsongs\b|\bplay ?lists?\b/.test(t)) return { act: 'playing' };
  if (/\b(?:play|put on|skip|pause|resume|shuffle|add|remove|delete|change|switch|louder|quieter|turn|stop|open|make|create|recommend|suggest|should)\b(?! ?lists?\b)/.test(t)) return null;
  if (!/\b(?:read|reed|reading|what|what's|whats|which|tell|list|name|show|say|see|know|look|check|go through|how many)\b/.test(t)) return null;
  if (/\bwhat (?:kind|sort|type)\b|\bdo you (?:like|love)\b|\bfavou?rite\b/.test(t)) return null;
  if (/\b(?:what|which|list|read|name|tell me|show)\b(?: \w+){0,3} play ?lists\b/.test(t) && !/\b(?:songs?|tracks?)\b/.test(t)) return { act: 'read', want: { lists: true }, src: placeOf('spotify') };
  const m = /\bplay ?list (?:called|named) (.+)$/.exec(t) || /\b(?:my|the|in|of|from) ((?:[\w']+ ){1,4})play ?list\b/.exec(t);
  const name = m ? m[1].replace(/\b(?:my|the|a|this|that|current|open|spotify|songs?|tracks?|in|of|from|on|whole|entire|have|i|what|read|me)\b/g, ' ').replace(/\s+/g, ' ').trim() : '';
  return { act: 'read', want: { songs: true, ...(name ? { named: name } : {}) }, src: placeOf('spotify') };
}

// "what is on my screen", "which apps are open"
const asksScreen = (text) => /^(?:(?:can you |could you )?(?:tell me |see )?)?(?:what(?:'s| is| do i have| have i got| do you see)?(?: open| showing)? (?:on|in) (?:my|the) (?:screens?|computer|laptop|mac)(?: right now| now| at the moment)?|(?:what|which) (?:apps?|applications?|windows?|programs?)\b.*\b(?:open|on|have|showing|see)\b.*)$/.test(plain(text).replace(/^(?:hey |okay |ok |so |orca )+/, '').replace(/ please$/, ''));

// windows you can really see: not those lying behind others
function visible(wins) {
  return wins.filter((w, n) => {
    if (w.x === undefined || !w.w || !w.h) return true;
    const spots = [];
    for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fy of [0.1, 0.3, 0.5, 0.7, 0.9]) spots.push([w.x + w.w * fx, w.y + w.h * fy]);
    const seen = spots.filter(([x, y]) => !wins.slice(0, n).some((o) => o.x !== undefined && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h)).length;
    return seen >= 6;                                        // at least a quarter of it
  });
}

// the words of a request that say what it is about, without the asking itself
const ASKING = new Set(tokens('read reading reed hear listen tell show say see look can could would will want please help me out loud aloud screen window page article text word document story website web app application open front computer laptop everything anything something first last next second third fourth fifth number section part paragraph chapter heading introduction intro conclusion summary start begin top beginning end here there only just main key important points pdf file note doc book picture photo image whole entire all rest one two three again now from orca hello hey okay current newest latest previous answer reply message claude chat stuff bit'));
const about = (text) => tokens(text).filter((w) => !ASKING.has(w));
// how much of what you named a window shows, 0 to 1
function score(q, shown) { const have = new Set(tokens(shown)), list = [...have]; return q.length ? q.filter((w) => have.has(w) || list.some((x) => near(w, x) >= 0.8)).length / q.length : 0; }

// ---- lists of songs, from the words she sees. Lines: { t, x, y, w, h }, parts of the window from its top left
const HEAD = /^(?:#\s*)?(?:Title|Song)$/i, END = /^(?:Recommended|Recommended songs|Find more|You might also like)$/i;
// the little signs before an artist (explicit, downloaded) are seen as stray letters
const artist = (t) => t.replace(/^(?:E?\s*[•·□■*|]+\s*(?:I\s+)?|E\s+|E[A-Z]\s+(?=[A-Z]))/u, '').replace(/^[A-Z]\s+(?=[A-Z][a-z])/, '').replace(/^[A-Z](?=[A-Z][a-z]{2})/, '').replace(/\blan (?=[A-Z])/g, 'Ian ').replace(/\s*\.{2,}$|…$/, '').trim();
const name = (t) => { const s = t.replace(/\blan (?=[A-Z])/g, 'Ian ').replace(/(^|\s)\|(?=\s)/g, '$1I').trim(), cut = s.replace(/\s*(?:\.{2,}|…)$/, ''); return (cut !== s && cut.split(/\s+/).length > 2 ? cut.replace(/[\s\-–(×]+\S*$/, '') : cut).trim(); };       // a name cut off by dots: without the half word
// high: height of the window in points. col: where the titles are, from an earlier look at the same list.
function songTable(lines, high = 1000, col = null, top = 0) {
  let c = col, from = top, title = '', count = 0;
  const head = lines.find((l) => HEAD.test(l.t.trim()));
  if (!c) {
    if (!head) return null;
    const x = Math.max(head.x, head.x + head.w - 0.024);
    const right = lines.filter((l) => Math.abs(l.y - head.y) < 0.012 && l.x > x + 0.08).map((l) => l.x);
    c = { x, r: right.length ? Math.min(...right) : x + 0.3 };
  }
  if (head) {
    from = head.y + head.h;
    const over = lines.filter((l) => l.y < head.y - 0.005 && l.x > c.x - 0.12 && l.x < c.r && l.y > 0.04);
    const big = over.filter((l) => /\p{L}{2}/u.test(l.t)).sort((a, b) => b.h - a.h)[0];
    title = big && big.h > 0.019 ? name(big.t) : '';
    const n = over.map((l) => /\b([\d,]+) songs?\b/i.exec(l.t)).find(Boolean);
    count = n ? +n[1].replace(/,/g, '') : 0;
  }
  const stop = lines.find((l) => END.test(l.t.trim()) && l.y > from && l.x < c.r);
  const mine = lines.filter((l) => l.x >= c.x - 0.006 && l.x < c.x + 0.075 && l.x < c.r && l.y > from && (!stop || l.y < stop.y - 0.01) && !/^\W*(?:[A-Z]\s+)?Autor?\W*$/i.test(l.t) && /[\p{L}\p{N}]/u.test(l.t)).sort((a, b) => a.y - b.y);
  const xs = mine.map((l) => l.x).sort((a, b) => a - b), edge = (xs[xs.length >> 1] || 0) - 0.008;       // words on a cover stand left of the titles
  const groups = [];
  for (const l of mine.filter((l) => l.x >= edge)) { const g = groups[groups.length - 1], p = g && g[g.length - 1]; if (p && (l.y - p.y) * high < 31) g.push(l); else groups.push([l]); }
  const rows = [];
  groups.forEach((g, n) => {
    if (col && (g[0].y - from) * high < 6) return;           // half hidden under the top edge; it was read before
    if (g.length === 1 && (n === 0 || n === groups.length - 1)) return;       // cut off by the edge: it comes back whole after scrolling
    if (/^\d{1,2}:\d\d$/.test(g[0].t)) return;
    rows.push({ title: name(g[0].t), by: g[1] ? artist(g[1].t) : '' });
  });
  return { title, count, rows, ended: !!stop, col: c, top: from };
}
// the playlists in the side list: a name with "Playlist" under it
function library(lines) {
  const side = lines.filter((l) => l.x < 0.25).sort((a, b) => a.y - b.y), out = [];
  side.forEach((l, n) => { const p = side[n - 1]; if (p && /\bplaylist\b/i.test(l.t) && l.y - p.y < 0.035 && l.y > p.y && !/\bplaylists?\b/i.test(p.t)) out.push(name(p.t)); });
  return [...new Set(out)];
}
const key = (r) => (r.title + r.by).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
// the same song seen twice, perhaps spelled a little differently the second time
function sameSong(a, b) {
  if (!a.by && b.by && key(a).length > 5 && sameSong({ title: a.title, by: '' }, { title: b.by, by: '' })) return true;       // only the artist's line was seen
  if (!b.by && a.by && key(b).length > 5 && sameSong({ title: b.title, by: '' }, { title: a.by, by: '' })) return true;
  const one = !a.by || !b.by, x = one ? key({ title: a.title, by: '' }) : key(a), y = one ? key({ title: b.title, by: '' }) : key(b);
  if (x === y) return true;
  const m = Math.max(x.length, y.length), d = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= y.length; j++) { const o = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (x[i - 1] !== y[j - 1])); p = o; } }
  return d[y.length] / m < 0.2;
}

module.exports = { placeOf, songsCommand, asksScreen, visible, about, score, songTable, library, sameSong };
