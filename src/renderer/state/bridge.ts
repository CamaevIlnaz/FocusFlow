import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { AppData, AppEvent, Bridge } from '../../shared/types';
import { createDefaultData } from '../../shared/defaults';
import { restoreData, parseAction } from '../../shared/validation';
import { reduce, tick } from '../../shared/engine';

/** A Tauri event as a plain subscription the UI can drop at once. */
function on<T>(name: string, listener: (payload: T) => void): () => void {
  const off: Promise<UnlistenFn> = listen<T>(name, (event) => listener(event.payload));
  return () => void off.then((unlisten) => unlisten());
}

// The desktop app: the state lives in Rust (src-tauri), which validates and saves every action.
function tauriBridge(): Bridge {
  return {
    load: () => invoke<AppData>('load'),
    dispatch: (action) => invoke<AppData>('dispatch', { action }),
    subscribe: (listener) => on<AppData>('focusflow:state', listener),
    onEvent: (listener) => on<AppEvent>('focusflow:event', listener),
    onNavigate: (listener) => on<'home' | 'settings'>('focusflow:navigate', listener),
    window: (action) => invoke('window_action', { action }),
    pickBackground: () => invoke<string | null>('pick_background'),
  };
}

// The web preview runs the same engine in TypeScript and keeps its data in localStorage.
function webBridge(): Bridge {
  let data: AppData;
  try {
    data = restoreData(JSON.parse(localStorage.getItem('focusflow:v1') || 'null'));
  } catch {
    data = createDefaultData();
  }
  const listeners = new Set<(data: AppData) => void>();
  const events = new Set<(event: AppEvent) => void>();
  let interval: ReturnType<typeof setInterval> | undefined;
  function persist() {
    localStorage.setItem('focusflow:v1', JSON.stringify(data));
    listeners.forEach((listener) => listener(data));
  }
  function advance() {
    const result = tick(data, Date.now());
    if (result.data !== data) {
      data = result.data;
      persist();
    }
    result.events.forEach((event) => events.forEach((listener) => listener(event)));
  }
  return {
    load: async () => {
      advance();
      return data;
    },
    dispatch: async (raw) => {
      advance();
      const action = parseAction(raw);
      if (!action) throw new Error('Проверьте введённые данные');
      data = reduce(data, action, Date.now());
      persist();
      return data;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      interval ??= setInterval(advance, 500);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          clearInterval(interval);
          interval = undefined;
        }
      };
    },
    onEvent: (listener) => {
      events.add(listener);
      return () => {
        events.delete(listener);
      };
    },
    onNavigate: () => () => {},
    window: async () => {},
    pickBackground: () =>
      new Promise((resolve, reject) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/png,image/jpeg,image/webp';
        input.oncancel = () => resolve(null);
        input.onchange = () => {
          const file = input.files?.[0];
          if (!file) return resolve(null);
          if (file.size > 12 * 1024 * 1024)
            return reject(new Error('Изображение должно быть меньше 12 МБ'));
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Не удалось прочитать изображение'));
          reader.readAsDataURL(file);
        };
        input.click();
      }),
  };
}

/** True inside the desktop app: window buttons, tray and system notifications exist there. */
export const desktop = isTauri();
export const bridge: Bridge = desktop ? tauriBridge() : webBridge();
