// Where her voice files live and how to tell whether they are installed.
// Layout inside the voice folder (made by tools/install-voice.js):
//   tts/   model.int8.onnx  voices.bin  tokens.txt  lexicon.txt     (speaking)
//   asr/   encoder.int8.onnx  decoder.int8.onnx  joiner.int8.onnx  tokens.txt   (listening)
//   vad/   silero_vad.onnx                                           (knows when you stop talking)
const fs = require('fs');
const path = require('path');

const SPEAKER = 1;      // the voice you chose (KittenTTS speaker 1)
const SPEED = 1.05;

function paths(dir) {
  return {
    tts: { model: path.join(dir, 'tts', 'model.int8.onnx'), voices: path.join(dir, 'tts', 'voices.bin'), tokens: path.join(dir, 'tts', 'tokens.txt'), lexicon: path.join(dir, 'tts', 'lexicon.txt') },
    asr: { encoder: path.join(dir, 'asr', 'encoder.int8.onnx'), decoder: path.join(dir, 'asr', 'decoder.int8.onnx'), joiner: path.join(dir, 'asr', 'joiner.int8.onnx'), tokens: path.join(dir, 'asr', 'tokens.txt') },
    vad: path.join(dir, 'vad', 'silero_vad.onnx')
  };
}

function status(dir) {
  const p = paths(dir);
  const all = (o) => Object.values(o).every((f) => fs.existsSync(f));
  return { speak: all(p.tts), listen: all(p.asr) && fs.existsSync(p.vad) };
}

module.exports = { paths, status, SPEAKER, SPEED };
