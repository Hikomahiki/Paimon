const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('paimonAPI', {
  platform: process.platform,
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  hideWindow: () => ipcRenderer.invoke('window:hide'),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  snapToClipboard: () => ipcRenderer.invoke('screen:snap'),
  onTriggerSnap: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('shortcut:snap', handler);
    return () => ipcRenderer.removeListener('shortcut:snap', handler);
  }
});
