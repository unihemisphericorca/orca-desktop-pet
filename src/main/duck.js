// Turns Spotify down while you or Orca are talking, and back up afterwards, so she does not take lyrics for your words
// and you can hear her. The Spotify app on this Mac is asked directly (quick, no Premium needed; macOS asks you once);
// if that is refused, or the music plays on another device, Spotify's web connection is used instead.
const fs = require('fs');
const { execFile, execFileSync } = require('child_process');

const DOWN = 0.2;                    // of your own volume
const AFTER = 1100;                  // quiet this long before it goes back up, so it does not pump between sentences
const running = (then) => execFile('pgrep', ['-x', 'Spotify'], (e) => then(!e));
const script = (lines) => lines.flatMap((l) => ['-e', l]);
const ask = (lines) => new Promise((res) => execFile('osascript', script(lines), { timeout: 60000 }, (e, out) => res(e ? null : String(out).trim())));
const fade = (to) => ['tell application "Spotify"', 'set v to sound volume', `repeat with i from 1 to 5`, `set sound volume to round (v + (${to} - v) * i / 5)`, 'delay 0.03', 'end repeat', `set sound volume to ${to}`, 'end tell'];

class Duck {
  constructor(file, log, web) {
    this.file = file; this.log = log; this.web = web;        // web: { get() -> { playing, volume }, set(v) }
    this.on = true; this.why = new Set(); this.was = null; this.low = null; this.job = Promise.resolve(); this.timer = null; this.until = null;
  }
  // left turned down by a crash or a forced quit: put it back
  recover() {
    let s; try { s = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (_) { return; }
    this.was = s.was; this.low = s.low; this.how = s.how;
    this.settle();
  }
  hold(reason) { if (!this.on) return; clearTimeout(this.timer); this.why.add(reason); this.settle(); }
  release(reason) { if (!this.why.delete(reason) && this.was === null) return; clearTimeout(this.timer); if (!this.why.size) this.timer = setTimeout(() => this.settle(), AFTER); }
  // her voice: held for as long as the sound sent to play lasts, even if "finished" never arrives
  speaking(seconds) {
    this.ends = Math.max(this.ends || 0, Date.now()) + seconds * 1000;
    this.hold('voice');
    clearTimeout(this.until); this.until = setTimeout(() => this.quiet(), this.ends - Date.now() + 4000);
  }
  quiet() { this.ends = 0; clearTimeout(this.until); this.release('voice'); }
  settle() { this.job = this.job.then(() => (this.why.size ? this.down() : this.up())).catch((e) => this.log('duck failed', e && e.message)); return this.job; }

  async down() {
    if (this.was !== null) return;
    let v = null, how = 'app';
    if (!this.refused && await new Promise(running)) {
      const r = await ask(['tell application "Spotify"', 'return (player state as text) & "," & sound volume', 'end tell']);
      if (r === null) { this.refused = true; this.log('duck: Spotify app would not answer, using the web connection'); }
      else if (/^playing/.test(r)) v = +r.split(',')[1];
    }
    if (v === null) {                                        // another device, or not allowed to ask the app
      how = 'web';
      const s = await this.web.get();
      if (s && s.playing && typeof s.volume === 'number') v = s.volume;
    }
    if (v === null || v < 8 || !this.why.size) return;       // nothing playing, or already as good as silent
    this.was = v; this.low = Math.max(4, Math.round(v * DOWN)); this.how = how;
    try { fs.writeFileSync(this.file, JSON.stringify({ was: this.was, low: this.low, how })); } catch (_) { /* only a safety net */ }
    await this.put(this.low);
    this.log('duck: down');
  }
  async up() {
    if (this.was === null) return;
    const { was, low, how } = this;
    let now = null;
    if (how === 'app') { if (await new Promise(running)) { const r = await ask(['tell application "Spotify" to return sound volume']); now = r === null ? null : +r; } }
    else { const s = await this.web.get(); now = s ? s.volume : null; }
    if (now !== null && Math.abs(now - low) <= 2) await this.put(was);             // you changed it meanwhile: yours stays
    this.was = this.low = null;
    try { fs.unlinkSync(this.file); } catch (_) { /* already gone */ }
    this.log('duck: up');
  }
  put(v) { return this.how === 'app' ? ask(fade(v)) : this.web.set(v); }
  // "louder" while it is turned down changes what it goes back to
  nudge(step) { if (this.was === null) return false; this.was = Math.max(0, Math.min(100, this.was + step)); return true; }
  setOn(on) { this.on = on; if (!on) { this.why.clear(); this.settle(); } }
  // quitting: no time to wait for anything
  quit() { if (this.was === null || this.how !== 'app') return; try { execFileSync('osascript', script(['if application "Spotify" is running then', `tell application "Spotify" to set sound volume to ${this.was}`, 'end if']), { timeout: 1500 }); fs.unlinkSync(this.file); } catch (_) { /* recover() does it next time */ } }
}
module.exports = { Duck };
