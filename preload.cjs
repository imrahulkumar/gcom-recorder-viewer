const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cameraApp', {
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  scanFolder: folder => ipcRenderer.invoke('scan-folder', folder),
  openVideo: file => ipcRenderer.invoke('open-video', file),
  openExternal: url => ipcRenderer.invoke('open-external', url)
});
