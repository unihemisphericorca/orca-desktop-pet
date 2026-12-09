// Preload for the little "say something" window: it can send one line and close, nothing else.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('chat', {
  submit: (text) => ipcRenderer.send('chat-submit', String(text).slice(0, 600)),
  close: () => ipcRenderer.send('chat-close'),
  onShow: (cb) => ipcRenderer.on('chat-show', () => cb())
});
