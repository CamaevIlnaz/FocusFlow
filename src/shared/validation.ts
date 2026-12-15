import { createDefaultData, DEFAULT_SETTINGS } from './defaults';
import type { Action, AppData, Settings, Task } from './types';
import { dateKey, fromDateKey } from './time';
import { BACKGROUND_IDS } from './backgrounds';

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function number(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  integer = true,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const n = Math.min(max, Math.max(min, value));
  return integer ? Math.round(n) : n;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function validTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function validDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^20\d{2}-\d{2}-\d{2}$/.test(value) &&
    dateKey(fromDateKey(value)) === value
  );
}

export function normalizeSettings(value: unknown): Settings {
  const root = record(value);
  const p = record(root.pomodoro);
  const h = record(root.hydration);
  const n = record(root.notifications);
  const a = record(root.appearance);
  const app = record(root.app);
  const d = DEFAULT_SETTINGS;
  return {
    pomodoro: {
      focusMinutes: number(p.focusMinutes, d.pomodoro.focusMinutes, 1, 180),
      shortMinutes: number(p.shortMinutes, d.pomodoro.shortMinutes, 1, 60),
      longMinutes: number(p.longMinutes, d.pomodoro.longMinutes, 1, 120),
      cycles: number(p.cycles, d.pomodoro.cycles, 1, 12),
      autoBreak: bool(p.autoBreak, d.pomodoro.autoBreak),
      autoFocus: bool(p.autoFocus, d.pomodoro.autoFocus),
    },
    hydration: {
      enabled: bool(h.enabled, d.hydration.enabled),
      intervalMinutes: number(h.intervalMinutes, d.hydration.intervalMinutes, 1, 240),
      snoozeMinutes: number(h.snoozeMinutes, d.hydration.snoozeMinutes, 1, 60),
      startTime: validTime(h.startTime) ? h.startTime : d.hydration.startTime,
      endTime: validTime(h.endTime) ? h.endTime : d.hydration.endTime,
    },
    notifications: {
      enabled: bool(n.enabled, d.notifications.enabled),
      focusSound: bool(n.focusSound, d.notifications.focusSound),
      waterSound: bool(n.waterSound, d.notifications.waterSound),
      volume: number(n.volume, d.notifications.volume, 0, 1, false),
    },
    appearance: {
      background:
        typeof a.background === 'string' &&
        (a.background === 'custom' || BACKGROUND_IDS.has(a.background))
          ? a.background
          : 'cozy',
      customBackground:
        typeof a.customBackground === 'string' &&
        a.customBackground.length < 20_000_000 &&
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.customBackground)
          ? a.customBackground
          : null,
      dimming: number(a.dimming, d.appearance.dimming, 0, 0.8, false),
      opacity: number(a.opacity, d.appearance.opacity, 0.45, 0.98, false),
      animations: bool(a.animations, d.appearance.animations),
    },
    app: {
      autoLaunch: bool(app.autoLaunch, d.app.autoLaunch),
      minimizeToTray: bool(app.minimizeToTray, d.app.minimizeToTray),
      closeToTray: bool(app.closeToTray, d.app.closeToTray),
      alwaysOnTop: bool(app.alwaysOnTop, d.app.alwaysOnTop),
    },
  };
}

export function normalizeTask(value: unknown): Task | null {
  const t = record(value);
  if (
    typeof t.id !== 'string' ||
    t.id.length === 0 ||
    t.id.length > 100 ||
    typeof t.title !== 'string' ||
    !t.title.trim() ||
    !validDate(t.date)
  )
    return null;
  return {
    id: t.id,
    title: t.title.trim().slice(0, 300),
    date: t.date,
    time: validTime(t.time) ? t.time : '',
    completed: t.completed === true,
    order: number(t.order, 0, 0, 100_000),
  };
}

export function restoreData(value: unknown, now = Date.now()): AppData {
  const d = createDefaultData(now);
  const root = record(value);
  if (root.schemaVersion !== 1) return d;
  const settings = normalizeSettings(root.settings);
  const t = record(root.timer);
  const h = record(root.hydration);
  const mode = t.mode === 'short' || t.mode === 'long' ? t.mode : 'focus';
  const defaultMs = settings.pomodoro[`${mode}Minutes`] * 60_000;
  const totalMs = number(t.totalMs, defaultMs, 60_000, 180 * 60_000);
  const endsAt =
    typeof t.endsAt === 'number' && Number.isFinite(t.endsAt) && t.endsAt > 0 ? t.endsAt : null;
  const tasks = Array.isArray(root.tasks)
    ? root.tasks
        .slice(0, 20_000)
        .map(normalizeTask)
        .filter((task): task is Task => task !== null)
    : [];
  return {
    schemaVersion: 1,
    settings,
    timer: {
      mode,
      totalMs,
      running: t.running === true && endsAt !== null,
      endsAt: t.running === true ? endsAt : null,
      remainingMs: number(t.remainingMs, totalMs, 0, totalMs),
      completedFocus: number(t.completedFocus, 0, 0, Number.MAX_SAFE_INTEGER),
    },
    hydration: {
      nextAt: number(h.nextAt, d.hydration.nextAt, 0, 8_640_000_000_000_000),
      active: h.active === true,
      glasses: number(h.glasses, 0, 0, 10_000),
      day: validDate(h.day) ? h.day : dateKey(now),
    },
    tasks: tasks.filter((task, i) => tasks.findIndex((other) => other.id === task.id) === i),
  };
}

export function parseAction(value: unknown): Action | null {
  const a = record(value);
  switch (a.type) {
    case 'timer/toggle':
    case 'timer/reset':
    case 'timer/skip':
    case 'hydration/drink':
    case 'hydration/snooze':
    case 'settings/reset':
      return { type: a.type };
    case 'settings/save':
      return { type: a.type, settings: normalizeSettings(a.settings) };
    case 'tasks/save': {
      const task = normalizeTask(a.task);
      return task ? { type: a.type, task } : null;
    }
    case 'tasks/delete':
    case 'tasks/toggle':
      return typeof a.id === 'string' && a.id.length <= 100 ? { type: a.type, id: a.id } : null;
    case 'tasks/reorder':
      return validDate(a.date) &&
        Array.isArray(a.ids) &&
        a.ids.length <= 20_000 &&
        a.ids.every((id) => typeof id === 'string' && id.length <= 100)
        ? { type: a.type, date: a.date, ids: [...new Set(a.ids as string[])] }
        : null;
    case 'tasks/move':
      return validDate(a.from) && validDate(a.to) ? { type: a.type, from: a.from, to: a.to } : null;
    default:
      return null;
  }
}
