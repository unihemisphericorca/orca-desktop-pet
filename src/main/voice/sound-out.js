// Sounds out a word she has never seen, from the rules made by tools/make-sounds.js.
// Each rule says which sounds a letter makes between the letters around it; the longest known context wins.
const WINDOWS = [[4, 4], [3, 4], [3, 3], [2, 3], [2, 2], [1, 2], [2, 1], [1, 1], [0, 1], [0, 0]];    // letters before, after
const PAD = '####';
const VOWEL = /[AIOWYaiuæɑɔəɚɛɜɪʊʌᵻᵊ]/;

function context(word, i, level) {
  const [l, r] = WINDOWS[level];
  const s = PAD + word + PAD;
  return level + ':' + s.slice(i + 4 - l, i + 5 + r);
}

function soundOut(word, model) {
  const out = [];
  for (let i = 0; i < word.length; i++) {
    for (let lv = 0; lv < WINDOWS.length; lv++) {
      const p = model[context(word, i, lv)];
      if (p === undefined) continue;
      if (p) out.push(...p.split(' '));
      break;
    }
  }
  // exactly one main stress: the first one found, or the first full vowel
  let main = false;
  for (let i = 0; i < out.length; i++) {
    if (out[i][0] !== 'ˈ') continue;
    if (main) out[i] = out[i].slice(1); else main = true;
  }
  if (!main) {
    let at = out.findIndex((p) => p[0] === 'ˌ');
    if (at < 0) at = out.findIndex((p) => VOWEL.test(p) && !/[əᵊᵻ]/.test(p));
    if (at < 0) at = out.findIndex((p) => VOWEL.test(p));
    if (at >= 0) out[at] = 'ˈ' + out[at].replace('ˌ', '');
  }
  return out.join('');
}

module.exports = { WINDOWS, context, soundOut };
