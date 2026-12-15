import { describe, expect, it } from 'vitest';
import { createDefaultData } from '../src/shared/defaults';
import { reduce } from '../src/shared/engine';
import { normalizeSettings, parseAction, restoreData, validDate } from '../src/shared/validation';
import type { Task } from '../src/shared/types';
import { dateKey, formatTime, shiftDay } from '../src/shared/time';
import { BACKGROUNDS } from '../src/shared/backgrounds';

const now = new Date(2026, 11, 15, 12).getTime();
const task: Task = {
  id: 'one',
  title: 'Подготовить отчёт',
  date: '2026-12-15',
  time: '14:00',
  completed: false,
  order: 0,
};
describe('Tasks', () => {
  it('creates, persists and restores a task with its date and time', () => {
    const created = reduce(createDefaultData(now), { type: 'tasks/save', task }, now);
    expect(restoreData(JSON.parse(JSON.stringify(created)), now).tasks).toEqual([task]);
  });
  it('edits a task and changes its scheduled date', () => {
    const created = reduce(createDefaultData(now), { type: 'tasks/save', task }, now);
    const edited = { ...task, title: 'Обновлённый отчёт', date: '2026-12-16', time: '' };
    expect(reduce(created, { type: 'tasks/save', task: edited }, now).tasks).toEqual([edited]);
  });
  it('toggles completion and deletes a task', () => {
    const created = reduce(createDefaultData(now), { type: 'tasks/save', task }, now);
    const complete = reduce(created, { type: 'tasks/toggle', id: task.id }, now);
    expect(complete.tasks[0].completed).toBe(true);
    expect(reduce(complete, { type: 'tasks/delete', id: task.id }, now).tasks).toEqual([]);
  });
  it('reorders only tasks belonging to the selected date', () => {
    const data = createDefaultData(now);
    data.tasks = [
      task,
      { ...task, id: 'two', order: 1 },
      { ...task, id: 'other', date: '2026-12-16', order: 7 },
    ];
    const result = reduce(
      data,
      { type: 'tasks/reorder', ids: ['two', 'other', 'one'], date: task.date },
      now,
    );
    expect(result.tasks.find((t) => t.id === 'two')?.order).toBe(0);
    expect(result.tasks.find((t) => t.id === 'one')?.order).toBe(1);
    expect(result.tasks.find((t) => t.id === 'other')?.order).toBe(7);
  });
  it('moves unfinished tasks and leaves completed tasks on their original date', () => {
    const data = createDefaultData(now);
    data.tasks = [
      task,
      { ...task, id: 'done', completed: true },
      { ...task, id: 'tomorrow', date: '2026-12-16', order: 4 },
    ];
    const moved = reduce(data, { type: 'tasks/move', from: task.date, to: '2026-12-16' }, now);
    expect(moved.tasks.find((t) => t.id === 'one')).toMatchObject({ date: '2026-12-16', order: 5 });
    expect(moved.tasks.find((t) => t.id === 'done')?.date).toBe(task.date);
  });
});
describe('Settings and storage validation', () => {
  it('changes settings and updates an unstarted timer immediately', () => {
    const data = createDefaultData(now);
    const settings = structuredClone(data.settings);
    settings.pomodoro.focusMinutes = 40;
    const result = reduce(data, { type: 'settings/save', settings }, now);
    expect(result.timer.remainingMs).toBe(40 * 60_000);
    expect(
      restoreData(JSON.parse(JSON.stringify(result)), now).settings.pomodoro.focusMinutes,
    ).toBe(40);
  });
  it('does not alter a running timer when duration settings change', () => {
    const data = reduce(createDefaultData(now), { type: 'timer/toggle' }, now);
    const settings = structuredClone(data.settings);
    settings.pomodoro.focusMinutes = 40;
    expect(reduce(data, { type: 'settings/save', settings }, now).timer.endsAt).toBe(
      now + 25 * 60_000,
    );
  });
  it('reschedules reminders after changing the water interval', () => {
    const data = createDefaultData(now);
    const settings = structuredClone(data.settings);
    settings.hydration.intervalMinutes = 60;
    expect(reduce(data, { type: 'settings/save', settings }, now).hydration.nextAt).toBe(
      now + 60 * 60_000,
    );
  });
  it('resets preferences without removing tasks', () => {
    let data = reduce(createDefaultData(now), { type: 'tasks/save', task }, now);
    data.settings.pomodoro.focusMinutes = 40;
    data = reduce(data, { type: 'settings/reset' }, now);
    expect(data.settings.pomodoro.focusMinutes).toBe(25);
    expect(data.tasks).toEqual([task]);
  });
  it('clamps numeric settings and rejects malformed values', () => {
    const settings = normalizeSettings({
      pomodoro: { focusMinutes: -3, cycles: 100, shortMinutes: NaN },
      notifications: { volume: 5 },
      hydration: { startTime: '25:80' },
    });
    expect(settings.pomodoro).toMatchObject({ focusMinutes: 1, cycles: 12, shortMinutes: 5 });
    expect(settings.notifications.volume).toBe(1);
    expect(settings.hydration.startTime).toBe('00:00');
  });
  it('uses safe defaults for missing, corrupt and unsupported schema versions', () => {
    for (const value of [null, {}, 'bad', { schemaVersion: 99 }])
      expect(restoreData(value, now)).toEqual(createDefaultData(now));
  });
  it('sanitizes partially corrupted state and deduplicates tasks', () => {
    const data = {
      ...createDefaultData(now),
      tasks: [task, task, { id: 'bad' }],
      timer: { mode: 'hack', running: true, endsAt: 'bad', totalMs: -2 },
    };
    const result = restoreData(data, now);
    expect(result.tasks).toEqual([task]);
    expect(result.timer.running).toBe(false);
    expect(result.timer.mode).toBe('focus');
  });
  it('rejects unknown IPC actions and malformed task actions', () => {
    expect(parseAction({ type: 'shell/exec', command: 'anything' })).toBeNull();
    expect(parseAction({ type: 'tasks/save', task: { ...task, date: '2026-02-31' } })).toBeNull();
    expect(parseAction({ type: 'tasks/reorder', ids: [42], date: task.date })).toBeNull();
  });
  it('rejects remote and SVG custom backgrounds', () => {
    expect(
      normalizeSettings({ appearance: { customBackground: 'https://example.com/image.jpg' } })
        .appearance.customBackground,
    ).toBeNull();
    expect(
      normalizeSettings({ appearance: { customBackground: 'data:image/svg+xml;base64,YQ==' } })
        .appearance.customBackground,
    ).toBeNull();
  });
  it('accepts only known background presets', () => {
    const pick = (background: unknown) =>
      normalizeSettings({ appearance: { background } }).appearance.background;
    expect(pick('mixkit-4038')).toBe('mixkit-4038');
    expect(pick('pexels-18541715')).toBe('pexels-18541715');
    expect(pick('forest')).toBe('forest');
    expect(pick('custom')).toBe('custom');
    for (const value of ['https://example.com/video.mp4', 'mixkit-1', 42, null])
      expect(pick(value)).toBe('cozy');
  });
  it('lists online backgrounds only from the two CORS-enabled CDNs', () => {
    for (const preset of BACKGROUNDS.filter((b) => b.source !== 'local')) {
      expect(preset.src).toMatch(/^https:\/\/(images\.pexels\.com|assets\.mixkit\.co)\//);
      expect(preset.poster).toMatch(/^https:\/\/(images\.pexels\.com|assets\.mixkit\.co)\//);
    }
    expect(new Set(BACKGROUNDS.map((b) => b.id)).size).toBe(BACKGROUNDS.length);
  });
});
describe('Local dates and display', () => {
  it('handles leap days and month boundaries', () => {
    expect(validDate('2028-02-29')).toBe(true);
    expect(validDate('2026-02-29')).toBe(false);
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(dateKey(now)).toBe('2026-12-15');
  });
  it('never displays negative time and rounds up partial seconds', () => {
    expect(formatTime(-1)).toBe('00:00');
    expect(formatTime(59_001)).toBe('01:00');
    expect(formatTime(25 * 60_000)).toBe('25:00');
  });
});
