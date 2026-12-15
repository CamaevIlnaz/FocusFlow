import { describe, expect, it } from 'vitest';
import { createDefaultData } from '../src/shared/defaults';
import { reduce, tick } from '../src/shared/engine';
import { restoreData } from '../src/shared/validation';
import { inHydrationWindow, nextAllowedTime } from '../src/modules/hydration/logic';

const now = new Date(2026, 11, 15, 12).getTime();
const minute = 60_000;
describe('Hydration', () => {
  it('schedules a first reminder 45 minutes later independently of Pomodoro', () => {
    const data = createDefaultData(now);
    expect(data.hydration.nextAt).toBe(now + 45 * minute);
    expect(tick(data, now + 44 * minute).data.hydration.active).toBe(false);
    const due = tick(data, now + 45 * minute);
    expect(due.data.hydration.active).toBe(true);
    expect(due.data.timer.running).toBe(false);
    expect(due.events[0].kind).toBe('water');
  });
  it('notifies once while an active reminder waits for acknowledgment', () => {
    const due = tick(createDefaultData(now), now + 45 * minute);
    expect(tick(due.data, now + 100 * minute).events).toHaveLength(0);
  });
  it('drinking clears the reminder and schedules a new interval', () => {
    const due = tick(createDefaultData(now), now + 45 * minute).data;
    const drank = reduce(due, { type: 'hydration/drink' }, now + 46 * minute);
    expect(drank.hydration).toMatchObject({ active: false, glasses: 1, nextAt: now + 91 * minute });
  });
  it('snoozes by 10 minutes without recording a drink', () => {
    const due = tick(createDefaultData(now), now + 45 * minute).data;
    const snoozed = reduce(due, { type: 'hydration/snooze' }, now + 45 * minute);
    expect(snoozed.hydration).toMatchObject({
      active: false,
      glasses: 0,
      nextAt: now + 55 * minute,
    });
    expect(tick(snoozed, now + 55 * minute).data.hydration.active).toBe(true);
  });
  it('preserves the next reminder after restart', () => {
    const snoozed = reduce(createDefaultData(now), { type: 'hydration/snooze' }, now);
    const loaded = restoreData(JSON.parse(JSON.stringify(snoozed)), now + 5 * minute);
    expect(loaded.hydration.nextAt).toBe(now + 10 * minute);
  });
  it('does not notify while disabled', () => {
    const data = createDefaultData(now);
    data.settings.hydration.enabled = false;
    expect(tick(data, now + 100 * minute).events).toHaveLength(0);
  });
  it('respects daytime quiet hours and schedules the following morning', () => {
    const settings = {
      ...createDefaultData(now).settings.hydration,
      startTime: '09:00',
      endTime: '18:00',
    };
    const late = new Date(2026, 11, 15, 20).getTime();
    expect(inHydrationWindow(late, settings)).toBe(false);
    expect(nextAllowedTime(late, settings)).toBe(new Date(2026, 11, 16, 9).getTime());
  });
  it('supports a notification window across midnight', () => {
    const settings = {
      ...createDefaultData(now).settings.hydration,
      startTime: '22:00',
      endTime: '06:00',
    };
    expect(inHydrationWindow(new Date(2026, 11, 15, 23).getTime(), settings)).toBe(true);
    expect(inHydrationWindow(new Date(2026, 11, 16, 5).getTime(), settings)).toBe(true);
    expect(inHydrationWindow(now, settings)).toBe(false);
  });
  it('rolls the daily count over at local midnight', () => {
    const drank = reduce(createDefaultData(now), { type: 'hydration/drink' }, now);
    expect(tick(drank, now + 24 * 60 * minute).data.hydration.glasses).toBe(0);
  });
});
