// Talking to her. Her words come from a small chat-only Hermes on this Mac (its own container,
// no tools, no files, no memory of yours). This file is the only place that talks to it.
//
// Rules it keeps:
//  - It only ever calls 127.0.0.1. The address is a constant, not a setting.
//  - The key is never in the code or on GitHub. It is read once from a file you pick, then kept
//    encrypted with the macOS Keychain (Electron safeStorage). If encryption is not available the
//    key is NOT saved, never stored as plain text.
//  - What you type and what she answers is never written to the log. Only that a chat happened.

const fs = require('fs');
const path = require('path');
const http = require('http');
const { safeStorage } = require('electron');

const HOST = '127.0.0.1';
const PORT = 8643;
const MOODS = ['neutral', 'happy', 'excited', 'playful', 'curious', 'proud', 'shy', 'sleepy', 'sad', 'sulk'];
const MAX_SENT = 600;           // longest message she is sent
const MAX_SHOWN = 420;          // longest reply shown; she is told to keep it short anyway
const KEEP = 12;                // messages of this conversation kept, so she can follow it (not saved to disk)

const ACTS = { play: 'play', pause: 'pause', next: 'next', previous: 'prev', louder: 'volup', quieter: 'voldown' };
const BODY = {
  come: 'goto:near', sleep: 'sleep', wake: 'greet', dance: 'dance', spin: 'doubleroll', flip: 'backflip',
  jump: 'breach', follow: 'follow', explore: 'explore', 'other screen': 'screen'
};
function readAction(words) {
  const t = String(words).trim();
  const low = t.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(ACTS, low)) return { act: ACTS[low] };
  if (/^read\b/.test(low)) return { act: 'read' };
  if (low === 'look' || low === 'look screen') return { act: 'look', mode: low === 'look' ? 'window' : 'screen' };
  const swim = /^swim\s+(laptop\s+)?(middle|left|right|top|bottom|top left|top right|bottom left|bottom right)$/.exec(low);
  if (swim) return { act: 'body', name: 'goto:' + swim[2], laptop: !!swim[1] };
  if (Object.prototype.hasOwnProperty.call(BODY, low)) return { act: 'body', name: BODY[low] };
  const list = /^playlist\b\s*(.*)$/i.exec(t);
  return list ? { act: 'playlist', name: list[1].trim() } : null;
}

class OrcaChat {
  constructor(dir, log, opts = {}) {
    this.file = path.join(dir, 'orca-key.bin');
    this.log = log || (() => {});
    this.host = opts.host || HOST;
    this.port = opts.port || PORT;
    this.history = [];
    this.notes = () => '';          // set by the app: what she remembers, as one line
    this.key = null;
  }

  hasKey() { return fs.existsSync(this.file); }

  // Reads API_SERVER_KEY from the file you chose (her .env.orca) and keeps it encrypted.
  saveKeyFromFile(filePath) {
    let text;
    try { text = fs.readFileSync(filePath, 'utf8'); } catch (_) { return { ok: false, reason: 'unreadable' }; }
    const m = /^\s*API_SERVER_KEY\s*=\s*(\S+)\s*$/m.exec(text);
    if (!m || m[1].length < 16) return { ok: false, reason: 'nokeyinfile' };
    if (!safeStorage.isEncryptionAvailable()) return { ok: false, reason: 'noencryption' };
    fs.writeFileSync(this.file, safeStorage.encryptString(m[1]), { mode: 0o600 });
    this.key = m[1];
    this.log('chat: key saved (encrypted)');
    return { ok: true };
  }

  forgetKey() {
    try { fs.unlinkSync(this.file); } catch (_) { /* already gone */ }
    this.key = null;
    this.history = [];
  }

  loadKey() {
    if (this.key) return this.key;
    if (!this.hasKey() || !safeStorage.isEncryptionAvailable()) return null;
    try { this.key = safeStorage.decryptString(fs.readFileSync(this.file)); } catch (_) { this.key = null; }
    return this.key;
  }

  // One message in, one reply out: { ok, mood, text } or { ok: false, reason }.
  async send(message, max = MAX_SENT) {
    const text = String(message || '').trim().slice(0, Math.min(max, 4500));
    if (!text) return { ok: false, reason: 'empty' };
    const key = this.loadKey();
    if (!key) return { ok: false, reason: 'nokey' };
    const messages = [...this.history, { role: 'user', content: text }];
    const note = this.notes();
    const sent = note ? [{ role: 'system', content: note }, ...messages] : messages;
    let res;
    try {
      res = await this.post(key, { model: 'hermes-agent', stream: false, messages: sent });
    } catch (e) {
      this.log('chat: failed', e && e.code ? e.code : e && e.message);
      return { ok: false, reason: e && e.code === 'ECONNREFUSED' ? 'offline' : e && e.message === 'timeout' ? 'slow' : 'error' };
    }
    if (res.status === 401) return { ok: false, reason: 'badkey' };
    if (res.status < 200 || res.status >= 300) { this.log('chat: http', res.status); return { ok: false, reason: 'error' }; }
    let raw;
    try { raw = JSON.parse(res.body).choices[0].message.content; } catch (_) { return { ok: false, reason: 'error' }; }
    if (typeof raw !== 'string' || !raw.trim()) return { ok: false, reason: 'error' };
    const reply = OrcaChat.parse(raw);
    this.history = [...messages, { role: 'assistant', content: raw }].slice(-KEEP);
    this.log('chat: replied');
    return { ok: true, ...reply };
  }

  // "[happy] Hello!" becomes { mood: 'happy', text: 'Hello!' }. Anything odd falls back to neutral.
  static parse(raw) {
    // "[do: next]" asks the app to do something; only the actions listed in readAction exist
    const doing = /\[do:\s*([^\]]{1,80})\]/i.exec(raw);
    const action = doing ? readAction(doing[1]) : null;
    raw = raw.replace(/\[do:[^\]]*\]/gi, ' ');
    const rem = /\[remember:\s*([^\]]{3,200})\]/i.exec(raw);
    if (rem) raw = raw.replace(rem[0], ' ');
    raw = raw.replace(new RegExp(`^\\s*(${MOODS.join('|')})\\s+(?=[A-Z])`), '[$1] ');   // she sometimes forgets the brackets
    const m = /^\s*\[([a-zA-Z]+)\]\s*/.exec(raw);
    const mood = m && MOODS.includes(m[1].toLowerCase()) ? m[1].toLowerCase() : 'neutral';
    let text = (m ? raw.slice(m[0].length) : raw).replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim();
    if (text.length > MAX_SHOWN) text = text.slice(0, MAX_SHOWN).replace(/\s\S*$/, '') + '…';
    const out = { mood, text: text || 'Hmm?' };
    if (rem) out.remember = rem[1].trim();
    if (action) out.action = action;
    return out;
  }

  post(key, body) {
    return new Promise((resolve, reject) => {
      const data = JSON.stringify(body);
      const req = http.request({
        host: this.host, port: this.port, path: '/v1/chat/completions', method: 'POST', timeout: 90000,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), Authorization: 'Bearer ' + key }
      }, (r) => {
        let out = '';
        r.setEncoding('utf8');
        r.on('data', (c) => { out += c; if (out.length > 2e6) req.destroy(new Error('too big')); });
        r.on('end', () => resolve({ status: r.statusCode, body: out }));
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
      req.end(data);
    });
  }
}

module.exports = { OrcaChat };
