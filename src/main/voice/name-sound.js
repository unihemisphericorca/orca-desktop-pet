// Knows her name by its sound, the way you say it, instead of by its spelling: the speech models write a short "Orca" as
// "okay", "orga" or "aka". You say it a few times once; only a small table of numbers about the sound is kept, never the sound.
const RATE = 16000, FRAME = 400, HOP = 160, N = 512, BANDS = 26, COEF = 12;
const mel = (f) => 2595 * Math.log10(1 + f / 700), hz = (m) => 700 * (10 ** (m / 2595) - 1);
const edges = Array.from({ length: BANDS + 2 }, (_, i) => hz(mel(100) + (mel(7000) - mel(100)) * i / (BANDS + 1)) * N / RATE);
const filters = Array.from({ length: BANDS }, (_, b) => { const w = []; for (let k = Math.ceil(edges[b]); k < edges[b + 2]; k++) w.push([k, k < edges[b + 1] ? (k - edges[b]) / (edges[b + 1] - edges[b]) : (edges[b + 2] - k) / (edges[b + 2] - edges[b + 1])]); return w; });
const hann = Float64Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (FRAME - 1)));
const dct = Array.from({ length: COEF }, (_, c) => Float64Array.from({ length: BANDS }, (_, b) => Math.cos(Math.PI * (c + 1) * (b + 0.5) / BANDS) * (1 + 6 * Math.sin(Math.PI * (c + 1) / 22)) / 7));
const turnR = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), turnI = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N));
function fft(re, im) {
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
  for (let len = 2; len <= N; len <<= 1) for (let i = 0, s = N / len; i < N; i += len) for (let k = 0; k < len / 2; k++) {
    const a = i + k, b = a + len / 2, wr = turnR[k * s], wi = turnI[k * s], xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
    re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
  }
}
// one row of numbers for every hundredth of a second: the colour of the sound, and how it is changing. Loudness is left out
function look(samples) {
  const rows = [], power = [];
  for (let at = 0; at + FRAME <= samples.length; at += HOP) {
    const re = new Float64Array(N), im = new Float64Array(N);
    let e = 0;
    for (let i = 0; i < FRAME; i++) { const s = samples[at + i]; e += s * s; re[i] = (s - 0.95 * (at + i ? samples[at + i - 1] : 0)) * hann[i]; }
    fft(re, im);
    const bands = filters.map((f) => Math.log(f.reduce((n, [k, w]) => n + w * (re[k] * re[k] + im[k] * im[k]), 0) + 1e-7));
    rows.push(dct.map((d) => d.reduce((n, x, b) => n + x * bands[b], 0))); power.push(Math.sqrt(e / FRAME));
  }
  return { rows, power };
}
// the loud stretch of a recording: where the word is
function word(samples) {
  const { rows, power } = look(samples);
  const top = Math.max(...power), quiet = [...power].sort((a, b) => a - b)[Math.floor(power.length * 0.1)] || 0, line = Math.max(top * 0.08, quiet * 2.5);
  let peak = power.indexOf(top), a = peak, b = peak;
  const loud = (i) => i >= 0 && i < power.length && power[i] >= line;
  for (;;) { let n = 1; while (n <= 14 && !loud(a - n)) n++; if (n > 14) break; a -= n; }          // the k in the middle is a short silence
  for (;;) { let n = 1; while (n <= 14 && !loud(b + n)) n++; if (n > 14) break; b += n; }
  return { rows: shape(rows.slice(a, b + 1)), from: a * HOP, to: (b + 1) * HOP + FRAME };
}
function shape(rows) {
  if (!rows.length) return [];
  const mean = rows[0].map((_, c) => rows.reduce((n, r) => n + r[c], 0) / rows.length);
  const flat = rows.map((r) => r.map((x, c) => x - mean[c]));
  return flat.map((r, i) => { const p = flat[Math.max(0, i - 2)], q = flat[Math.min(flat.length - 1, i + 2)]; return [...r, ...r.map((_, c) => (q[c] - p[c]) * 0.7)]; });
}
// how different two sounds are, when one may be said faster than the other. 0 is the same
function apart(A, B) {
  const n = A.length, m = B.length;
  if (n < 12 || m < 12 || n > m * 2 || m > n * 2) return 99;
  let prev = new Float64Array(m + 1).fill(Infinity), now;
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    now = new Float64Array(m + 1).fill(Infinity);
    const mid = i * m / n, r = Math.max(8, m * 0.25);
    for (let j = Math.max(1, Math.floor(mid - r)); j <= Math.min(m, Math.ceil(mid + r)); j++) {
      let d = 0; const a = A[i - 1], b = B[j - 1];
      for (let c = 0; c < a.length; c++) { const x = a[c] - b[c]; d += x * x; }
      d = Math.sqrt(d);
      now[j] = Math.min(prev[j - 1] + 2 * d, prev[j] + d, now[j - 1] + d);
    }
    prev = now;
  }
  return prev[m] / (n + m);
}
// near: the middle one of the three best matches among the ways you said it
const distance = (rows, known) => { const d = known.map((k) => apart(rows, k)).sort((a, b) => a - b); return d.length > 2 ? (d[0] + d[1]) / 2 : d[0]; };
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

// Your five times: the odd one out (a cough, another word) is dropped. null when they differ too much to learn from
function learn(takes) {
  let known = takes.filter((k) => k.length >= 15 && k.length <= 130);
  const self = (l) => l.map((k, i) => distance(k, l.filter((_, j) => j !== i)));
  while (known.length > 3) { const d = self(known), worst = d.indexOf(Math.max(...d)); if (d[worst] <= mid(d) * 1.5) break; known = known.filter((_, i) => i !== worst); }
  if (known.length < 3) return null;
  const usual = mid(self(known));
  return usual > 12 ? null : { known: known.map((k) => k.map((r) => r.map((x) => Math.round(x * 100) / 100))), usual: Math.round(usual * 100) / 100 };
}

// Is this piece of sound her name (alone), or does it begin with it? Returns { score, end } with score under 1 for yes
function match(samples, mine, more = false) {
  if (!mine) return null;
  const line = Math.min(14.5, Math.max(11.5, mine.usual * 2.1));
  if (!more) { const w = word(samples); return { score: distance(w.rows, mine.known) / line, end: w.to }; }
  const { rows, power } = look(samples), top = Math.max(...power), a = power.findIndex((p) => p >= top * 0.08), long = mid(mine.known.map((k) => k.length));
  let best = { score: 9, end: 0 };
  for (let n = Math.round(long * 0.7); n <= long * 1.4 && a + n <= rows.length; n += 3) { const d = distance(shape(rows.slice(a, a + n)), mine.known) / (line * 0.88); if (d < best.score) best = { score: d, end: (a + n) * HOP }; }
  return best;
}

// Follows the microphone and cuts out what begins after a moment of quiet: one short word, or the start of a sentence
class Spotter {
  constructor() { this.levels = []; this.clear(); }
  clear() { this.piece = null; this.calm = 0; this.still = 0; this.past = false; this.before = []; }
  // w: the next 512 samples. Returns { samples, more } when there is something to compare, otherwise null
  push(w) {
    let e = 0; for (const x of w) e += x * x;
    const level = Math.sqrt(e / w.length), quiet = this.levels.length > 20 ? [...this.levels].sort((a, b) => a - b)[Math.floor(this.levels.length * 0.25)] : 0.004;
    this.levels.push(level); if (this.levels.length > 150) this.levels.shift();
    const loud = level > Math.max(0.0022, quiet * 2.6);
    if (!this.piece) {
      this.before.push(w); if (this.before.length > 5) this.before.shift();
      if (!loud) { this.still++; this.past = false; return null; }
      if (this.past) return null;                            // still the same sentence
      if (this.still < 5) { this.still = 0; return null; }
      this.piece = [...this.before]; this.calm = 0; this.still = 0;
      return null;
    }
    this.piece.push(w); this.calm = loud ? 0 : this.calm + 1;
    const over = this.calm >= 8, full = this.piece.length >= 44;
    if (!over && !full) return null;
    const samples = new Float32Array(this.piece.length * w.length); this.piece.forEach((c, i) => samples.set(c, i * w.length));
    const long = this.piece.length - this.calm - 5;
    this.piece = null; this.before = []; this.past = !over; this.still = over ? 8 : 0; this.calm = 0;
    return long < 5 ? null : { samples, more: !over };
  }
}
module.exports = { look, word, shape, apart, distance, learn, match, Spotter };
