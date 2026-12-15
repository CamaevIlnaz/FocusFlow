import { Notification, type BrowserWindow } from 'electron';
import type { AppData, AppEvent } from '../../shared/types';

export function deliverNotification(event: AppEvent, data: AppData, window: BrowserWindow | null) {
  if (data.settings.notifications.enabled && Notification.isSupported()) {
    const notification = new Notification({ title: event.title, body: event.body, silent: true });
    notification.on('click', () => {
      window?.show();
      window?.focus();
    });
    notification.show();
  }
  if (window && !window.isDestroyed()) window.webContents.send('focusflow:event', event);
}
