// Preload for the "what she remembers" window: look, forget one, forget all.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('memory', {
  list: () => ipcRenderer.invoke('memory-list'),
  forget: (id) => ipcRenderer.invoke('memory-forget', String(id)),
  clear: () => ipcRenderer.invoke('memory-clear')
});
