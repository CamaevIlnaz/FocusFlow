import type { AppData, Settings } from './types';
import { dateKey } from './time';

export const DEFAULT_SETTINGS: Settings = {
  pomodoro: {
    focusMinutes: 25,
    shortMinutes: 5,
    longMinutes: 15,
    cycles: 4,
    autoBreak: true,
    autoFocus: false,
  },
  hydration: {
    enabled: true,
    intervalMinutes: 45,
    snoozeMinutes: 10,
    startTime: '00:00',
    endTime: '23:59',
  },
  notifications: { enabled: true, focusSound: true, waterSound: true, volume: 0.45 },
  appearance: {
    background: 'cozy',
    customBackground: null,
    dimming: 0.18,
    opacity: 0.83,
    animations: true,
  },
  app: { autoLaunch: false, minimizeToTray: false, closeToTray: true, alwaysOnTop: false },
};

export function createDefaultData(now = Date.now()): AppData {
  return {
    schemaVersion: 1,
    settings: structuredClone(DEFAULT_SETTINGS),
    timer: {
      mode: 'focus',
      running: false,
      endsAt: null,
      remainingMs: 25 * 60_000,
      totalMs: 25 * 60_000,
      completedFocus: 0,
    },
    hydration: { nextAt: now + 45 * 60_000, active: false, glasses: 0, day: dateKey(now) },
    tasks: [],
  };
}
