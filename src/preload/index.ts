import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, type AnswerEvent, type HarnessBridge } from '../shared/ai';

// The renderer's only door to the system. Every call goes through a named
// channel that the main process validates; no Node or Electron objects leak.
const bridge: HarnessBridge = {
  platform: process.platform,
  ai: {
    listProviders: () => ipcRenderer.invoke(IPC.listProviders),
    refreshCatalog: () => ipcRenderer.invoke(IPC.refreshCatalog),
    getSettings: () => ipcRenderer.invoke(IPC.getSettings),
    select: (ref) => ipcRenderer.invoke(IPC.select, ref),
    saveKey: (providerId, apiKey) => ipcRenderer.invoke(IPC.saveKey, providerId, apiKey),
    clearKey: (providerId) => ipcRenderer.invoke(IPC.clearKey, providerId),
    addCustomProvider: (input) => ipcRenderer.invoke(IPC.addCustom, input),
    removeCustomProvider: (providerId) => ipcRenderer.invoke(IPC.removeCustom, providerId),
    listModels: (providerId) => ipcRenderer.invoke(IPC.listModels, providerId),
    test: (ref) => ipcRenderer.invoke(IPC.test, ref),
    stream: (requestId, ref, prompt) => ipcRenderer.send(IPC.stream, requestId, ref, prompt),
    cancel: (requestId) => ipcRenderer.send(IPC.cancel, requestId),
    onEvent: (listener) => {
      const handler = (_e: IpcRendererEvent, requestId: string, event: AnswerEvent) => listener(requestId, event);
      ipcRenderer.on(IPC.event, handler);
      return () => ipcRenderer.off(IPC.event, handler);
    },
  },
  openExternal: (url) => ipcRenderer.send(IPC.openExternal, url),
};

contextBridge.exposeInMainWorld('harness', bridge);
