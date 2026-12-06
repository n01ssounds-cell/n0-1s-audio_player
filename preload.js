const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('n01s', {
  initial: () => ipcRenderer.invoke('initial'),
  readFile: p => ipcRenderer.invoke('read', p),
  onOpen: cb => ipcRenderer.on('open', (e, l) => cb(l))
});
