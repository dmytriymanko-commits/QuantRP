const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("binder", {
  call: (name, ...args) => ipcRenderer.invoke("call", name, ...args),
  onState: (fn) => ipcRenderer.on("state", (_, state) => fn(state)),
  onNote: (fn) => ipcRenderer.on("note", (_, note) => fn(note)),
});
