// Preload — the only bridge between the pet's UI and the OS window.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pet', {
  onSkin: (cb) => ipcRenderer.on('skin', (_e, name) => cb(name)),
  reportRect: (r) => ipcRenderer.send('orca-rect', r),
  hitTest: (overOrca) => ipcRenderer.send('hit-test', overOrca),
  releaseFocus: () => ipcRenderer.send('release-focus'),
  dragging: (on) => ipcRenderer.send('dragging', on),
  showMenu: () => ipcRenderer.send('show-menu'),
  onAction: (cb) => ipcRenderer.on('action', (_e, name) => cb(name)),
  onScreens: (cb) => ipcRenderer.on('screens', (_e, sides) => cb(sides)),
  onArrived: (cb) => ipcRenderer.on('arrived', (_e, shift) => cb(shift)),
  crossStart: (side, skin) => ipcRenderer.send('cross-start', side, skin),
  cross: (side) => ipcRenderer.send('cross', side),
  onMirrorReady: (cb) => ipcRenderer.on('mirror-ready', (_e, other) => cb(other)),
  mirrorReady: () => ipcRenderer.send('mirror-ready'),
  mirror: (picture) => ipcRenderer.send('mirror', picture),
  onMirror: (cb) => ipcRenderer.on('mirror', (_e, picture) => cb(picture)),
  mirrorEnd: () => ipcRenderer.send('mirror-end'),
  onFocus: (cb) => ipcRenderer.on('focus', (_e, what) => cb(what)),
  onNudge: (cb) => ipcRenderer.on('nudge', () => cb()),
  nudgeDone: () => ipcRenderer.send('nudge-done'),
  follow: (on) => ipcRenderer.send('follow', on),
  onPointer: (cb) => ipcRenderer.on('pointer', (_e, at) => cb(at)),
  onMoods: (cb) => ipcRenderer.on('moods', (_e, on) => cb(on)),
  onPerf: (cb) => ipcRenderer.on('perf', (_e, name) => cb(name)),
  onChatThinking: (cb) => ipcRenderer.on('chat-thinking', () => cb()),
  onChatReply: (cb) => ipcRenderer.on('chat-reply', (_e, reply) => cb(reply)),
  voice: {
    audio: (samples) => ipcRenderer.send('voice-audio', samples),
    hush: () => ipcRenderer.send('voice-hush'),
    onHush: (cb) => ipcRenderer.on('voice-hush', () => cb()),
    idle: () => ipcRenderer.send('voice-idle'),
    started: (epoch, n) => ipcRenderer.send('voice-started', epoch, n),
    onChunk: (cb) => ipcRenderer.on('voice-chunk', (_e, c) => cb(c)),
    onStop: (cb) => ipcRenderer.on('voice-stop', () => cb()),
    onListening: (cb) => ipcRenderer.on('voice-listening', (_e, on) => cb(on)),
    onWake: (cb) => ipcRenderer.on('voice-wake', (_e, on) => cb(on)),
    onHeard: (cb) => ipcRenderer.on('voice-heard', (_e, h) => cb(h)),
    onProblem: (cb) => ipcRenderer.on('voice-problem', (_e, why) => cb(why))
  },
  onPaused: (cb) => ipcRenderer.on('paused', (_e, on) => cb(on)),
  spotify: {
    connect: () => ipcRenderer.invoke('spotify-connect'),
    status: () => ipcRenderer.invoke('spotify-status'),
    control: (act) => ipcRenderer.invoke('spotify-control', act),
    onUpdate: (cb) => ipcRenderer.on('spotify-update', (_e, data) => cb(data))
  }
});
