import { Menu, nativeImage, Tray } from 'electron';
import type { Action, AppData } from '../../shared/types';
import { formatTime } from '../../shared/time';
import { remainingTime } from '../pomodoro/logic';

export function createTray(
  iconPath: string,
  show: (settings?: boolean) => void,
  dispatch: (action: Action) => void,
  quit: () => void,
) {
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 20, height: 20 });
  const tray = new Tray(icon);
  tray.on('double-click', () => show());
  tray.on('click', () => show());
  let lastLabel = '';
  return {
    update(data: AppData) {
      const time = formatTime(remainingTime(data.timer, Date.now()));
      const label = `${data.timer.mode}:${data.timer.running}:${time}`;
      if (lastLabel === label) return;
      lastLabel = label;
      tray.setToolTip(`FocusFlow · ${data.timer.mode === 'focus' ? 'Фокус' : 'Отдых'} · ${time}`);
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: 'Открыть FocusFlow', click: () => show() },
          { type: 'separator' },
          {
            label: data.timer.running ? 'Приостановить Pomodoro' : 'Запустить Pomodoro',
            click: () => dispatch({ type: 'timer/toggle' }),
          },
          { label: `Осталось ${time}`, enabled: false },
          { label: 'Вода выпита', click: () => dispatch({ type: 'hydration/drink' }) },
          { type: 'separator' },
          { label: 'Настройки', click: () => show(true) },
          { label: 'Выход', click: quit },
        ]),
      );
    },
    destroy: () => tray.destroy(),
  };
}
