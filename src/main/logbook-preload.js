// Preload for her logbook window: it can only look.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('logbook', {
  view: () => ipcRenderer.invoke('logbook-view'),
  changed: (cb) => ipcRenderer.on('logbook-changed', () => cb())
});
