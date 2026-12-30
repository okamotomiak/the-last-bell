const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bell', { on: f => ipcRenderer.on('state', (_, s) => f(s)), say: (what, value) => ipcRenderer.send('say', what, value) });
