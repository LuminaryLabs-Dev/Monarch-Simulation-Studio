const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("monarchHost", {
  openProject: () => ipcRenderer.invoke("monarch:open-project"),
  openData: () => ipcRenderer.invoke("monarch:open-data"),
  saveExport: payload => ipcRenderer.invoke("monarch:save-export", payload)
});
