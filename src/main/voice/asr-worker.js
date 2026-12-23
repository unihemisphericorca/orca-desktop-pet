// Listening, off the main thread. Audio comes in as 16 kHz chunks; the detector finds where you
// start and stop talking, and one finished sentence is turned into text. Nothing is saved.
const { parentPort, workerData } = require('worker_threads');
const sherpa = require('sherpa-onnx-node');
const { unfinished } = require('./turns');
const { onlyName } = require('./meant');

const RATE = 16000;
const WINDOW = 512;
const a = workerData.large ? workerData.paths.asrLarge : workerData.paths.asr;
const recognizer = new sherpa.OfflineRecognizer({
  featConfig: { sampleRate: RATE, featureDim: 80 },
  modelConfig: { transducer: { encoder: a.encoder, decoder: a.decoder, joiner: a.joiner }, tokens: a.tokens, numThreads: 4, provider: 'cpu', debug: 0, modelType: 'nemo_transducer' }
});
const vad = new sherpa.Vad({
  sileroVad: { model: workerData.paths.vad, threshold: 0.5, minSilenceDuration: 0.55, minSpeechDuration: 0.25, windowSize: WINDOW, maxSpeechDuration: 25 },
  sampleRate: RATE, numThreads: 1, debug: false
}, 40);
let buffer = new sherpa.CircularBuffer(40 * RATE);
let done = true, said = '', quiet = 0, blank = false, spoke = false, told = false, patience = 0;

// Silence, after the 0.55 s the detector already waits, before she takes it that you have finished.
// When she was called by name and only that was heard so far, she keeps listening without a break: starting again would
// cut off the first word of your command.
const FINISHED = 0.75 * RATE, STILL_THINKING = 2.2 * RATE;

function transcribe(samples) {
  const s = recognizer.createStream();
  s.acceptWaveform({ sampleRate: RATE, samples });
  recognizer.decode(s);
  return (recognizer.getResult(s).text || '').trim();
}

function finish(text) { done = true; parentPort.postMessage({ type: 'text', text }); }
function drain() {
  while (!vad.isEmpty() && !done) {
    const seg = vad.front(false);
    vad.pop();
    const text = transcribe(seg.samples);
    if (text) { said = (said ? said.replace(/[.]\s*$/, '') + ' ' : '') + text; quiet = 0; parentPort.postMessage({ type: 'partial', text: said }); }       // main ends it at once if this is a command
    else if (!said) blank = true;
  }
}
function listen(samples) {
  buffer.push(samples);
  while (buffer.size() >= WINDOW && !done) {
    vad.acceptWaveform(buffer.get(buffer.head(), WINDOW, false));
    buffer.pop(WINDOW);
    spoke = vad.isDetected();
    if (spoke) { quiet = 0; if (!told) { told = true; parentPort.postMessage({ type: 'speech' }); } } else quiet += WINDOW;
    if (!vad.isEmpty()) drain();
    if (blank && !said && !spoke && quiet >= RATE) { blank = false; parentPort.postMessage({ type: 'nothing' }); }
    if (said && !spoke && quiet >= (patience && onlyName(said) ? patience : unfinished(said) ? STILL_THINKING : FINISHED)) finish(said);
  }
}

parentPort.on('message', (m) => {
  if (m.type === 'start') { vad.reset(); buffer.reset(); done = false; said = ''; quiet = 0; told = false; blank = false; patience = (m.patience || 0) / 1000 * RATE; if (m.before) listen(m.before); return; }
  if (m.type === 'check') { parentPort.postMessage({ type: 'checked', id: m.id, text: transcribe(m.samples) }); return; }        // was that her name?
  if (m.type === 'enough') { if (!done && said && !spoke) finish(said); return; }        // it is a command she knows: no need to wait
  if (done) return;
  if (m.type === 'audio') listen(m.samples);
  else if (m.type === 'finish') { vad.flush(); drain(); if (!done) finish(said); }        // time ran out while you were still speaking
});
parentPort.postMessage({ type: 'ready' });
