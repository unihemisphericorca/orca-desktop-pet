// "Orca": was she called in what was just heard, and what was said to her? Her name alone is enough, but it must be
// used as a name: at the start of a sentence ("Orca, can you read this"), or at the end ("stop, Orca"). Talking about
// orcas does not call her. Speech models write her name in many ways; SURE is taken at once, MAYBE is checked again by
// the better model first.
const SURE = "(?:orcas?|orka|orko|orker|orkah|olka|holka|hoca|hoka|hoker|hocker|horka|horca|hawca|hawka|hawker|aurca|aurka|auca|auka|auker|ulca|orga|auger|augur|or ca|or ka|oh ?r ?ca)";
const MAYBE = "(?:oka|arca|arka|alka|olga|auga|okay|ok|oh god|okra|orchid|walker|worker|parker|corker|or car|all car|all ca|or cut|or to|or kah?|or|oh|[aou]{1,2}[lr]?[ckg]{1,2}(?:a|ah|o|er|as|a's))";
const LEAD = "(?:(?:hey|hello|hallo|hi|okay|ok|oh|ah|um+|uh+|so|and|but|well|yo|no|yes|yeah|wait|stop|please|sorry|there|now|alright|all right|excuse me)[\\s,.!?-]+)*";
// "Orca is a whale", "orca whales": about them, not to her. With a comma after it, it is a name again.
const ABOUT = "(?!\\s+(?:is|are|was|were|has|had|can't|can (?!you|u\\b|we|i\\b)|could (?!you|we|i\\b)|will (?!you)|lives?|swims?|eats?|whales?|pods?|pet|app|project|desktop|and the|populations?|calf|calves|or|named|called|means|which|that)\\b)";
const NOT_HER = /(?:^|\s)(?:a|an|the|my|your|our|this|that|these|those|killer|about|with|to|for|of|and|or|like|love|loves|than|baby|new|named|called|is|was|little|see|saw|be|as|by|from|in|on|both|every|one|two|name)\s*$/i;
const STOPPER = /^(?:(?:please|okay|ok|no|hey|wait|oh)[\s,.!?]+)*(?:stop|wait|pause|quiet|be quiet|shush|hush|enough|hold on|hang on|thanks|thank you|hey|hello|skip|continue|listen)\b/i;
const word = (w) => /[\p{L}\p{N}]/u.test(w);

const build = (name) => ({
  start: new RegExp(`^\\W*${LEAD}${name}(?![\\p{L}'])(?:(?=\\s*[,.!?;:-])|${ABOUT})[\\s,.!?;:-]*`, 'iu'),
  end: new RegExp(`^(.+?)([\\s,.!?]+)${name}\\W*$`, 'iu'),
  any: new RegExp(`(?<![\\p{L}'])${name}(?![\\p{L}'])${ABOUT}[\\s,.!?;:-]*`, 'igu')
});
const STRICT = build(SURE), LOOSE = build(MAYBE);
const ORCAS = /\borcas?\b/i;

function find(text, re, o) {
  // each sentence may begin with her name; the last call counts
  const parts = text.split(/(?<=[.!?])\s+/);
  for (let n = parts.length - 1; n >= 0; n--) {
    if (n === 0 && o.cut) break;                             // the beginning is missing, so this may be the middle of a sentence
    const s = parts.slice(n).join(' '), m = re.start.exec(s);
    if (m) return s.slice(m[0].length).trim();
  }
  const e = re.end.exec(text);
  if (e && e[1].split(/\s+/).length <= 14 && (/,/.test(e[2]) || (!NOT_HER.test(e[1]) && STOPPER.test(e[1])))) return e[1].trim();
  if (o.busy) {                                              // while she talks her own voice may come first: anywhere will do
    let m, at = -1;
    re.any.lastIndex = 0;
    while ((m = re.any.exec(text))) if (!NOT_HER.test(text.slice(0, m.index)) && !(o.hers && o.hers.has(m[0].toLowerCase().replace(/[^a-z' ]/g, '').trim()))) at = m.index + m[0].length;
    if (at >= 0) return text.slice(at).trim();
  }
  return null;
}

// null when she was not called; otherwise the words meant for her ('' when there were none).
// loose: also near misses. busy: she is talking now. saying: what she is saying, so reading about orcas does not call her.
// cut: the start of what was said is missing.
function called(heard, { loose = false, busy = false, saying = '', cut = false } = {}) {
  const text = String(heard).replace(/[’]/g, "'").trim();
  if (!word(text)) return null;
  if (ORCAS.test(saying)) {
    // her own voice says it too: only with a word beside it that she is not saying
    const m = /\b(hey|hello|stop|wait|pause|okay|listen)[\s,.!?]+(?:orca|orka)\b[\s,.!?]*(.*)$|\b(?:orca|orka)[\s,.!?]+((?:stop|wait|pause|can you|could you|please|hold on|be quiet|skip|what|read)\b.*)$/i.exec(text);
    if (!m) return null;
    const near = (m[1] || m[3].split(/\s+/)[0]).toLowerCase();
    if (new RegExp(`\\b${near}\\b`, 'i').test(saying)) return null;
    return m[1] ? (m[2] || (/stop|wait|pause/i.test(m[1]) ? m[1] : '')).trim() : m[3].trim();
  }
  const o = { busy, cut };
  let got = find(text, STRICT, o);
  if (got === null && loose) got = find(text, LOOSE, { ...o, hers: new Set(String(saying).toLowerCase().match(/[a-z']+/g) || []) });
  if (got === '') { const b = /\b(stop|wait|pause)[\s,.!?]+\S+(?:\s\S+)?\W*$/i.exec(text); if (b && got === '') return b[1]; }       // "Stop, Orca": the word before her name was the message
  // "Aka, can you read this", "Awk, stop reading": a word like her name, then clearly a request. Not a plain "okay"
  if (got === null && !busy && !cut) { const r = REQUEST.exec(text); if (r && (loose || !/^o ?k(?:ay)?$/i.test(r[1]))) return r[2].trim(); }
  return got;
}
const REQUEST = /^\W*((?:h|w|y|f)?(?:[aou]{1,2}|al|ul)[rlwv]?(?:c|k|ck|g|kh|ch|q)+(?:a|ah|o|oh|er|ar|or|as|us|e|ay)?|ok|orcher|ogre)[\s,.!?]+((?:can you|could you|will you|please|stop|read|what|who|where|when|why|how|tell|play|pause|skip|continue|open|go|be quiet)\b.*)$/i;
// While she talks, a short burst of your voice comes through clipped, and "Orca" is heard as "okay", "oh God" or "or could".
// Returns null, or { text, sure }: sure when a word like "stop" follows; otherwise she only falls quiet and listens, and
// carries on by herself when nothing is asked.
const NEAR = /^(?:(?:hey|hello|oh) )?(?:(?:h|w|y)?(?:[aou]{1,2}[rlw]?h?|or|al|aw)(?:c|k|ck|g|kh|ch|q)+(?:a|ah|o|oh|er|ar|or|as|a's|ers|us|ay|e|re)?s?|okay|ok|o k|ogre|orchid|orchard|occur|oh (?:god|good|guy|car|cut|gosh|ok|okay|come|got)|or (?:could|can|cut|car|go|god|good|got|the|to|a|at|what|come|else)|all (?:could|good|go)|our (?:car|god)|i (?:got|go)|walk her|hawk her)$/;
const STOPS = /\b(?:stop|stops|stopped|pause|quiet)(?: (?:it|that|now|please|talking|reading|the reading|for now))*$/;
function nearly(heard, saying = '') {
  const t = (String(heard).toLowerCase().match(/[a-z']+/g) || []).join(' '), w = t.split(' '), hers = new Set(String(saying).toLowerCase().match(/[a-z']+/g) || []);
  if (!t || w.length > 5) return null;
  const s = STOPS.exec(t);
  if (s) {                                                   // "... stop", short, and she is not saying that word herself
    const before = t.slice(0, s.index).trim();
    return before && before.split(' ').length <= 2 && !hers.has(s[0].split(' ')[0]) && !/\b(?:you|please|i|we|he|she|they|it|let's|lets|must|will|just|and|then|did|does|don't|not|never|can't|bus|to|non|full|the|a)\b/.test(before) ? { text: `Orca, ${s[0].replace(/^stop(?:s|ped)/, 'stop')}.`, sure: true } : null;
  }
  return NEAR.test(t) && !w.some((x) => x.length > 2 && hers.has(x)) ? { text: String(heard), sure: false } : null;
}
module.exports = { called, nearly };
