import { contextBridge, ipcRenderer } from 'electron';

export interface RecallDesktopAPI {
  getBackendUrl: () => Promise<string>;
  openFileDialog: () => Promise<string[]>;
  openFolderDialog: () => Promise<string[]>;
}

const api: RecallDesktopAPI = {
  getBackendUrl: () => ipcRenderer.invoke('recall:get-backend-url'),
  openFileDialog: () => ipcRenderer.invoke('recall:open-file-dialog'),
  openFolderDialog: () => ipcRenderer.invoke('recall:open-folder-dialog'),
};

contextBridge.exposeInMainWorld('recallAPI', api);
