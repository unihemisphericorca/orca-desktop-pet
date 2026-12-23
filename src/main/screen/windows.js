// The list of windows on screen, front to back. Only names and sizes: nothing is captured here.
const { execFile } = require('child_process');

const SCRIPT = `
ObjC.import('CoreGraphics');
function run() {
  const o = $.kCGWindowListOptionOnScreenOnly | $.kCGWindowListExcludeDesktopElements;
  const l = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(o, $.kCGNullWindowID)));
  return JSON.stringify(l.map((w) => ({ id: w.kCGWindowNumber, owner: w.kCGWindowOwnerName || '', name: w.kCGWindowName || '',
    layer: w.kCGWindowLayer, pid: w.kCGWindowOwnerPID, x: w.kCGWindowBounds ? w.kCGWindowBounds.X : 0, y: w.kCGWindowBounds ? w.kCGWindowBounds.Y : 0, w: w.kCGWindowBounds ? w.kCGWindowBounds.Width : 0, h: w.kCGWindowBounds ? w.kCGWindowBounds.Height : 0 })));
}`;

function list() {
  return new Promise((resolve) => {
    execFile('osascript', ['-l', 'JavaScript', '-e', SCRIPT], { timeout: 8000, maxBuffer: 4e6 }, (err, out) => {
      if (err) return resolve([]);
      try { resolve(JSON.parse(out)); } catch (_) { resolve([]); }
    });
  });
}

// real application windows (not menu bar, dock or overlays), excluding our own app, frontmost first
async function appWindows(ownPid) {
  return (await list()).filter((w) => w.layer === 0 && w.pid !== ownPid && w.w > 120 && w.h > 80);
}

module.exports = { appWindows };
