import { describe, expect, it } from 'vitest';
import { createDefaultData } from '../src/shared/defaults';
import { reduce, tick } from '../src/shared/engine';
import { nextPhase, remainingTime } from '../src/modules/pomodoro/logic';
import { restoreData } from '../src/shared/validation';

const now = new Date(2026, 11, 15, 12).getTime();
const minute = 60_000;

describe('Pomodoro', () => {
  it('starts with 25 minutes and a timestamp deadline', () => {
    const data = reduce(createDefaultData(now), { type: 'timer/toggle' }, now);
    expect(data.timer.running).toBe(true);
    expect(data.timer.endsAt).toBe(now + 25 * minute);
    expect(remainingTime(data.timer, now + 23_400)).toBe(25 * minute - 23_400);
  });
  it('pauses and resumes without counting time spent paused', () => {
    const start = reduce(createDefaultData(now), { type: 'timer/toggle' }, now);
    const pause = reduce(start, { type: 'timer/toggle' }, now + minute);
    expect(pause.timer.running).toBe(false);
    expect(pause.timer.endsAt).toBeNull();
    expect(remainingTime(pause.timer, now + 100 * minute)).toBe(24 * minute);
    const resumed = reduce(pause, { type: 'timer/toggle' }, now + 100 * minute);
    expect(resumed.timer.endsAt).toBe(now + 124 * minute);
  });
  it('resets the current phase and pauses it', () => {
    const started = reduce(createDefaultData(now), { type: 'timer/toggle' }, now);
    const reset = reduce(started, { type: 'timer/reset' }, now + minute);
    expect(reset.timer.remainingMs).toBe(25 * minute);
    expect(reset.timer.endsAt).toBeNull();
    expect(reset.timer.running).toBe(false);
  });
  it('moves to a short break with one notification at the exact deadline', () => {
    const data = reduce(createDefaultData(now), { type: 'timer/toggle' }, now);
    const result = tick(data, now + 25 * minute);
    expect(result.data.timer).toMatchObject({
      mode: 'short',
      running: true,
      completedFocus: 1,
      totalMs: 5 * minute,
    });
    expect(result.events).toHaveLength(1);
    expect(tick(result.data, now + 25 * minute + 500).events).toHaveLength(0);
  });
  it('takes a long break after four completed focus sessions', () => {
    let data = createDefaultData(now);
    for (let i = 1; i <= 4; i++) {
      data = { ...data, timer: nextPhase(data.timer, data.settings, now) };
      expect(data.timer.mode).toBe(i === 4 ? 'long' : 'short');
      data = { ...data, timer: nextPhase(data.timer, data.settings, now) };
      expect(data.timer.mode).toBe('focus');
    }
    expect(data.timer.completedFocus).toBe(4);
  });
  it('does not count skipped focus sessions as completed', () => {
    const data = reduce(createDefaultData(now), { type: 'timer/skip' }, now);
    expect(data.timer.mode).toBe('short');
    expect(data.timer.completedFocus).toBe(0);
  });
  it('honors disabled automatic break start', () => {
    const initial = createDefaultData(now);
    initial.settings.pomodoro.autoBreak = false;
    const started = reduce(initial, { type: 'timer/toggle' }, now);
    const result = tick(started, now + 30 * minute).data;
    expect(result.timer).toMatchObject({
      mode: 'short',
      running: false,
      endsAt: null,
      remainingMs: 5 * minute,
    });
  });
  it('waits for the user to start focus by default after a break', () => {
    const started = reduce(createDefaultData(now), { type: 'timer/toggle' }, now);
    expect(tick(started, now + 35 * minute).data.timer).toMatchObject({
      mode: 'focus',
      running: false,
    });
  });
  it('catches up from sleep using absolute deadlines instead of interval counts', () => {
    const initial = createDefaultData(now);
    initial.settings.pomodoro.autoFocus = true;
    const started = reduce(initial, { type: 'timer/toggle' }, now);
    const result = tick(started, now + 62 * minute);
    expect(result.data.timer).toMatchObject({ mode: 'focus', running: true, completedFocus: 2 });
    expect(remainingTime(result.data.timer, now + 62 * minute)).toBe(23 * minute);
    expect(result.events.filter((e) => e.kind === 'focus')).toHaveLength(1);
  });
  it('restores a running timer after restart with its original deadline', () => {
    const started = reduce(createDefaultData(now), { type: 'timer/toggle' }, now);
    const loaded = restoreData(JSON.parse(JSON.stringify(started)), now + 10 * minute);
    expect(remainingTime(loaded.timer, now + 10 * minute)).toBe(15 * minute);
  });
  it('restores a paused timer without subtracting offline time', () => {
    const start = reduce(createDefaultData(now), { type: 'timer/toggle' }, now);
    const paused = reduce(start, { type: 'timer/toggle' }, now + minute);
    const loaded = restoreData(JSON.parse(JSON.stringify(paused)), now + 100 * minute);
    expect(remainingTime(loaded.timer, now + 100 * minute)).toBe(24 * minute);
  });
});
