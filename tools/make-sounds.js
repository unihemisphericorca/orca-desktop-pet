#!/usr/bin/env node
// Teaches her to sound out words that are not in her dictionary (names, brands, tech words).
// It learns from the 178,000-word list already shipped with the app, so nothing is downloaded.
//
//   node tools/make-sounds.js           writes assets/voice/sounds-us-en.json.gz
//   node tools/make-sounds.js --test    trains on 95% of the words and reports how well it does on the rest
//
// How: each letter of each word is lined up with the sounds it makes (EM), then the sound of a letter is learned
// from the letters around it, longest context first. Only contexts that change the answer are kept.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { WINDOWS, context, soundOut } = require('../src/main/voice/sound-out');

const DIR = path.join(__dirname, '..', 'assets', 'voice');
const STRESS = /[ˈˌ]/;
const lines = zlib.gunzipSync(fs.readFileSync(path.join(DIR, 'lexicon-us-en.txt.gz'))).toString('utf8').split('\n');
const words = [];
for (const l of lines) {
  const at = l.indexOf(' ');
  const w = l.slice(0, at);
  if (!/^[a-z]{2,}$/.test(w)) continue;
  const ph = [];                                              // a stress mark travels with the sound after it
  let mark = '';
  for (const p of l.slice(at + 1).trim().split(/\s+/)) { if (STRESS.test(p)) mark = p; else { ph.push(mark + p); mark = ''; } }
  if (ph.length && ph.length <= w.length * 2) words.push([w, ph]);
}

const MAX = 3;                                                // sounds one letter can make (x is "ks")
function align(set, rounds) {
  let prob = null;
  const bare = (p) => p.replace(STRESS, '');
  for (let r = 0; r <= rounds; r++) {
    const count = new Map(), total = new Map();
    const out = [];
    for (const [w, ph] of set) {
      const n = w.length, m = ph.length;
      const plain = ph.map(bare);
      const key = (i, j, k) => w[i] + '|' + plain.slice(j, j + k).join(' ');
      const score = (i, j, k) => (prob ? (prob.get(key(i, j, k)) || 1e-7) : [0.2, 1, 0.1, 0.01][k]);
      const best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(-Infinity));
      const from = Array.from({ length: n + 1 }, () => new Int8Array(m + 1));
      best[0][0] = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) {
        if (best[i][j] === -Infinity) continue;
        for (let k = 0; k <= MAX && j + k <= m; k++) {
          const s = best[i][j] + Math.log(score(i, j, k));
          if (s > best[i + 1][j + k]) { best[i + 1][j + k] = s; from[i + 1][j + k] = k; }
        }
      }
      if (best[n][m] === -Infinity) continue;
      const parts = new Array(n);
      for (let i = n, j = m; i > 0; i--) {
        const k = from[i][j];
        parts[i - 1] = ph.slice(j - k, j).join(' ');
        const kk = key(i - 1, j - k, k);
        count.set(kk, (count.get(kk) || 0) + 1); total.set(w[i - 1], (total.get(w[i - 1]) || 0) + 1);
        j -= k;
      }
      if (r === rounds) out.push([w, parts]);
    }
    if (r === rounds) return out;
    prob = new Map([...count].map(([k, c]) => [k, c / total.get(k[0])]));
  }
}

function train(set) {
  const aligned = align(set, 6);
  const model = {};
  for (let lv = WINDOWS.length - 1; lv >= 0; lv--) {          // smallest context first
    const seen = new Map();
    for (const [w, parts] of aligned) for (let i = 0; i < w.length; i++) {
      const c = context(w, i, lv);
      let m = seen.get(c);
      if (!m) seen.set(c, m = new Map());
      m.set(parts[i], (m.get(parts[i]) || 0) + 1);
    }
    for (const [c, m] of seen) {
      let top = '', n = -1, all = 0;
      for (const [p, k] of m) { all += k; if (k > n) { n = k; top = p; } }
      if (lv < WINDOWS.length - 1 && (all < 2 || n / all < 0.5)) continue;       // too rare or undecided
      // what would the shorter contexts have said?
      let shorter = null;
      const [L, R] = WINDOWS[lv];
      for (let s = lv + 1; s < WINDOWS.length && shorter === null; s++) {
        const [l, r] = WINDOWS[s];
        const body = c.slice(c.indexOf(':') + 1);
        const k = s + ':' + body.slice(L - l, L + 1 + r);
        if (model[k] !== undefined) shorter = model[k];
      }
      if (shorter !== top) model[c] = top;
    }
  }
  return model;
}

if (process.argv.includes('--test')) {
  const test = words.filter((_, i) => i % 20 === 7), rest = words.filter((_, i) => i % 20 !== 7);
  const model = train(rest);
  let exact = 0, loose = 0, err = 0, len = 0;
  for (const [w, ph] of test) {
    const a = soundOut(w, model).replace(/ /g, ''), b = ph.join('');
    const p = (s) => s.replace(/[ˈˌ]/g, '').replace(/ᵊ/g, 'ə').replace(/ɾ/g, 't');
    if (a === b) exact++;
    if (p(a) === p(b)) loose++;
    const x = [...p(a)], y = [...p(b)];
    let row = y.map((_, j) => j + 1); row.unshift(0);
    for (let i = 1; i <= x.length; i++) { const nx = [i]; for (let j = 1; j <= y.length; j++) nx[j] = Math.min(nx[j - 1] + 1, row[j] + 1, row[j - 1] + (x[i - 1] !== y[j - 1])); row = nx; }
    err += row[y.length]; len += y.length;
  }
  console.log(`${test.length} unseen words: ${(100 * loose / test.length).toFixed(1)}% every sound right, ${(100 * exact / test.length).toFixed(1)}% with stress too, ${(100 * err / len).toFixed(1)}% of sounds wrong; ${Object.keys(model).length} rules`);
} else {
  const model = train(words);
  const file = path.join(DIR, 'sounds-us-en.json.gz');
  fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(model), { level: 9 }));
  console.log(`${Object.keys(model).length} rules, ${(fs.statSync(file).size / 1e6).toFixed(2)} MB -> ${path.relative(process.cwd(), file)}`);
}
