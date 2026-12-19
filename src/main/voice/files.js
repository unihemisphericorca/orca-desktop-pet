// Where her voice files live and how to tell whether they are installed.
// Layout inside the voice folder (made by tools/install-voice.js):
//   tts/   model.int8.onnx  voices.bin  tokens.txt  lexicon.txt     (speaking)
//   asr/   encoder.int8.onnx  decoder.int8.onnx  joiner.int8.onnx  tokens.txt   (listening)
//   tts-kokoro/  model.onnx  voices.bin  tokens.txt  lexicon-us-en.txt       (speaking, clearer; used when present)
//   asr-large/   the same four files as asr/, a bigger model                 (listening, more accurate; used when present)
//   my-words.txt  your own pronunciations, one "word = how it sounds" per line
//   vad/   silero_vad.onnx                                           (knows when you stop talking)
const fs = require('fs');
const path = require('path');

const SMALL = { engine: 'kitten', speaker: 1, speed: 1.18 };       // her first voice (KittenTTS speaker 1)
// the clearer voices, by their number inside the Kokoro file
const VOICES = [['heart', 'Heart (warm)', 3], ['bella', 'Bella (bright)', 2], ['sarah', 'Sarah (calm)', 9], ['nicole', 'Nicole (soft, whispery)', 6], ['michael', 'Michael (deeper)', 16]];

const all = (o) => Object.values(o).every((f) => fs.existsSync(f));

function paths(dir) {
  const at = (...p) => path.join(dir, ...p);
  const asr = (d) => ({ encoder: at(d, 'encoder.int8.onnx'), decoder: at(d, 'decoder.int8.onnx'), joiner: at(d, 'joiner.int8.onnx'), tokens: at(d, 'tokens.txt') });
  return {
    tts: { model: at('tts', 'model.int8.onnx'), voices: at('tts', 'voices.bin'), tokens: at('tts', 'tokens.txt'), lexicon: at('tts', 'lexicon.txt') },
    kokoro: { model: at('tts-kokoro', 'model.onnx'), voices: at('tts-kokoro', 'voices.bin'), tokens: at('tts-kokoro', 'tokens.txt'), lexicon: at('tts-kokoro', 'lexicon-us-en.txt') },
    asr: asr('asr'), asrLarge: asr('asr-large'),
    vad: at('vad', 'silero_vad.onnx'),
    myWords: at('my-words.txt')
  };
}

function status(dir) {
  const p = paths(dir);
  const clear = all(p.kokoro), large = all(p.asrLarge);
  return { speak: clear || all(p.tts), listen: (large || all(p.asr)) && fs.existsSync(p.vad), clear, large, small: all(p.tts), smallEar: all(p.asr) };
}

module.exports = { paths, status, SMALL, VOICES };
