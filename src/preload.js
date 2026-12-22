const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('study', {
  onState: (fn) => { ipcRenderer.on('state', (_e, s) => fn(s)); ipcRenderer.send('msg', 'ready'); },
  send: (...a) => ipcRenderer.send('msg', ...a),
});
