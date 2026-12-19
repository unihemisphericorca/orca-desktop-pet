// Runs native/orca-read, the small program that reads window text through macOS Accessibility.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const LIVE = path.join(process.resourcesPath || '', 'orca-read');
const FILE = fs.existsSync(LIVE) ? LIVE : path.join(__dirname, '..', '..', '..', 'native', 'orca-read');

class Helper {
  constructor(log, file = FILE) { this.log = log; this.file = file; this.child = null; this.waiting = new Map(); this.id = 0; }
  installed() { return fs.existsSync(this.file); }
  start() {
    if (this.child) return this.child;
    const c = this.child = spawn(this.file, [], { stdio: ['pipe', 'pipe', 'ignore'] });
    let buf = '';
    c.stdout.setEncoding('utf8');
    c.stdout.on('data', (d) => {
      buf += d;
      for (let at; (at = buf.indexOf('\n')) >= 0;) {
        const line = buf.slice(0, at); buf = buf.slice(at + 1);
        let m; try { m = JSON.parse(line); } catch (_) { continue; }
        const w = this.waiting.get(m.id);
        if (w) { this.waiting.delete(m.id); clearTimeout(w.timer); w.done(m); }
      }
    });
    c.stdin.on('error', () => {});
    const gone = () => { if (this.child === c) this.child = null; for (const w of this.waiting.values()) { clearTimeout(w.timer); w.done({ error: 'stopped' }); } this.waiting.clear(); };
    c.on('error', (e) => { this.log('read helper', e.message); gone(); });
    c.on('exit', gone);
    return c;
  }
  ask(what, extra = {}, ms = 25000) {
    return new Promise((done) => {
      const id = ++this.id;
      const timer = setTimeout(() => { this.waiting.delete(id); done({ error: 'slow' }); }, ms);
      this.waiting.set(id, { done, timer });
      this.start().stdin.write(JSON.stringify({ id, do: what, ...extra }) + '\n');
    });
  }
  stop() { if (this.child) this.child.stdin.end(); this.child = null; }      // it puts the browser back as it was, then exits
}

module.exports = { Helper };
