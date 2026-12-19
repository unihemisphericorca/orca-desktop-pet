// Waiting for "Orca", off the main thread. Sound is kept in memory for a few seconds at most and thrown away;
// what other people say is turned into text only to look for her name, and is never saved, logged or sent on.
// As soon as she is called it says so (she falls quiet at once), then hands over the
// sound so far, so the better model hears your sentence from its beginning. While she is talking it also listens for
// you starting to speak, and tells you from her own voice by the words she is saying.
const { parentPort, workerData } = require('worker_threads');
const sherpa = require('sherpa-onnx-node');
const { called } = require('./wake-words');
const { whoIsIt } = require('./turns');

const RATE = 16000, WINDOW = 512;
const LOOK = 2.4 * RATE;             // how much of the last sound is checked
const EVERY = 0.35 * RATE;           // and how often, while someone talks during her turn
const IDLE = 0.8 * RATE;             // less often otherwise: a film or a meeting should not keep the Mac busy
const a = workerData.paths[workerData.small ? 'asr' : 'asrLarge'];
const recognizer = new sherpa.OfflineRecognizer({
  featConfig: { sampleRate: RATE, featureDim: 80 },
  modelConfig: { transducer: { encoder: a.encoder, decoder: a.decoder, joiner: a.joiner }, tokens: a.tokens, numThreads: 2, provider: 'cpu', debug: 0, modelType: 'nemo_transducer' }
});
const vad = new sherpa.Vad({
  sileroVad: { model: workerData.paths.vad, threshold: 0.5, minSilenceDuration: 0.7, minSpeechDuration: 0.2, windowSize: WINDOW, maxSpeechDuration: 25 },
  sampleRate: RATE, numThreads: 1, debug: false
}, 30);

let rest = new Float32Array(0), recent = new Float32Array(0), since = 0, talking = false, maybe = false, taken = 0, cut = false, asked = 0, burst = null;
let mode = { name: true, any: false, saying: '', music: false };
const join = (x, y) => { const o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
const hear = (samples) => { const s = recognizer.createStream(); s.acceptWaveform({ sampleRate: RATE, samples }); recognizer.decode(s); return (recognizer.getResult(s).text || '').trim(); };
function clear() { taken += rest.length; rest = new Float32Array(0); recent = new Float32Array(0); since = 0; talking = false; maybe = false; cut = false; burst = null; vad.reset(); }
// kind: 'name' she was called, 'talk' you started speaking while she was. from: where your words begin, counted in
// samples since the start; voice.js still has the sound, so nothing said meanwhile is lost.
function caught(kind, sure, text) { const from = taken - recent.length; clear(); parentPort.postMessage({ type: 'caught', kind, sure, text, saying: mode.saying, from }); return true; }
function check() {
  since = 0;
  const text = hear(recent);
  if (mode.name) {
    const how = { busy: !!mode.busy, saying: mode.saying, cut };
    if (called(text, how) !== null) return caught('name', true, text);
    // perhaps her name: the better model listens to the same sound, and she only reacts if it agrees
    if (taken - asked > 0.6 * RATE && called(text, { ...how, loose: true }) !== null) { asked = taken; parentPort.postMessage({ type: 'maybe', samples: recent.slice(), how, text, saying: mode.saying, from: taken - recent.length }); }
  }
  if (!mode.any) return false;
  const who = whoIsIt(text, mode.saying, mode.music);
  if (who === 'you' || (who === 'maybe' && maybe)) return caught('talk', who === 'you', text);
  maybe = who === 'maybe';
  return false;
}

// While she talks, what is left of her own voice is faint and yours is not. A sudden louder stretch is cut out and checked
// by itself, so a short "Orca" does not drown in her sentence.
const short = (t) => { const w = String(t).toLowerCase().match(/[a-z']+/g) || [], hers = new Set(String(mode.saying).toLowerCase().match(/[a-z']+/g) || []); return w.length > 0 && w.length <= 3 && !w.some((x) => x.length > 2 && hers.has(x)); };
let levels = [], calm = 0, tried = false;
function louder(w) {
  let e = 0;
  for (const x of w) e += x * x;
  const level = Math.sqrt(e / w.length), usual = levels.length > 20 ? [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.8)] : Infinity;
  const loud = level > Math.max(0.012, usual * 2.2);
  if (!loud || !burst) { levels.push(level); if (levels.length > 130) levels.shift(); }
  if (loud) { if (!burst) { burst = recent.slice(Math.max(0, recent.length - 0.12 * RATE)); tried = false; } calm = 0; } else if (burst) calm += w.length;
  if (!burst) return false;
  burst = join(burst, w);
  const over = calm >= 0.3 * RATE, long = !tried && burst.length >= 0.95 * RATE;
  if (!over && !long) return false;
  tried = true;
  const piece = burst;
  if (over || burst.length > 2 * RATE) burst = null;
  if (piece.length < 0.4 * RATE || (over && piece.length > 2.4 * RATE)) return false;
  const padded = join(new Float32Array(0.2 * RATE), join(piece, new Float32Array(0.2 * RATE)));
  const how = { busy: true, saying: mode.saying, cut: false }, text = hear(padded);
  if (called(text, how) !== null) { recent = piece; return caught('name', true, text); }
  // one or two words and not hers: let the better model listen too
  if (called(text, { ...how, loose: true }) !== null || (over && piece.length < 1.5 * RATE && short(text))) { asked = taken; parentPort.postMessage({ type: 'maybe', samples: padded, how, text, saying: mode.saying, from: taken - piece.length }); }
  return false;
}

parentPort.on('message', (m) => {
  if (m.type === 'clear') { clear(); return; }
  if (m.type === 'mode') { mode = { ...mode, ...m.mode }; return; }
  if (m.type !== 'audio') return;
  rest = join(rest, m.samples);
  while (rest.length >= WINDOW) {
    const w = rest.slice(0, WINDOW); rest = rest.slice(WINDOW); taken += WINDOW;
    vad.acceptWaveform(w);
    while (!vad.isEmpty()) vad.pop();
    const now = vad.isDetected();
    if (mode.busy && mode.name) { if (louder(w)) return; } else { burst = null; }
    recent = join(recent, w);
    if (now && !talking) { recent = recent.slice(Math.max(0, recent.length - 0.8 * RATE)); since = 0; maybe = false; cut = false; }       // what came before you spoke is not part of it
    if (recent.length > LOOK) { recent = recent.slice(recent.length - LOOK); if (talking) cut = true; }
    const was = talking; talking = now;
    if (now) { since += WINDOW; if (since >= (mode.busy || mode.any ? EVERY : IDLE) && check()) return; } else if (was && check()) return;       // once more when the talking stops
  }
});
parentPort.postMessage({ type: 'ready' });
