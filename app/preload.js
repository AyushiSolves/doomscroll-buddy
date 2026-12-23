const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("buddy", {
  onRun: (cb) => ipcRenderer.on("buddy:run", (_e, job) => cb(job)),
  reached: () => ipcRenderer.send("buddy:reached"),
  finished: () => ipcRenderer.send("buddy:finished"),
});
