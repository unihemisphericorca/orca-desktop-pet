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
  onArrived: (cb) => ipcRenderer.on('arrived', (_e, side, along) => cb(side, along)),
  cross: (side, along) => ipcRenderer.send('cross', side, along),
  onPerf: (cb) => ipcRenderer.on('perf', (_e, name) => cb(name)),
  onPaused: (cb) => ipcRenderer.on('paused', (_e, on) => cb(on)),
  quit: () => ipcRenderer.send('quit'),
  spotify: {
    connect: () => ipcRenderer.invoke('spotify-connect'),
    status: () => ipcRenderer.invoke('spotify-status'),
    control: (act) => ipcRenderer.invoke('spotify-control', act),
    onUpdate: (cb) => ipcRenderer.on('spotify-update', (_e, data) => cb(data))
  },
  moveBy: (dx, dy) => ipcRenderer.send('move-by', dx, dy)
});
