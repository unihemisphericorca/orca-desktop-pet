// Listening, off the main thread. Audio comes in as 16 kHz chunks; the detector finds where you
// start and stop talking, and one finished sentence is turned into text. Nothing is saved.
const { parentPort, workerData } = require('worker_threads');
const sherpa = require('sherpa-onnx-node');

const RATE = 16000;
const WINDOW = 512;
const a = workerData.paths.asr;
const recognizer = new sherpa.OfflineRecognizer({
  featConfig: { sampleRate: RATE, featureDim: 80 },
  modelConfig: { transducer: { encoder: a.encoder, decoder: a.decoder, joiner: a.joiner }, tokens: a.tokens, numThreads: 3, provider: 'cpu', debug: 0, modelType: 'nemo_transducer' }
});
const vad = new sherpa.Vad({
  sileroVad: { model: workerData.paths.vad, threshold: 0.5, minSilenceDuration: 0.55, minSpeechDuration: 0.25, windowSize: WINDOW, maxSpeechDuration: 25 },
  sampleRate: RATE, numThreads: 1, debug: false
}, 40);
let buffer = new sherpa.CircularBuffer(40 * RATE);
let done = false;

function transcribe(samples) {
  const s = recognizer.createStream();
  s.acceptWaveform({ sampleRate: RATE, samples });
  recognizer.decode(s);
  return (recognizer.getResult(s).text || '').trim();
}

function drain() {
  while (!vad.isEmpty() && !done) {
    const seg = vad.front(false);
    vad.pop();
    const text = transcribe(seg.samples);
    if (text) { done = true; parentPort.postMessage({ type: 'text', text }); }
  }
}

parentPort.on('message', (m) => {
  if (m.type === 'start') { vad.reset(); buffer.reset(); done = false; return; }
  if (done) return;
  if (m.type === 'audio') {
    buffer.push(m.samples);
    while (buffer.size() >= WINDOW) {
      vad.acceptWaveform(buffer.get(buffer.head(), WINDOW, false));
      buffer.pop(WINDOW);
    }
    drain();
  } else if (m.type === 'finish') {           // time ran out while you were still speaking
    vad.flush(); drain();
    if (!done) { done = true; parentPort.postMessage({ type: 'text', text: '' }); }
  }
});
parentPort.postMessage({ type: 'ready' });
