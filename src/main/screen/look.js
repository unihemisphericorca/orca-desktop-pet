// "Look at my screen", only when asked. Takes one picture into a private temporary folder, reads the words,
// hides anything that looks secret, deletes the picture, and hands back text and a small preview image.
// Nothing is kept and nothing is sent: the preview window you approve is the only way it goes on.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { nativeImage } = require('electron');
const { appWindows } = require('./windows');
const { readText } = require('./ocr');
const { guardedWindow, redact } = require('./guard');

const MAX_TEXT = 3500;      // how much text is passed on

function shot(args, file) {
  return new Promise((resolve, reject) => execFile('/usr/sbin/screencapture', ['-x', '-o', ...args, file], { timeout: 15000 }, (e) => (e ? reject(e) : resolve())));
}

// mode: 'window' (the one you were just using) or 'screen' (everything)
async function look(mode, ownPid) {
  const wins = await appWindows(ownPid);
  const front = wins[0];
  const refuse = (why, detail) => ({ ok: false, why, detail });
  if (mode === 'window') {
    if (!front) return refuse('nowindow');
    const g = guardedWindow(front);
    if (g) return refuse('guarded', g);
  } else {
    const g = wins.map((w) => [w, guardedWindow(w)]).find(([, why]) => why === 'password manager' || why === 'private window');
    if (g) return refuse('guarded-screen', g[1]);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-look-'));
  fs.chmodSync(dir, 0o700);
  const file = path.join(dir, 'look.png');
  try {
    try { await shot(mode === 'window' ? ['-l', String(front.id)] : [], file); } catch (_) { return refuse('nopermission'); }
    if (!fs.existsSync(file) || fs.statSync(file).size < 1000) return refuse('nopermission');
    const img = nativeImage.createFromPath(file);
    const size = img.getSize();
    const preview = img.resize({ width: Math.min(size.width, 900) }).toDataURL();
    let raw = '';
    try { raw = await readText(file); } catch (_) { return refuse('ocrfailed'); }
    const r = redact(raw);
    let text = r.text.replace(/\n{3,}/g, '\n\n').trim();
    const cut = text.length > MAX_TEXT;
    if (cut) text = text.slice(0, MAX_TEXT).replace(/\s\S*$/, '') + ' …';
    return { ok: true, source: mode === 'window' ? `${front.owner}${front.name ? ' – ' + front.name.slice(0, 60) : ''}` : 'Your whole screen', preview, text, hidden: r.hidden, cut };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });       // the picture is gone as soon as it is read
  }
}

module.exports = { look };
