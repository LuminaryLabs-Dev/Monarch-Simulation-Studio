const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("monarchHost", {
  saveExport: payload => ipcRenderer.invoke("monarch:save-export", payload)
});
