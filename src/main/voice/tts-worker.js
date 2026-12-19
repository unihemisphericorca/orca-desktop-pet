// Runs her voice off the main thread: making speech takes a moment and must never freeze her.
// Two engines: Kokoro (clearer, gets exact sounds from pronounce.js) and KittenTTS (her first, smaller voice).
const { parentPort, workerData } = require('worker_threads');
const sherpa = require('sherpa-onnx-node');
const { Pronouncer } = require('./pronounce');

const clear = workerData.engine === 'kokoro';
const k = workerData.paths.kokoro, t = workerData.paths.tts;
const tts = new sherpa.OfflineTts({
  model: clear
    ? { kokoro: { model: k.model, voices: k.voices, tokens: k.tokens, lexicon: k.lexicon }, debug: false, numThreads: 4, provider: 'cpu' }
    : { kitten: { model: t.model, voices: t.voices, tokens: t.tokens, lexicon: t.lexicon }, debug: false, numThreads: 3, provider: 'cpu' },
  maxNumSentences: 1
});
const pronouncer = clear ? new Pronouncer(k.lexicon, workerData.paths.myWords) : null;

parentPort.on('message', ({ id, text, speaker, speed }) => {
  try {
    const req = { text, sid: speaker, speed, enableExternalBuffer: false };         // Electron does not allow native buffers
    if (clear) {
      const sounds = pronouncer.say(text);
      if (!/[\p{L}]/u.test(sounds)) { parentPort.postMessage({ id, samples: new Float32Array(1200), rate: 24000 }); return; }       // nothing to say: a short silence
      req.text = '';
      req.generationConfig = { sid: speaker, speed, phonemeCodepoints: [[...sounds].slice(0, 500).map((c) => c.codePointAt(0))] };
    }
    const a = tts.generate(req);
    parentPort.postMessage({ id, samples: a.samples, rate: a.sampleRate }, [a.samples.buffer]);
  } catch (e) {
    parentPort.postMessage({ id, error: String(e && e.message || e) });
  }
});
parentPort.postMessage({ ready: true });
