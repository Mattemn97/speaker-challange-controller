// Ponte sicuro tra l'interfaccia e il processo principale: espone solo le funzioni necessarie.
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  // la versione arriva dal processo principale tramite gli argomenti della finestra
  version: (process.argv.find((a) => a.startsWith('--app-version=')) ?? '').split('=')[1] || '?',
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('pick-folder'),
  listAudio: (folder: string): Promise<{ name: string; path: string }[]> => ipcRenderer.invoke('list-audio', folder),
  mediaUrl: (path: string): string => `media://file/?p=${encodeURIComponent(path)}`,
  openDisplay: (): Promise<void> => ipcRenderer.invoke('open-display'),
});
