// A conversation (Claude, ChatGPT): not an article to read from the top. She reads the newest answer, unless you ask
// for the one before or for all of it. Works on the labelled blocks of the window, like pick.js.
const HOST = /^https?:\/\/(?:[\w-]+\.)?(?:claude\.ai\/(?!.*artifact)|chatgpt\.com|chat\.openai\.com|gemini\.google\.com)/i;
const isChat = (owner, url) => /^(?:Claude|ChatGPT)$/i.test(owner) || HOST.test(url || '');
const YOURS = /whitespace-pre-wrap|user-message|user-query/;
const LEAVE = /\bsr-only\b|group\/(?:output|status|tool)|text-secondary|\bprompt\b/;                  // labels, tool runs, the to-do list, the typing box
const size = (bs) => bs.reduce((n, b) => n + b.t.length, 0);

function rows(page) {
  const all = page.blocks.map((b, i) => ({ ...b, i })).filter((b) => !b.z.some((z) => z === 'nav' || z === 'aside' || z === 'dialog' || z === 'footer' || z === 'header'));
  const said = all.filter((b) => !LEAVE.test(b.n) && (b.t.length > 40 || YOURS.test(b.n)));
  if (!said.length) return [];
  // the list of messages: the deepest box that still holds nearly all of the writing
  const held = new Map();
  said.forEach((b) => b.p.forEach((id, d) => { const h = held.get(id) || { d, n: 0, kids: new Set() }; h.n += b.t.length; h.kids.add(b.p[d + 1]); held.set(id, h); }));
  let home = null;
  for (const [id, h] of held) if (h.n >= size(said) * 0.95 && (!home || h.d > home.d)) home = { id, ...h };
  if (!home) return [];
  const out = [];
  for (const b of all) {
    if (b.p[home.d] !== home.id) continue;
    const key = b.p[home.d + 1], last = out[out.length - 1];
    if (last && last.key === key) last.blocks.push(b); else out.push({ key, blocks: [b] });
  }
  return out.map((r) => ({ yours: r.blocks.some((b) => YOURS.test(b.n)), blocks: r.blocks.filter((b) => !LEAVE.test(b.n)) })).filter((r) => r.blocks.length);
}

// back: 0 the newest answer, 1 the one before. all: the whole conversation that is loaded.
// looking: the answer that fills most of the screen. If none is in view, the newest.
function pickChat(page, { back = 0, all = false, looking = false } = {}) {
  const r = rows(page);
  const give = (list) => list.flatMap((x) => x.blocks).map((b) => ({ i: b.i, kind: b.k, l: b.l, text: b.t, row: b.row }));
  if (all) return give(r);
  if (looking) {
    const high = page.height || 0;
    const shown = (x) => { const ys = x.blocks.filter((b) => b.y > -90000); const top = Math.max(0, Math.min(...ys.map((b) => b.y))), end = Math.min(high, Math.max(...ys.map((b) => b.y + b.h))); return ys.length ? Math.max(0, end - top) : 0; };
    const best = r.filter((x) => !x.yours && size(x.blocks) >= 40).map((x) => ({ x, s: shown(x) })).sort((a, b) => b.s - a.s)[0];
    if (best && best.s > 30) return give([best.x]);
  }
  const turns = [[]];
  for (const x of r) { if (x.yours) { if (turns[turns.length - 1].length) turns.push([]); } else turns[turns.length - 1].push(x); }
  const full = turns.filter((t) => t.length);
  const turn = full[full.length - 1 - back];
  if (!turn) return [];
  const last = turn[turn.length - 1];                        // the answer itself; the short notes before it only while there is no answer yet
  return give(size(last.blocks) >= 250 || turn.length === 1 ? [last] : turn);
}
module.exports = { isChat, pickChat, rows };
