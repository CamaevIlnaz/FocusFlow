import Store from 'electron-store';
import { copyFileSync, existsSync } from 'node:fs';
import type { AppData } from '../../shared/types';
import { createDefaultData } from '../../shared/defaults';
import { restoreData } from '../../shared/validation';

interface DiskData {
  state: AppData;
  window: { x?: number; y?: number; width: number; height: number; maximized: boolean };
}

export function openStorage(cwd?: string) {
  const store = new Store<DiskData>({
    name: 'focusflow',
    ...(cwd ? { cwd } : {}),
    defaults: {
      state: createDefaultData(),
      window: { width: 1360, height: 900, maximized: false },
    },
    clearInvalidConfig: false,
  });
  return {
    load: () => restoreData(store.get('state')),
    save: (state: AppData) => store.set('state', state),
    loadWindow: () => store.get('window'),
    saveWindow: (bounds: DiskData['window']) => store.set('window', bounds),
  };
}

export function recoverStorage(cwd: string) {
  // Preserve malformed JSON before electron-store resets it.
  const path = `${cwd}/focusflow.json`;
  if (existsSync(path)) copyFileSync(path, `${path}.backup-${Date.now()}`);
  const store = new Store<DiskData>({ name: 'focusflow', cwd, clearInvalidConfig: true });
  store.clear();
  return openStorage(cwd);
}
