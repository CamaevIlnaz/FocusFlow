import { create } from 'zustand';
import { createDefaultData } from '../../shared/defaults';
import type { Action, AppData } from '../../shared/types';
import { bridge } from './bridge';

interface Store {
  data: AppData;
  ready: boolean;
  page: 'home' | 'settings';
  now: number;
  toast: string | null;
  setData: (data: AppData) => void;
  navigate: (page: 'home' | 'settings') => void;
  dispatch: (action: Action) => Promise<boolean>;
  notify: (message: string) => void;
}
let toastTimeout: ReturnType<typeof setTimeout>;
export const useApp = create<Store>((set) => ({
  data: createDefaultData(),
  ready: false,
  page: 'home',
  now: Date.now(),
  toast: null,
  setData: (data) => set({ data, ready: true, now: Date.now() }),
  navigate: (page) => set({ page }),
  dispatch: async (action) => {
    try {
      set({ data: await bridge.dispatch(action), now: Date.now() });
      return true;
    } catch (error) {
      useApp
        .getState()
        .notify(error instanceof Error ? error.message : 'Не удалось сохранить изменения');
      return false;
    }
  },
  notify: (message) => {
    clearTimeout(toastTimeout);
    set({ toast: message });
    toastTimeout = setTimeout(() => set({ toast: null }), 3500);
  },
}));
