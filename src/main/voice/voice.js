// Her voice, in the main process: speaking her replies and listening to you.
// The heavy work happens in two worker threads, started only when first needed, so the pet
// itself never stalls. Nothing you say is recorded to disk: audio goes mic -> memory -> text.
const path = require('path');
const { Worker } = require('worker_threads');
const fs = require('fs');
const { paths, status, SMALL, VOICES } = require('./files');
const { speakable } = require('./speakable');
const { unfinished } = require('./turns');
const { called, nearly } = require('./wake-words');

const KEEP = 5 * 16000;               // seconds of sound kept while the ear is open
const LISTEN_PATIENCE_MS = 12000;     // gives up if you say nothing
const LISTEN_MAX_MS = 40000;          // and never listens longer than this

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
    this.style = { engine: 'kokoro', voice: 'heart', speed: 1 };     // what you picked in the menu
    this.pending = new Map(); this.nextId = 1;
    this.speechEpoch = 0;
    this.listening = false; this.timers = [];
    this.wake = null; this.waking = false; this.maybe = null; this.onCaught = null; this.isCommand = null; this.caughtYou = false;      // the open ear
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
    const w = new Worker(path.join(__dirname, file), { workerData: { paths: this.paths, ...data } });
    w.on('error', (e) => { this.log('voice worker error', file, e && e.message); });
    return w;
  }

  // the clearer voice when it is installed and chosen, otherwise her small one
  engine() {
    const s = this.status();
    return s.clear && (this.style.engine === 'kokoro' || !s.small) ? 'kokoro' : 'kitten';
  }

  setStyle(change) {
    const before = this.engine();
    Object.assign(this.style, change);
    if (this.engine() !== before && this.tts) { this.stopSpeaking(); this.tts.terminate(); }
  }

  ensureTts() {
    if (this.tts) return this.tts;
    const w = this.tts = this.worker('tts-worker.js', { engine: this.engine() });
    this.tts.on('message', (m) => {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (m.error) p.reject(new Error(m.error)); else p.resolve(m);
    });
    this.tts.on('exit', () => { if (this.tts !== w) return; this.tts = null; for (const p of this.pending.values()) p.reject(new Error('voice stopped')); this.pending.clear(); });
    return this.tts;
  }

  make(text) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      const clear = this.engine() === 'kokoro';
      const speaker = clear ? (VOICES.find(([v]) => v === this.style.voice) || VOICES[0])[2] : SMALL.speaker;
      const speed = clear ? this.style.speed : SMALL.speed * this.style.speed;
      // Kokoro works out its own sounds from the plain words; the small voice needs them rewritten first
      this.ensureTts().postMessage({ id, text: clear ? text : speakable(text, (w) => this.known(w)), speaker, speed });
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
      try { m = await this.make(parts[i]); } catch (e) { this.log('voice: speak failed', e.message); return i > 0; }
      if (epoch !== this.speechEpoch) return true;           // she was interrupted
      this.send('voice-chunk', { epoch, samples: m.samples, rate: m.rate, last: i === parts.length - 1, text: parts[i], mood });
    }
    return true;
  }

  stopSpeaking() { this.speechEpoch++; this.send('voice-stop', true); if (this.lowTimer) { clearTimeout(this.lowTimer); this.lowTimer = null; this.send('voice-lower', false); } }

  // ---- listening
  ensureAsr() {
    if (this.asr) return this.asr;
    this.asr = this.worker('asr-worker.js', { large: this.status().large });
    this.asr.on('message', (m) => {
      if (m.type === 'checked') { this.checked(m); return; }
      if (!this.listening) return;
      if (m.type === 'speech') { this.heardAny = true; return; }
      if (m.type === 'partial') { if (this.isCommand && !unfinished(m.text) && this.isCommand(m.text)) this.asr.postMessage({ type: 'enough' }); return; }
      if (m.type === 'nothing' && this.patience) {              // your call itself could not be made out: the command may still come
        this.heardAny = false;
        this.timers.push(setTimeout(() => { if (this.listening && !this.heardAny) { this.stopListening(); this.silent(); } }, this.patience));
        return;
      }
      if (m.type === 'nothing') { if (this.caughtYou) { this.stopListening(); this.silent(); } return; }       // it was only a noise
      if (m.type !== 'text' || !this.listening) return;
      this.stopListening();
      if (m.text) { this.log('voice: heard something'); if (this.onHeard) this.onHeard(m.text); }
      else this.silent();
    });
    this.asr.on('exit', () => { this.asr = null; });
    return this.asr;
  }

  // before: what you had already said when she noticed you
  // patience: how long she waits for your next words, when she may have been called by name
  startListening(before = null, patience = 0) {
    if (this.listening) return;
    if (!this.status().listen) { this.send('voice-problem', 'notinstalled'); return; }
    this.stopSpeaking();                                      // talking over her stops her
    this.listening = true;
    if (this.wake) this.wake.postMessage({ type: 'clear' });
    const w = this.ensureAsr();
    this.caughtYou = !!before; this.patience = patience;
    w.postMessage({ type: 'start', before, patience }, before ? [before.buffer] : []);
    this.send('voice-listening', true);
    this.heardAny = false;
    this.timers.push(setTimeout(() => { if (this.listening) { this.asr && this.asr.postMessage({ type: 'finish' }); } }, LISTEN_MAX_MS));
    this.timers.push(setTimeout(() => { if (this.listening && !this.heardAny) { this.stopListening(); this.silent(); } }, patience || (before ? 4000 : LISTEN_PATIENCE_MS)));
  }

  // audio from the pet's microphone: Float32Array, 16 kHz, mono
  audio(samples) {
    this.lastAudio = Date.now();
    if (!this.listening && this.waking && this.wake) {
      this.kept.push(samples); this.sent += samples.length;      // the last seconds, in memory only
      while (this.kept.length > 1 && this.kept.reduce((n, c) => n + c.length, 0) > KEEP) this.kept.shift();
      this.wake.postMessage({ type: 'audio', samples });
      return;
    }
    if (!this.listening || !this.asr) return;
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

  // ---- the open ear: waits for "Orca" and, while it is her turn, for you starting to speak
  // mode: { name, any, saying, music }, see wake-worker.js. The microphone is open only between openEar and closeEar.
  openEar(mode) {
    if (!this.status().listen) return;
    if (!this.wake) {
      const w = this.wake = this.worker('wake-worker.js', { small: this.status().smallEar, mine: this.mySound() });
      w.on('message', (m) => { if (m.type === 'lower') this.lower(); else if (m.type === 'taught') this.taught(m); else if (m.type === 'maybe') this.askAgain(m); else if (m.type === 'caught' && this.waking && !this.listening && this.onCaught) { this.lowGap = this.noLow = 0; this.onCaught({ ...m, samples: this.since(m.from) }); } });
      this.kept = []; this.sent = 0;
      w.on('exit', () => { if (this.wake === w) { this.wake = null; this.closeEar(); } });
    }
    if (!this.asr) this.ensureAsr();                          // loaded once, so your first words are not kept waiting
    if (this.maybe && Date.now() - this.maybe.at > 15000) this.maybe = null;
    this.wake.postMessage({ type: 'mode', mode });
    if (!this.waking) { this.waking = true; this.openedAt = Date.now(); this.wake.postMessage({ type: 'clear' }); this.send('voice-wake', true); }
  }
  // how you say her name: a table of numbers about the sound of that one word, on this Mac only (name-sound.js)
  get soundFile() { return path.join(path.dirname(this.dir), 'name-sound.json'); }
  mySound() { try { const m = JSON.parse(fs.readFileSync(this.soundFile, 'utf8')); return m && m.known && m.known.length ? m : null; } catch (_) { return null; } }
  teach(on) { if (this.wake) this.wake.postMessage({ type: 'teach', on }); }
  taught(m) {
    if (m.mine) { try { fs.writeFileSync(this.soundFile, JSON.stringify(m.mine), { mode: 0o600 }); } catch (e) { this.log('voice: name not kept', e.code || 'failed'); } }
    if (this.onTaught) this.onTaught(m.n, m.n === 5 && !!m.mine);
  }
  // the small model thinks it may have heard her name: the better one decides
  askAgain(m) {
    if (this.listening || !this.waking) return;
    if (this.maybe) { this.after = m; return; }              // one at a time: the newest waits its turn
    this.maybe = { ...m, id: ++this.nextId, at: Date.now() };
    this.ensureAsr().postMessage({ type: 'check', id: this.maybe.id, samples: m.samples });
  }
  checked(r) {
    const m = this.maybe;
    if (!m || m.id !== r.id) return;
    this.maybe = null;
    const next = this.after; this.after = null;
    if (this.listening || !this.waking) return;
    const yes = called(r.text, m.how) !== null, close = !yes && m.how.busy && m.samples.length < 2 * 16000 ? nearly(r.text, m.saying) : null;
    if (!yes && !close) { if (m.how.busy) this.log('ear: checked, not her name'); if (next) this.askAgain(next); return; }       // never what was said
    this.lowGap = this.noLow = 0;
    if (this.onCaught) this.onCaught({ kind: 'name', sure: yes || close.sure, text: yes ? r.text : close.text, saying: m.saying, samples: this.since(m.from) });
  }
  // everything heard from that sample until now
  since(from) {
    const all = new Float32Array(this.kept.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of this.kept) { all.set(c, at); at += c.length; }
    this.kept = [];
    const yours = all.slice(Math.max(0, all.length - (this.sent - from)));
    // what is left of her own voice is faint next to yours: begin where the loud part begins, a little earlier
    const F = 800, loud = [];
    for (let i = 0; i + F <= yours.length; i += F) { let e = 0; for (let j = i; j < i + F; j++) e += yours[j] * yours[j]; loud.push(Math.sqrt(e / F)); }
    const first = loud.findIndex((x) => x >= Math.max(...loud) * 0.15);
    return yours.slice(Math.max(0, (first - 4) * F));
  }
  // you may be starting to speak over her: quieter for a moment, so the microphone hears you and not her
  // Only a little, only for a moment, and when it was not you (her own sound from the speakers), ever less often.
  lower() {
    const now = Date.now();
    if (now < (this.noLow || 0)) return;
    this.lowGap = Math.min(60000, (this.lowGap || 2500) * 2); this.noLow = now + this.lowGap;
    this.send('voice-lower', true);
    clearTimeout(this.lowTimer);
    this.lowTimer = setTimeout(() => this.send('voice-lower', false), 1200);
  }
  // the ear is open, but no sound has come from the microphone for a while (not even silence)
  get deaf() { return this.waking && Date.now() - Math.max(this.lastAudio || 0, this.openedAt || 0) > 10000; }
  closeEar() { if (this.waking) { this.waking = false; this.send('voice-wake', false); } }

  shutdown() {
    this.closeEar();
    if (this.wake) this.wake.terminate();
    this.stopListening();
    if (this.tts) this.tts.terminate();
    if (this.asr) this.asr.terminate();
  }
}

module.exports = { Voice, sentences };
