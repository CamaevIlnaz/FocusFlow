import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  powerMonitor,
  protocol,
  screen,
  type IpcMainInvokeEvent,
} from 'electron';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, stat } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { openStorage, recoverStorage } from '../modules/storage';
import { createTray } from '../modules/tray';
import { deliverNotification } from '../modules/notifications';
import { reduce, tick } from '../shared/engine';
import { parseAction } from '../shared/validation';
import type { Action } from '../shared/types';
import { MUSIC_SCHEME, MUSIC_TYPES } from '../shared/music';
import { openMusicLibrary } from '../modules/music/library';

protocol.registerSchemesAsPrivileged([
  { scheme: MUSIC_SCHEME, privileges: { standard: true, secure: true, stream: true } },
]);

const directory = dirname(fileURLToPath(import.meta.url));
let window: BrowserWindow | null = null;
let quitting = false;
let cleanup: (() => void) | undefined;

if (process.env.FOCUSFLOW_DATA_DIR) {
  mkdirSync(process.env.FOCUSFLOW_DATA_DIR, { recursive: true });
  app.setPath('userData', process.env.FOCUSFLOW_DATA_DIR);
}

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) app.quit();
else {
  app.setAppUserModelId('com.focusflow.desktop');
  app.on('second-instance', () => {
    window?.show();
    window?.restore();
    window?.focus();
  });
  app.on('before-quit', () => {
    quitting = true;
    cleanup?.();
  });
  app.on('window-all-closed', () => {
    if (quitting) app.quit();
  });

  app
    .whenReady()
    .then(async () => {
      const dataDirectory = process.env.FOCUSFLOW_DATA_DIR || app.getPath('userData');
      const storage = (() => {
        try {
          return openStorage(dataDirectory);
        } catch (error) {
          console.error('Ошибка чтения хранилища. Создаётся резервная копия.', error);
          return recoverStorage(dataDirectory);
        }
      })();
      let data = storage.load();
      const bounds = storage.loadWindow();
      const safeBounds = {
        width:
          typeof bounds?.width === 'number' ? Math.min(2560, Math.max(920, bounds.width)) : 1360,
        height:
          typeof bounds?.height === 'number' ? Math.min(1600, Math.max(680, bounds.height)) : 900,
      };
      const displays = screen.getAllDisplays();
      const positioned =
        typeof bounds?.x === 'number' &&
        typeof bounds?.y === 'number' &&
        displays.some(
          ({ workArea: a }) =>
            bounds.x! + 100 > a.x &&
            bounds.x! < a.x + a.width - 100 &&
            bounds.y! >= a.y &&
            bounds.y! < a.y + a.height - 100,
        );
      const workArea = positioned
        ? screen.getDisplayMatching({ ...safeBounds, x: bounds.x!, y: bounds.y! }).workArea
        : screen.getPrimaryDisplay().workArea;
      safeBounds.width = Math.min(safeBounds.width, Math.max(920, workArea.width));
      safeBounds.height = Math.min(safeBounds.height, Math.max(680, workArea.height));
      window = new BrowserWindow({
        ...safeBounds,
        ...(positioned ? { x: bounds.x, y: bounds.y } : {}),
        minWidth: 920,
        minHeight: 680,
        title: 'FocusFlow — время для важного',
        frame: false,
        backgroundColor: '#171817',
        show: false,
        icon: join(directory, '../renderer/assets/icon.png'),
        autoHideMenuBar: true,
        webPreferences: {
          preload: join(directory, '../preload/index.cjs'),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          backgroundThrottling: false,
          autoplayPolicy: 'no-user-gesture-required',
        },
      });
      const activeWindow = window;
      const music = openMusicLibrary(dataDirectory);
      const windowProtocol = activeWindow.webContents.session.protocol;
      windowProtocol.handle(MUSIC_SCHEME, music.serve);
      // On Windows, the floating level can lose topmost when placed below the taskbar.
      const topLevel = process.platform === 'win32' ? 'pop-up-menu' : 'floating';
      activeWindow.setAlwaysOnTop(data.settings.app.alwaysOnTop, topLevel);
      activeWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      activeWindow.webContents.on('will-navigate', (event) => event.preventDefault());
      activeWindow.webContents.session.setPermissionRequestHandler(
        (_contents, _permission, callback) => callback(false),
      );

      function trusted(event: IpcMainInvokeEvent) {
        if (
          event.sender !== activeWindow.webContents ||
          event.senderFrame !== activeWindow.webContents.mainFrame
        )
          throw new Error('Недопустимый источник IPC');
      }
      function broadcast() {
        if (!activeWindow.isDestroyed()) activeWindow.webContents.send('focusflow:state', data);
      }
      function advance() {
        const result = tick(data, Date.now());
        if (result.data !== data) {
          data = result.data;
          storage.save(data);
          broadcast();
        }
        for (const event of result.events) deliverNotification(event, data, window);
        tray.update(data);
      }
      function dispatch(action: Action) {
        advance();
        const oldApp = data.settings.app;
        data = reduce(data, action, Date.now());
        storage.save(data);
        if (oldApp.alwaysOnTop !== data.settings.app.alwaysOnTop)
          activeWindow.setAlwaysOnTop(data.settings.app.alwaysOnTop, topLevel);
        if (app.isPackaged && oldApp.autoLaunch !== data.settings.app.autoLaunch) {
          app.setLoginItemSettings({ openAtLogin: data.settings.app.autoLaunch });
        }
        broadcast();
        tray.update(data);
        return data;
      }
      const tray = createTray(
        join(directory, '../renderer/assets/icon.png'),
        (settings) => {
          activeWindow.show();
          activeWindow.restore();
          activeWindow.focus();
          if (settings) activeWindow.webContents.send('focusflow:navigate', 'settings');
        },
        dispatch,
        () => {
          quitting = true;
          app.quit();
        },
      );

      ipcMain.handle('focusflow:load', (event) => {
        trusted(event);
        advance();
        return data;
      });
      ipcMain.handle('focusflow:dispatch', (event, raw: unknown) => {
        trusted(event);
        const action = parseAction(raw);
        if (!action) throw new Error('Некорректное действие');
        return dispatch(action);
      });
      ipcMain.handle('focusflow:window', (event, action: unknown) => {
        trusted(event);
        if (action === 'minimize') activeWindow.minimize();
        else if (action === 'maximize') {
          if (activeWindow.isMaximized()) activeWindow.unmaximize();
          else activeWindow.maximize();
        } else if (action === 'close') activeWindow.close();
        else throw new Error('Некорректное действие окна');
      });
      ipcMain.handle('focusflow:background', async (event) => {
        trusted(event);
        const result = await dialog.showOpenDialog(activeWindow, {
          title: 'Выберите фон для FocusFlow',
          filters: [{ name: 'Изображения', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
          properties: ['openFile'],
        });
        if (result.canceled || !result.filePaths[0]) return null;
        const path = result.filePaths[0];
        const extension = extname(path).toLowerCase();
        if (!['.png', '.jpg', '.jpeg', '.webp'].includes(extension))
          throw new Error('Выберите PNG, JPG или WebP');
        if ((await stat(path)).size > 12 * 1024 * 1024)
          throw new Error('Изображение должно быть меньше 12 МБ');
        const mime = extension === '.png' ? 'png' : extension === '.webp' ? 'webp' : 'jpeg';
        return `data:image/${mime};base64,${(await readFile(path)).toString('base64')}`;
      });
      ipcMain.handle('focusflow:music:load', (event) => {
        trusted(event);
        return music.load();
      });
      ipcMain.handle('focusflow:music:import', async (event) => {
        trusted(event);
        const result = await dialog.showOpenDialog(activeWindow, {
          title: 'Добавить фоновую музыку',
          filters: [{ name: 'Аудиофайлы', extensions: Object.keys(MUSIC_TYPES) }],
          properties: ['openFile', 'multiSelections'],
        });
        return music.importTracks(result.canceled ? [] : result.filePaths);
      });
      ipcMain.handle('focusflow:music:remove', (event, id: unknown) => {
        trusted(event);
        return music.removeTrack(id);
      });
      ipcMain.handle('focusflow:music:volume', (event, volume: unknown) => {
        trusted(event);
        music.setVolume(volume);
      });

      function saveBounds() {
        if (!activeWindow.isDestroyed())
          storage.saveWindow({
            ...activeWindow.getNormalBounds(),
            maximized: activeWindow.isMaximized(),
          });
      }
      let boundsTimeout: ReturnType<typeof setTimeout>;
      const debounceBounds = () => {
        clearTimeout(boundsTimeout);
        boundsTimeout = setTimeout(saveBounds, 350);
      };
      activeWindow.on('resize', debounceBounds);
      activeWindow.on('move', debounceBounds);
      activeWindow.on('minimize', () => {
        if (data.settings.app.minimizeToTray) activeWindow.hide();
      });
      activeWindow.on('close', (event) => {
        saveBounds();
        storage.save(data);
        if (!quitting && data.settings.app.closeToTray) {
          event.preventDefault();
          activeWindow.hide();
        } else {
          quitting = true;
          app.quit();
        }
      });
      activeWindow.once('ready-to-show', () => {
        if (bounds?.maximized) activeWindow.maximize();
        if (process.env.FOCUSFLOW_TEST_MODE !== '1') activeWindow.show();
      });
      const onResume = () => advance();
      powerMonitor.on('resume', onResume);
      const interval = setInterval(advance, 500);
      cleanup = () => {
        clearInterval(interval);
        clearTimeout(boundsTimeout);
        powerMonitor.removeListener('resume', onResume);
        saveBounds();
        storage.save(data);
        tray.destroy();
        windowProtocol.unhandle(MUSIC_SCHEME);
        for (const channel of [
          'load',
          'dispatch',
          'window',
          'background',
          'music:load',
          'music:import',
          'music:remove',
          'music:volume',
        ])
          ipcMain.removeHandler(`focusflow:${channel}`);
      };
      app.on('activate', () => activeWindow.show());
      if (process.env.ELECTRON_RENDERER_URL)
        await activeWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
      else await activeWindow.loadFile(join(directory, '../renderer/index.html'));
      advance();
    })
    .catch((error: unknown) => {
      console.error(error);
      app.quit();
    });
}
