// Runs her voice off the main thread: making speech takes a moment and must never freeze her.
const { parentPort, workerData } = require('worker_threads');
const sherpa = require('sherpa-onnx-node');

const t = workerData.paths.tts;
const tts = new sherpa.OfflineTts({
  model: { kitten: { model: t.model, voices: t.voices, tokens: t.tokens, lexicon: t.lexicon }, debug: false, numThreads: 3, provider: 'cpu' },
  maxNumSentences: 1
});

parentPort.on('message', ({ id, text }) => {
  try {
    const a = tts.generate({ text, sid: workerData.speaker, speed: workerData.speed, enableExternalBuffer: false });   // Electron does not allow native buffers
    parentPort.postMessage({ id, samples: a.samples, rate: a.sampleRate }, [a.samples.buffer]);
  } catch (e) {
    parentPort.postMessage({ id, error: String(e && e.message || e) });
  }
});
parentPort.postMessage({ ready: true });
