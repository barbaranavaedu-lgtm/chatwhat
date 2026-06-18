const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // En este punto no requerimos APIs complejas ya que la app funciona sobre HTTP
});
