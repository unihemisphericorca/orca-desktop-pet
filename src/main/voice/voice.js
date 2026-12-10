// Her voice, in the main process: speaking her replies and listening to you.
// The heavy work happens in two worker threads, started only when first needed, so the pet
// itself never stalls. Nothing you say is recorded to disk: audio goes mic -> memory -> text.
const path = require('path');
const { Worker } = require('worker_threads');
const fs = require('fs');
const { paths, status, SPEAKER, SPEED } = require('./files');
const { speakable } = require('./speakable');

const LISTEN_PATIENCE_MS = 12000;     // gives up if you say nothing
const LISTEN_MAX_MS = 30000;          // and never listens longer than this

// Text for the speaking voice: no symbols or emoji, laughs kept, split into sentences so the first one starts early.
function sentences(text) {
  const clean = String(text).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, ' ').replace(/…/g, '.').replace(/\s+/g, ' ').trim();
  const parts = clean.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) || [];
  const out = [];
  for (const p of parts.map((s) => s.trim()).filter(Boolean)) {
    if (out.length && (out[out.length - 1].length < 14 || p.length < 10)) out[out.length - 1] += ' ' + p;      // very short bits join their neighbour
    else out.push(p);
  }
  // a long opening sentence starts at its first comma, so she begins talking sooner
  const m = out.length && out[0].length > 40 && /^(.{12,}?[,;:])\s+(.{12,})$/.exec(out[0]);
  if (m) out.splice(0, 1, m[1], m[2]);
  return out;
}

class Voice {
  constructor(dir, log, send) {
    this.dir = dir; this.log = log; this.send = send;     // send(channel, payload) goes to the pet window
    this.paths = paths(dir);
    this.tts = null; this.asr = null;
    this.pending = new Map(); this.nextId = 1;
    this.speechEpoch = 0;
    this.listening = false; this.timers = [];
    this.onHeard = null;                                    // set by main: called with the words you said
  }

  status() { return status(this.dir); }

  // is this word in her pronunciation list? (read once)
  known(word) {
    if (!this.words) {
      try { this.words = new Set(fs.readFileSync(this.paths.tts.lexicon, 'utf8').split('\n').map((l) => l.slice(0, l.indexOf(' ')).toLowerCase())); }
      catch (_) { return true; }
    }
    return this.words.has(word);
  }

  worker(file, data) {
    const w = new Worker(path.join(__dirname, file), { workerData: { paths: this.paths, speaker: SPEAKER, speed: SPEED, ...data } });
    w.on('error', (e) => { this.log('voice worker error', file, e && e.message); });
    return w;
  }

  ensureTts() {
    if (this.tts) return this.tts;
    this.tts = this.worker('tts-worker.js');
    this.tts.on('message', (m) => {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (m.error) p.reject(new Error(m.error)); else p.resolve(m);
    });
    this.tts.on('exit', () => { this.tts = null; for (const p of this.pending.values()) p.reject(new Error('voice stopped')); this.pending.clear(); });
    return this.tts;
  }

  make(text) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.ensureTts().postMessage({ id, text });
    });
  }

  // Say her reply. Sentences are made one after another and sent to the pet to play as they arrive.
  // Each piece is sent with its own words, so they appear as she says them. false = nothing could be said.
  async speak(text, mood) {
    if (!this.status().speak) return false;
    const epoch = ++this.speechEpoch;
    const parts = sentences(text);
    for (let i = 0; i < parts.length; i++) {
      let m;
      try { m = await this.make(speakable(parts[i], (w) => this.known(w))); } catch (e) { this.log('voice: speak failed', e.message); return i > 0; }
      if (epoch !== this.speechEpoch) return true;           // she was interrupted
      this.send('voice-chunk', { epoch, samples: m.samples, rate: m.rate, last: i === parts.length - 1, text: parts[i], mood });
    }
    return true;
  }

  stopSpeaking() { this.speechEpoch++; this.send('voice-stop', true); }

  // ---- listening
  ensureAsr() {
    if (this.asr) return this.asr;
    this.asr = this.worker('asr-worker.js');
    this.asr.on('message', (m) => {
      if (m.type !== 'text' || !this.listening) return;
      this.stopListening();
      if (m.text) { this.log('voice: heard something'); if (this.onHeard) this.onHeard(m.text); }
      else this.silent();
    });
    this.asr.on('exit', () => { this.asr = null; });
    return this.asr;
  }

  startListening() {
    if (this.listening) return;
    if (!this.status().listen) { this.send('voice-problem', 'notinstalled'); return; }
    this.stopSpeaking();                                      // talking over her stops her
    this.listening = true;
    const w = this.ensureAsr();
    w.postMessage({ type: 'start' });
    this.send('voice-listening', true);
    this.heardAny = false;
    this.timers.push(setTimeout(() => { if (this.listening) { this.asr && this.asr.postMessage({ type: 'finish' }); } }, LISTEN_MAX_MS));
    this.timers.push(setTimeout(() => { if (this.listening && !this.heardAny) { this.stopListening(); this.silent(); } }, LISTEN_PATIENCE_MS));
  }

  // audio from the pet's microphone: Float32Array, 16 kHz, mono
  audio(samples) {
    if (!this.listening || !this.asr) return;
    let peak = 0;
    for (let i = 0; i < samples.length; i += 16) peak = Math.max(peak, Math.abs(samples[i]));
    if (peak > 0.04) this.heardAny = true;                    // anything above room noise stops the "you said nothing" timer
    this.asr.postMessage({ type: 'audio', samples }, [samples.buffer]);
  }

  // nothing was said
  silent() { if (this.onSilent) this.onSilent(); else this.send('voice-problem', 'nospeech'); }

  stopListening() {
    if (!this.listening) return;
    this.listening = false;
    this.timers.forEach(clearTimeout); this.timers = [];
    this.send('voice-listening', false);
  }

  shutdown() {
    this.stopListening();
    if (this.tts) this.tts.terminate();
    if (this.asr) this.asr.terminate();
  }
}

module.exports = { Voice, sentences };
