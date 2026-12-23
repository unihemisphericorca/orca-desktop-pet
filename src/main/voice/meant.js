// You called her, or it sounded like it: what of the words after that is meant for her?
const { hush, nod, yoursOnly } = require('./turns');
const { called, nearly } = require('./wake-words');
const { readCommand, asksScreen } = (() => ({ ...require('../read/words'), ...require('../read/screen') }))();
const { musicCommand } = require('../music-words');

const OPENING = /^\W*(?:can|could|will|would|what|what's|who|where|when|why|how|tell|play|open|go|come|please|skip|stop|wait)\b/i;
const list = (t) => String(t).toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}']+/gu) || [];

// "Okay. Stop reading.", "Or cut, stop reading": what is left when the misheard name is taken off
function afterName(text) {
  const w = String(text).trim().split(/\s+/);
  for (let n = Math.min(3, w.length); n > 0; n--) {
    const near = nearly(w.slice(0, n).join(' '));
    if (near && !near.sure) return w.slice(n).join(' ');
  }
  return String(text).trim();
}
// a short sentence with "stop" in it, however the rest was heard. Not "don't stop", and not when she is saying that word herself
function stopIn(text, saying = '') {
  const w = list(text), hers = new Set(list(saying)), t = w.join(' ');
  if (!w.length || w.length > 7 || /\b(?:don't|dont|not|never|can't|bus|non|without)\b/.test(t)) return '';
  if (/\b(?:stop|stops|stopped|top|stock) (?:it |that |the )?(?:read\w*|talk\w*|speak\w*)/.test(t)) return 'stop reading';
  if (/^(?:the )?reading$/.test(t)) return 'stop reading';       // the first word was lost
  const m = /\b(?:stop|quiet|shush|hush)\b/.exec(t);
  return m && !hers.has(m[0]) && w.length <= 5 ? 'stop' : '';
}

// c: how she was called, { kind, sure, text, saying, waited }. reading: she is in the middle of reading.
// Returns { go: words } to act on, { wait: true } to keep listening for the rest, or { no: true } when it was not for her.
function meant(heard, c, reading, more = () => false) {
  const request = (t) => hush(t) || !!readCommand(t, reading) || !!musicCommand(t) || asksScreen(t) || OPENING.test(t) || more(t);
  const named = called(heard, { busy: !!c.saying, saying: c.saying });
  if (named !== null) return /\p{L}{2,}/u.test(named) ? { go: stopIn(named, c.saying) || named } : { wait: true };       // only her name: she waits for the rest
  // her name was known by its sound, so these words came after it
  if (c.clean) { const s = stopIn(heard, c.saying) || stopIn(afterName(heard), c.saying); return s ? { go: s } : request(heard) || list(heard).length > 1 ? { go: heard } : { wait: true }; }
  let text = heard;
  if (c.saying) text = yoursOnly(heard, c.saying) || yoursOnly(c.text, c.saying);        // one short word can drown in hers: then what the first model heard
  if (c.kind !== 'name') return { go: text };
  const rest = afterName(text), stop = stopIn(rest, c.saying);
  if (stop) return { go: stop };
  if (/\p{L}{2,}/u.test(rest) && request(rest)) return { go: rest };
  if (!c.sure) return (!/\p{L}{2,}/u.test(rest) || nod(rest)) && !c.waited ? { wait: true } : { no: true };       // so far only what may be her name: the command is still coming
  // her name was clear at first, and came out wrong the second time ("Poker, can you read this"): from where the request begins
  const after = (/^\W*[\p{L}']+[,.!?]\s+(.+)$/u.exec(text) || [])[1];
  if (after && request(after)) return { go: after };
  const first = called(c.text) || (text.split(/\s+/).length > 4 ? text : '');
  if (!first) return { wait: true };
  const from = text.toLowerCase().indexOf(first.split(/[\s,.!?]/)[0].toLowerCase());
  return { go: from >= 0 ? text.slice(from) : first };
}
// so far only her name, or what may be it: the rest is still coming
const onlyName = (t) => called(t, { loose: true }) === '' || !/\p{L}{2,}/u.test(afterName(t));
module.exports = { meant, onlyName, afterName, stopIn };
