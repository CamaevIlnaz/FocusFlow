import type { Settings } from '../../shared/types';

function minuteOfDay(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function inHydrationWindow(now: number, settings: Settings['hydration']): boolean {
  if (!settings.enabled) return false;
  const start = minuteOfDay(settings.startTime);
  const end = minuteOfDay(settings.endTime);
  const date = new Date(now);
  const minute = date.getHours() * 60 + date.getMinutes();
  if (start === end) return true;
  return start < end ? minute >= start && minute <= end : minute >= start || minute <= end;
}

export function nextAllowedTime(at: number, settings: Settings['hydration']): number {
  if (inHydrationWindow(at, { ...settings, enabled: true })) return at;
  const date = new Date(at);
  const [h, m] = settings.startTime.split(':').map(Number);
  date.setHours(h, m, 0, 0);
  if (date.getTime() < at) date.setDate(date.getDate() + 1);
  return date.getTime();
}

export function nextDrink(now: number, settings: Settings['hydration'], snooze = false): number {
  return nextAllowedTime(
    now + (snooze ? settings.snoozeMinutes : settings.intervalMinutes) * 60_000,
    settings,
  );
}
