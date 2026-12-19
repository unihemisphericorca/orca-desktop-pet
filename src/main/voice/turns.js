// Whose turn is it? Small rules for a natural conversation: is that you or her own voice coming back through the
// microphone, have you finished your sentence, and was it meant for her at all.
const words = (t) => String(t).toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}']+/gu) || [];
function apart(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const o = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = o; } }
  return d[b.length];
}
const CONTROL = /\b(?:stop|pause|wait|hold on|hang on|skip|quiet|shush|orca|hey|hello|listen|no no|one (?:second|moment|sec)|excuse me|slow down|slower|faster|go back|continue|number \w+)\b/i;

// Heard while she is talking. saying: the words she is saying about now. 'you', 'maybe' (check again in a moment) or null.
// music: a song is playing, and singers also talk; then only words you would use to stop her count.
function matcher(saying) {
  const hers = new Set(words(saying)), list = [...hers];
  return (w) => hers.has(w) || (w.length > 3 && list.some((x) => Math.abs(x.length - w.length) <= 2 && apart(w, x) / Math.max(w.length, x.length) <= 0.4));
}
function whoIsIt(heard, saying, music) {
  const h = words(heard), hers = new Set(words(saying));
  if (!h.length) return null;
  const isHers = matcher(saying);
  const yours = h.filter((w) => !isHers(w));
  const control = CONTROL.exec(heard);
  const ctl = control && words(control[0]).some((w) => !hers.has(w));
  if (ctl && (!music || h.length <= 6)) return 'you';
  if (music) return null;
  const share = yours.length / h.length;
  if ((yours.length >= 4 && share >= 0.6) || (yours.length >= 2 && share >= 0.8)) return 'you';
  if (yours.length >= 2 && share >= 0.6) return 'maybe';
  return null;
}

// The end of her own sentence can be caught just before yours: take it off. A run of her words, not one or two.
function yoursOnly(text, saying) {
  const isHers = matcher(saying), parts = String(text).split(/\s+/).filter(Boolean);
  let n = 0;
  while (n < parts.length && words(parts[n]).every(isHers)) n++;
  return n >= 3 || n === parts.length ? parts.slice(n).join(' ') : String(text);
}

// The last word of a thought that is still going: "read the part about", "I want it to, like, um"
const OPEN = /(?:\b(?:and|or|but|so|because|cause|if|when|like|um+|uh+|er+|hmm+|the|a|an|to|of|in|on|at|for|from|with|about|that|which|is|are|was|my|your|this|then|than|maybe|also|i|you|she|he|they|we|it's|i'm|not|just|want|can|could|would|should|how|what|where)|[,–—-])\W*$/i;
const unfinished = (t) => OPEN.test(String(t).replace(/[.?!]+\s*$/, (m) => (/\?/.test(m) ? m : ''))) && !/\?\s*$/.test(t);

// little noises that mean "I am listening", not "stop": she carries on
const NOD = /^(?:(?:m+h*m+|hm+|uh huh|ah+|oh+|o+h|wow|well|yeah|yep|yes|right|okay|ok|nice|cool|interesting|i see|really|ha(?:ha)*|huh|sure|true|good|great|um+|uh+|er+)[\s,.!?]*)+$/i;
const nod = (t) => NOD.test(String(t).trim()) || words(t).join('').length < 2;

// "Stop", "be quiet", "that's enough": silence, at once and without an answer
const HUSH = /^\W*(?:(?:please|okay|ok|no|hey|oh|orca|just|can you|could you|will you|now)[\s,.!?]+)*(?:stop(?: it| that| now| please| (?:talking|speaking|reading|the reading)(?: (?:now|please|to me|this|it))?)?|(?:be |stay |keep )?quiet|shush|hush|shut up|silence|enough|that'?s enough|never ?mind|cancel(?: that)?)(?:[\s,.!?]+(?:please|now|orca|thanks|thank you|stop))*\W*$/i;
const hush = (t) => HUSH.test(String(t).replace(/[\u2019]/g, "'"));

const control = (t) => CONTROL.test(t);
module.exports = { hush, control, yoursOnly, whoIsIt, unfinished, nod };
