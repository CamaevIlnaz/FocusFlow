import { contextBridge, ipcRenderer } from 'electron';
import type { AppData, AppEvent, Bridge } from '../shared/types';

const bridge: Bridge = {
  load: () => ipcRenderer.invoke('focusflow:load'),
  dispatch: (action) => ipcRenderer.invoke('focusflow:dispatch', action),
  subscribe: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, data: AppData) => listener(data);
    ipcRenderer.on('focusflow:state', handler);
    return () => {
      ipcRenderer.removeListener('focusflow:state', handler);
    };
  },
  onEvent: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, event: AppEvent) => listener(event);
    ipcRenderer.on('focusflow:event', handler);
    return () => {
      ipcRenderer.removeListener('focusflow:event', handler);
    };
  },
  onNavigate: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, page: 'home' | 'settings') =>
      listener(page);
    ipcRenderer.on('focusflow:navigate', handler);
    return () => {
      ipcRenderer.removeListener('focusflow:navigate', handler);
    };
  },
  window: (action) => ipcRenderer.invoke('focusflow:window', action),
  pickBackground: () => ipcRenderer.invoke('focusflow:background'),
  music: {
    load: () => ipcRenderer.invoke('focusflow:music:load'),
    importTracks: () => ipcRenderer.invoke('focusflow:music:import'),
    removeTrack: (id) => ipcRenderer.invoke('focusflow:music:remove', id),
    setVolume: (volume) => ipcRenderer.invoke('focusflow:music:volume', volume),
  },
};
contextBridge.exposeInMainWorld('focusflow', bridge);
