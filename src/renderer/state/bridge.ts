import type { AppData, AppEvent, Bridge } from '../../shared/types';
import { createDefaultData } from '../../shared/defaults';
import { restoreData, parseAction } from '../../shared/validation';
import { reduce, tick } from '../../shared/engine';

// The web preview uses the same engine; installed builds always use Electron Store.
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

export const bridge: Bridge = window.focusflow ?? webBridge();
