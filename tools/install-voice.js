#!/usr/bin/env node
// Installs her voice: the files for speaking and listening, checked against fixed checksums.
//
//   npm run voice:install            asks first, then installs into the app's data folder
//   node tools/install-voice.js --dir /some/folder     installs somewhere else
//   node tools/install-voice.js --from /some/folder    uses archives you already downloaded (still checked)
//
// Everything comes from the official k2-fsa/sherpa-onnx GitHub releases over HTTPS. Each download
// is compared with a SHA-256 written down below; if it does not match, nothing is installed.
// Only Node's own modules are used. Nothing is run from the downloaded files.

const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const https = require('https');
const crypto = require('crypto');
const readline = require('readline');
const { execFileSync } = require('child_process');

const REL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download';
const ITEMS = [
  { what: 'Speaking: KittenTTS nano voice (Apache-2.0)', file: 'kitten-nano-en-v0_8-int8.tar.bz2', url: `${REL}/tts-models/kitten-nano-en-v0_8-int8.tar.bz2`,
    sha256: '6fa5be852612ce761094ba74ee6123b4fc4acfefa79bf64dc63acae4a83af2fd', mb: 31.2, to: 'tts', pick: ['model.int8.onnx', 'voices.bin', 'tokens.txt'] },
  { what: 'Listening: NeMo Parakeet 110M English (CC-BY-4.0)', file: 'sherpa-onnx-nemo-parakeet_tdt_transducer_110m-en-36000-int8.tar.bz2', url: `${REL}/asr-models/sherpa-onnx-nemo-parakeet_tdt_transducer_110m-en-36000-int8.tar.bz2`,
    sha256: 'f628312e9fdf8686374cb01a69425c41732529d540860311f16f37cbc32cfe9b', mb: 108.0, to: 'asr', pick: ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'] },
  { what: 'Knowing when you stop talking: Silero voice detector (MIT)', file: 'silero_vad.onnx', url: `${REL}/asr-models/silero_vad.onnx`,
    sha256: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6', mb: 0.6, to: 'vad', plain: true },
  // the better pair, used whenever they are present; the two small ones above stay as a fallback
  { what: 'Speaking, clearer: Kokoro 82M v1.0 (Apache-2.0)', file: 'kokoro-multi-lang-v1_0.tar.bz2', url: `${REL}/tts-models/kokoro-multi-lang-v1_0.tar.bz2`,
    sha256: '60703707bc05ccd48d60e1eb723f38b07d6e474795a0b6a588d7220400e0f7a4', mb: 349.9, to: 'tts-kokoro', pick: ['model.onnx', 'voices.bin', 'tokens.txt', 'lexicon-us-en.txt'] },
  { what: 'Listening, more accurate: NeMo Parakeet TDT 0.6B v2 English (CC-BY-4.0)', file: 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2', url: `${REL}/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2`,
    sha256: '6fc4426b54aa549a0019b8a75b8dea59164e71790a37ac56a045ad57f915f714', mb: 482.4, to: 'asr-large', pick: ['encoder.int8.onnx', 'decoder.int8.onnx', 'joiner.int8.onnx', 'tokens.txt'] }
];
// words her speaking voice does not know on its own, so her laughs are not skipped
const EXTRA_WORDS = 'hehe h ɛ h ˈ ɛ\nheh h ˈ ɛ\nhmph h ə m f\nteehee t i h ˈ i\n';

function defaultDir() {
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'Orca Pet', 'voice');
  if (process.platform === 'win32') return path.join(process.env.APPDATA || os.homedir(), 'Orca Pet', 'voice');
  return path.join(os.homedir(), '.config', 'Orca Pet', 'voice');
}

function download(url, dest, hops = 0) {
  return new Promise((resolve, reject) => {
    if (hops > 5) return reject(new Error('too many redirects'));
    const u = new URL(url);
    if (u.protocol !== 'https:' || !['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'].includes(u.hostname)) {
      return reject(new Error('refusing to download from ' + u.hostname));
    }
    https.get(u, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(download(new URL(res.headers.location, u).toString(), dest, hops + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const hash = crypto.createHash('sha256');
      const out = fs.createWriteStream(dest);
      let got = 0;
      res.on('data', (c) => { hash.update(c); got += c.length; process.stdout.write(`\r   ${(got / 1e6).toFixed(1)} MB`); });
      res.pipe(out);
      out.on('finish', () => { process.stdout.write('\n'); resolve(hash.digest('hex')); });
      out.on('error', reject);
    }).on('error', reject);
  });
}

function hashOf(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (c) => h.update(c)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

async function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((r) => rl.question(question, (a) => { rl.close(); r(a.trim().toLowerCase()); }));
}

const complete = (dir, it) => (it.plain ? [it.file] : it.pick).every((f) => fs.existsSync(path.join(dir, it.to, f)));

async function main() {
  const fi = process.argv.indexOf('--from');
  const from = fi > 0 ? path.resolve(process.argv[fi + 1]) : null;
  const di = process.argv.indexOf('--dir');
  const dir = di > 0 ? path.resolve(process.argv[di + 1]) : defaultDir();
  console.log('Her voice will be installed into:\n  ' + dir + '\n');
  let total = 0;
  const todo = ITEMS.filter((it) => !complete(dir, it));
  if (!todo.length) { console.log('Everything is already there.'); return; }
  for (const it of todo) { console.log(` - ${it.what}\n   ${it.file}  ${it.mb} MB\n   ${it.url}`); total += it.mb; }
  console.log(`\nAbout ${total.toFixed(0)} MB. Each file is checked against a fixed checksum before it is used.`);
  if (!process.argv.includes('--yes') && (await ask('\nInstall? (y/N) ')) !== 'y') { console.log('Cancelled. Nothing was downloaded.'); return; }

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-voice-'));
  try {
    for (const it of todo) {
      const have = from && path.join(from, it.file);
      const local = have && fs.existsSync(have);
      console.log(`\n${local ? 'Using' : 'Downloading'} ${it.file}`);
      const archive = local ? have : path.join(work, it.file);
      const got = local ? await hashOf(have) : await download(it.url, archive);
      if (got !== it.sha256) throw new Error(`Checksum mismatch for ${it.file}\n  expected ${it.sha256}\n  got      ${got}\nNothing was installed from it.`);
      console.log('   checksum ok');
      const target = path.join(dir, it.to);
      fs.mkdirSync(target, { recursive: true });
      if (it.plain) { fs.copyFileSync(archive, path.join(target, it.file)); continue; }
      const ex = path.join(work, 'x-' + it.to);
      fs.mkdirSync(ex);
      execFileSync('tar', ['-xjf', archive, '-C', ex], { stdio: 'inherit' });
      const root = path.join(ex, fs.readdirSync(ex)[0]);
      for (const f of it.pick) fs.copyFileSync(path.join(root, f), path.join(target, f));
    }
    if (todo.some((it) => it.to === 'tts')) {
    // her word list: the standard English list shipped with the app, plus her laughs
    const base = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '..', 'assets', 'voice', 'lexicon-us-en.txt.gz')));
    fs.writeFileSync(path.join(dir, 'tts', 'lexicon.txt'), Buffer.concat([base, Buffer.from(EXTRA_WORDS)]));
    }
    console.log('\nDone. Restart the pet, then use the menu: Her voice.');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error('\nFailed: ' + e.message); process.exit(1); });
