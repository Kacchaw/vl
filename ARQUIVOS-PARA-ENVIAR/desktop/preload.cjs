const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("FluxoDesktop", Object.freeze({
  platform: "windows",
  saveFile(payload) {
    return ipcRenderer.invoke("fluxo:save-file", payload);
  },
  openExternal(url) {
    return ipcRenderer.invoke("fluxo:open-external", url);
  },
}));
