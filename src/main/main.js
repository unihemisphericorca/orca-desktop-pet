// Orca desktop pet — main process.
//
// The whole pet is three window flags plus one hover rule:
//   transparent + frameless  -> no box around the animal
//   alwaysOnTop('screen-saver') -> floats above normal windows and full-screen apps
//   ignoreMouseEvents(true, {forward:true}) -> clicks fall through to whatever is behind,
//     EXCEPT when the cursor is over the orca, where we turn the flag off again.
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, shell, dialog } = require('electron');
const { Spotify } = require('./spotify');
const ROOT = path.join(__dirname, '..', '..');     // project folder (or app.asar)
function log(...a) {
  try {
    fs.appendFileSync(path.join(dataDir(), 'orca.log'),
      new Date().toISOString() + ' ' + a.join(' ') + '\n');
  } catch (e) { /* logging must never break the pet */ }
}

let win = null;
let tray = null;
let spotify = null;
let rebuildTrayMenu = null;   // rebuilt so the Spotify label reflects the current state

// Portable builds unpack to a temp dir, so config and tokens live next to the .exe
// instead — otherwise the Spotify login would be forgotten on every launch.
function dataDir() {
  if (!app.isPackaged) return ROOT;                           // running from source
  // macOS: never write inside the .app bundle (read-only in places, and lost on update)
  if (process.platform === 'darwin') {
    const dir = app.getPath('userData');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }
  return process.env.PORTABLE_EXECUTABLE_DIR                    // portable .exe: its own folder
    || path.dirname(process.execPath);
}
const isMac = process.platform === 'darwin';
const SKIN_MENU = [
  ['realistic', 'Realistic'],
  ['skeleton', 'Skeleton'],
  ['hologram', 'Hologram'],
  ['particles', 'Particle hologram'],
  ['wireframe', 'Wireframe hologram'],
  ['ascii', 'ASCII code']
];
// what the Actions menu offers (null draws a divider)
const ACTION_MENU = [
  ['hello', 'Say hello'], null,
  ['breathe', 'Breathe (blow)'], ['spyhop', 'Spyhop (look around)'], ['breach', 'Breach'],
  ['porpoise', 'Porpoise'], ['tailslap', 'Tail slap'], ['roll', 'Barrel roll'], ['bellyup', 'Belly-up swim'], null,
  ['echolocate', 'Echolocate'], ['bubblering', 'Blow a bubble ring'], ['fish', 'Chase a fish'], null,
  ['nap', 'Nap (half-brain sleep)'], ['circle', 'Swim in circles'], ['far', 'Swim far away'],
  ['close', 'Come close'], ['corner', 'Rest in a corner'], ['screen', 'Swim to the other screen']
];
let skin = 'realistic';      // saved in settings.json so it survives a restart
const PERF_MENU = [['eco', 'Eco (lowest use)'], ['balanced', 'Balanced'], ['smooth', 'Smooth']];
let perf = 'balanced';
let trayMenu = null;         // also opened by right-clicking the orca
const settingsFile = () => path.join(dataDir(), 'settings.json');
function loadSettings() {
  try {
    const saved = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    if (SKIN_MENU.some(([id]) => id === saved.skin)) skin = saved.skin;
    if (PERF_MENU.some(([id]) => id === saved.perf)) perf = saved.perf;
  } catch (e) { /* first run */ }
}
function saveSettings() {
  try { fs.writeFileSync(settingsFile(), JSON.stringify({ skin, perf }, null, 2)); }
  catch (e) { log('could not save settings', String(e)); }
}
function chooseSkin(id) {
  skin = id;
  if (win && !win.isDestroyed()) win.webContents.send('skin', id);
  saveSettings();
}
function choosePerf(id) {
  perf = id;
  if (win && !win.isDestroyed()) win.webContents.send('perf', id);
  saveSettings();
}
let dragging = false;        // while true the window must keep receiving the mouse
let clickThrough = true;
let orcaRects = null;        // {x, y, w, h} in window CSS px, reported by the renderer

// Full work area of the current display: she roams the actual desktop, not a box.
// Clicks still pass through everywhere except her body and the bubble controls.

// ---------------------------------------------------------------- more than one monitor
// One window lives on one screen at a time; when she swims off an edge, it moves with her.
let displayId = null;
const currentDisplay = () =>
  screen.getAllDisplays().find((d) => d.id === displayId) || screen.getPrimaryDisplay();

// other screens, each with the direction it lies in from the one she is on
function neighbours() {
  const here = currentDisplay();
  const middle = (d) => ({ x: d.bounds.x + d.bounds.width / 2, y: d.bounds.y + d.bounds.height / 2 });
  const a = middle(here);
  return screen.getAllDisplays().filter((d) => d.id !== here.id).map((display) => {
    const b = middle(display), dx = b.x - a.x, dy = b.y - a.y;
    const side = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    return { side, display };
  });
}

function sendScreens() {
  if (win && !win.isDestroyed()) win.webContents.send('screens', neighbours().map((n) => n.side));
}

// While she crosses, a second see-through window on the other screen draws the part of her
// that has arrived, so she is never cut off. It is closed as soon as the crossing is done.
let mirrorWin = null;
let handover = false;        // our window is moving: wait for coordinates that match
const alive = (w) => w && !w.isDestroyed();

function closeMirror() {
  if (alive(mirrorWin)) mirrorWin.destroy();
  mirrorWin = null;
  handover = false;
}

ipcMain.on('cross-start', (_e, side, skinName) => {
  const next = neighbours().find((n) => n.side === side);
  closeMirror();
  if (!alive(win) || !next) return;
  mirrorWin = new BrowserWindow({
    ...next.display.workArea,
    transparent: true, frame: false, hasShadow: false, resizable: false,
    focusable: false, skipTaskbar: true, show: false,
    ...(isMac ? { type: 'panel' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, backgroundThrottling: false
    }
  });
  mirrorWin.setAlwaysOnTop(true, 'screen-saver');
  mirrorWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: isMac });
  mirrorWin.setIgnoreMouseEvents(true);
  mirrorWin.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'), { query: { mirror: '1', skin: skinName } });
  mirrorWin.showInactive();
});

ipcMain.on('mirror-ready', () => {
  if (!alive(win) || !alive(mirrorWin)) return;
  const here = win.getBounds(), there = mirrorWin.getBounds();
  win.webContents.send('mirror-ready', { dx: there.x - here.x, dy: there.y - here.y, w: there.width, h: there.height });
});

ipcMain.on('mirror', (_e, picture) => {
  if (!alive(win) || !alive(mirrorWin) || (handover && !picture.moved)) return;
  const here = win.getBounds(), there = mirrorWin.getBounds();
  mirrorWin.webContents.send('mirror', { ...picture, dx: there.x - here.x, dy: there.y - here.y });
});

ipcMain.on('mirror-end', closeMirror);

ipcMain.on('cross', (_e, side) => {
  const next = neighbours().find((n) => n.side === side);
  if (!alive(win) || !next) return;
  const before = win.getBounds();
  displayId = next.display.id;
  handover = true;
  win.setBounds(next.display.workArea);
  const after = win.getBounds();
  log('crossed to screen', side, JSON.stringify(next.display.workArea));
  win.webContents.send('arrived', { dx: after.x - before.x, dy: after.y - before.y });
  sendScreens();
});

function createWindow() {
  const { workArea } = currentDisplay();

  win = new BrowserWindow({
    width: workArea.width,
    height: workArea.height,
    x: workArea.x,
    y: workArea.y,
    transparent: !process.env.ORCA_OPAQUE,
    frame: false,
    hasShadow: false,
    resizable: false,
    skipTaskbar: true,
    focusable: true,           // required for Windows to deliver clicks; focus is
                              // released again immediately after a click
    alwaysOnTop: true,
    // macOS: a non-activating panel that reacts to the first click, so petting her does
    // not pull focus away from the app you are working in
    ...(isMac ? { type: 'panel', acceptFirstMouse: true, fullscreenable: false } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  // 'screen-saver' is the highest normal level: above full-screen apps and the taskbar.
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: isMac });
  win.setIgnoreMouseEvents(true, { forward: true });

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.webContents.on('did-finish-load', () => {
    win.webContents.send('skin', skin);
    win.webContents.send('perf', perf);
    sendScreens();
  });

  win.webContents.on('did-fail-load', (_e, code, desc, url) => log('LOAD FAILED', code, desc, url));
  win.webContents.on('render-process-gone', (_e, d) => log('RENDER GONE', JSON.stringify(d)));
  win.webContents.on('console-message', (_e, level, message) => log('RENDERER', level, message));

  win.showInactive();          // appear without stealing focus

  // Self-check screenshot: only while developing. In a packaged build it wrote into the
  // read-only asar and did nothing but waste a capture on every launch.
  if (!app.isPackaged && process.env.ORCA_DEBUG) {
    setTimeout(() => {
      win.webContents.capturePage().then((img) => {
        fs.writeFileSync(path.join(ROOT, 'shot-window.png'), img.toPNG());
        log('captured own window', JSON.stringify(img.getSize()));
      }).catch((e) => log('capture failed', String(e)));
    }, 2500);
  }
  // Screenshot mode: ORCA_SHOT=1 renders one promo frame with a backdrop and the card open.
  if (process.env.ORCA_SHOT) {
    win.webContents.on('did-finish-load', () => {
      setTimeout(() => {
        win.webContents.executeJavaScript(
          "window.__orca.setBackdrop(true); window.__orca.teleport(760, 640); window.__orca.freeze(true); window.__orca.setHeading(Math.PI); window.__orca.showCard(true);").catch(() => {});
      }, 2200);
      setTimeout(() => {
        win.webContents.capturePage().then((img) => {
          fs.writeFileSync(path.join(ROOT, 'docs', 'screenshot.png'), img.toPNG());
          log('screenshot saved');
          app.quit();
        }).catch((e) => log('shot failed', String(e)));
      }, 3600);
    });
  }

  // Test harness: ORCA_TEST=1 drives the click interaction and captures each phase, so the
  // behaviour can be verified with real frames instead of "it should work".
  if (process.env.ORCA_TEST) {
    const shots = [
      [500, "motionA", "__orca.freeze(true); __orca.setHeading(Math.PI)"],
      [640, "motionB", null],
      [700, "measure", "console.log('YAW_MEASURE ' + JSON.stringify(__orca.measureYaw()))"],
      [980, "shadowbg", "__orca.setBackdrop(true)"],
      [1100, "shadowshot", null],
      [1400, "shadowoff", "__orca.setBackdrop(false)"],
      [1200, "h0", "__orca.freeze(true); __orca.setHeading(0)"],
      [1200, "h90", "__orca.setHeading(Math.PI/2)"],
      [1700, "h180", "__orca.setHeading(Math.PI)"],
      [2200, "h270", "__orca.setHeading(Math.PI*1.5)"],
      [2700, "unfreeze", "__orca.freeze(false)"],
      [2900, "idle", null],
      [3400, "rest", "__orca.goRest()"],
      [2600, "face", "__orca.hold()"],
      [4200, "curious", null],
      [5200, "jawtest", "__orca.setJaw(1.0)"],
      [7000, "trick1", "console.log('hooks', typeof window.__orca, typeof window.__orca.nextTrick); window.__orca.nextTrick()"],
      [9600, "trick2", "__orca.nextTrick()"],
      [12200, "trick3", "__orca.nextTrick()"],
      [9200, "swim", null],
    ];
    let start = 0;
    win.webContents.on('did-finish-load', () => {
      start = Date.now();
      for (const [ms, name, code] of shots) {
        setTimeout(() => {
          if (code) win.webContents.executeJavaScript(code).catch((e) => log('test step failed', name, String(e)));
          setTimeout(() => {
            win.webContents.capturePage().then((img) => {
              fs.writeFileSync(path.join(ROOT, `test-${name}.png`), img.toPNG());
              log('test capture', name);
            }).catch((e) => log('test capture failed', name, String(e)));
          }, 600);
        }, ms);
      }
      setTimeout(() => { app.quit(); }, 17000);
    });
  }

  log('bounds', JSON.stringify(win.getBounds()), 'visible', win.isVisible(),
      'alwaysOnTop', win.isAlwaysOnTop(), 'display', JSON.stringify(screen.getPrimaryDisplay().workArea));

  win.on('closed', () => { win = null; });
}

// The renderer tells us when the cursor is over the orca's body vs empty space.
let rectLogged = false;
ipcMain.on('orca-rect', (_evt, rects) => {
  orcaRects = rects;
  if (!rectLogged && rects) {
    rectLogged = true;
    log('orca screen rect', JSON.stringify(rects));
  }
});

ipcMain.on('hit-test', (_evt, overOrca) => {
  if (!win || win.isDestroyed() || dragging) return;
  const wantClickThrough = !overOrca;
  if (wantClickThrough === clickThrough) return;
  clickThrough = wantClickThrough;
  win.setIgnoreMouseEvents(clickThrough, { forward: true });
});

// A full-screen click-through window does not reliably deliver mousemove, so hit testing is
// driven from the OS cursor position compared against the orca's reported screen rectangle.
function startHitTesting() {
  setInterval(() => {
    if (!win || win.isDestroyed() || !orcaRects || dragging || !win.isVisible()) return;
    let inside = false;
    try {
      const pt = screen.getCursorScreenPoint();
      const b = win.getBounds();
      const lx = pt.x - b.x;
      const ly = pt.y - b.y;
      const within = (r, pad) => !!r &&
        lx >= r.x - pad && lx <= r.x + r.w + pad &&
        ly >= r.y - pad && ly <= r.y + r.h + pad;
      // Tight to her body and to the card — anything else stays click-through, so the
      // desktop behind the overlay keeps working normally.
      inside = within(orcaRects.body, 8) || within(orcaRects.card, 4);
    } catch (_) {
      inside = false;
    }
    if (inside === clickThrough) {          // clickThrough true means "ignore"
      clickThrough = !inside;
      win.setIgnoreMouseEvents(clickThrough, { forward: true });
      log('click zone', clickThrough ? 'click-through' : 'interactive');
    }
  }, 45);
}

// A fast drag can outrun her reported rectangle; without this the window would turn
// click-through mid-drag and never see the mouse button come up.
ipcMain.on('dragging', (_evt, on) => { dragging = !!on; });

ipcMain.on('show-menu', () => { if (trayMenu && win && !win.isDestroyed()) trayMenu.popup({ window: win }); });

ipcMain.on('release-focus', () => { if (win && !win.isDestroyed()) win.blur(); });

ipcMain.handle('spotify-connect', async () => {
  if (!spotify) return { ok: false, reason: 'not-ready' };
  if (!spotify.hasClientId()) return { ok: false, reason: 'no-client-id' };
  return spotify.connect((url) => shell.openExternal(url));
});

ipcMain.handle('spotify-status', () => ({
  connected: spotify ? spotify.isConnected() : false,
  hasClientId: spotify ? spotify.hasClientId() : false,
  configPath: spotify ? spotify.cfgFile : null
}));

ipcMain.handle('spotify-control', async (_e, act) => (spotify ? spotify.control(act) : { ok: false }));

ipcMain.on('quit', () => app.quit());

ipcMain.on('move-by', (_evt, dx, dy) => {
  if (!win || win.isDestroyed()) return;
  const [x, y] = win.getPosition();
  win.setPosition(Math.round(x + dx), Math.round(y + dy));
});

app.whenReady().then(() => {
  if (isMac && app.dock) app.dock.hide();   // she lives in the menu bar, not the Dock
  loadSettings();
  createWindow();
  startHitTesting();

  spotify = new Spotify(dataDir(), log);
  spotify.onUpdate = (data) => {
    if (win && !win.isDestroyed()) win.webContents.send('spotify-update', data);
  };
  spotify.startPolling();

  // Tray icon so the pet can always be quit or paused, even while click-through is on.
  // macOS "template" icons are recoloured by the system, so they show on light and dark bars
  const icon = nativeImage.createFromPath(path.join(ROOT, 'assets', isMac ? 'trayTemplate.png' : 'tray.png'));
  if (!icon.isEmpty()) {
    tray = new Tray(icon);
    tray.setToolTip('Orca');
    log('menu bar icon created');
    buildTrayMenu();
    function buildTrayMenu() {
      trayMenu = Menu.buildFromTemplate([
      {
        label: 'Actions',
        submenu: ACTION_MENU.map((a) => (a ? {
          label: a[1],
          click: () => { if (win && !win.isDestroyed()) win.webContents.send('action', a[0]); }
        } : { type: 'separator' }))
      },
      {
        label: 'Skin',
        submenu: SKIN_MENU.map(([id, label]) => ({
          label, type: 'radio', checked: id === skin, click: () => chooseSkin(id)
        }))
      },
      {
        label: 'Hide orca (focus mode)',
        type: 'checkbox',
        checked: !!win && !win.isVisible(),
        click: (item) => {
          if (!win || win.isDestroyed()) return;
          win.webContents.send('paused', item.checked);   // stop rendering while hidden
          if (item.checked) win.hide(); else win.showInactive();
        }
      },
      {
        label: 'Performance',
        submenu: PERF_MENU.map(([id, label]) => ({
          label, type: 'radio', checked: id === perf, click: () => choosePerf(id)
        }))
      },
      { label: 'Open settings folder', click: () => shell.openPath(dataDir()) },
      { type: 'separator' },
      {
        label: spotify && spotify.isConnected() ? 'Reconnect Spotify…' : 'Connect Spotify…',
        click: async () => {
          if (!spotify) return;
          if (!spotify.hasClientId()) {
            dialog.showMessageBox({
              type: 'info',
              title: 'Spotify Client ID missing',
              message: 'No Spotify Client ID found.',
              detail: `Create ${spotify.cfgFile} containing:\n\n{ "clientId": "your-id" }\n\n` +
                      'You can copy spotify.json.example and fill it in. Full walkthrough is in the README.'
            });
            return;
          }
          const r = await spotify.connect((url) => shell.openExternal(url));
          log('spotify: connect result', JSON.stringify(r));
          if (!r || !r.ok) {
            dialog.showMessageBox({
              type: 'error',
              title: 'Spotify connection failed',
              message: 'Could not connect to Spotify.',
              detail: `Reason: ${(r && (r.reason || r.error)) || 'unknown'}\n\n` +
                      'Most common cause: the Redirect URI in your Spotify app must be exactly\n' +
                      'http://127.0.0.1:8888/callback\n\n' +
                      `A log with the details is at ${path.join(dataDir(), 'orca.log')}.`
            });
          } else {
            if (rebuildTrayMenu) rebuildTrayMenu();
            dialog.showMessageBox({ type: 'info', title: 'Spotify connected', message: 'She can see your music now 🐋' });
          }
        }
      },
      { label: 'Disconnect Spotify', click: () => { if (spotify) spotify.disconnect(); if (rebuildTrayMenu) rebuildTrayMenu(); } },
      { type: 'separator' },
      {
        label: 'Orca Desktop Pet by Rachel (unihemisphericorca)',
        enabled: false
      },
      { type: 'separator' },
      { label: 'Quit Orca', click: () => app.quit() }
      ]);
      tray.setContextMenu(trayMenu);
    }
    rebuildTrayMenu = buildTrayMenu;
  }

  const refit = () => {
    if (!win || win.isDestroyed()) return;
    const { workArea } = currentDisplay();       // falls back if her screen was unplugged
    win.setBounds(workArea);
    sendScreens();
    log('refit to display', JSON.stringify(workArea));
  };
  screen.on('display-metrics-changed', refit);
  screen.on('display-added', refit);
  screen.on('display-removed', refit);

  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => app.quit());
