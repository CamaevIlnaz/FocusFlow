import { create } from 'zustand';
import { toast } from '@/components/liquid-glass/glass-toast';
import { createDefaultData } from '../../shared/defaults';
import type { Action, AppData } from '../../shared/types';
import { bridge } from './bridge';

export type Page = 'home' | 'settings';

interface Store {
  data: AppData;
  ready: boolean;
  page: Page;
  now: number;
  setData: (data: AppData) => void;
  navigate: (page: Page) => void;
  dispatch: (action: Action) => Promise<boolean>;
  notify: (message: string, description?: string) => void;
}

export const useApp = create<Store>((set) => ({
  data: createDefaultData(),
  ready: false,
  page: 'home',
  now: Date.now(),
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
  // Messages arrive as glass toasts: GlassToaster is mounted once, in App.
  notify: (message, description) => {
    toast(message, { description, duration: 3500 });
  },
}));
