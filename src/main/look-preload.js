// Preload for the "here is what she will see" window: it shows what was found and can only answer yes or no.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('look', {
  onShow: (cb) => ipcRenderer.on('look-show', (_e, d) => cb(d)),
  send: (text, question) => ipcRenderer.send('look-send', { text: String(text).slice(0, 4000), question: String(question).slice(0, 200) }),
  cancel: () => ipcRenderer.send('look-cancel')
});
