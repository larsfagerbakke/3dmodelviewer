const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openDialog: () => ipcRenderer.send('dialog:open'),
  openPath: (p) => ipcRenderer.send('file:open-path', p),
  pathForFile: (f) => webUtils.getPathForFile(f),
  onModel: (cb) => ipcRenderer.on('model:loaded', (_e, m) => cb(m)),
  onReset: (cb) => ipcRenderer.on('view:reset', () => cb()),
});
