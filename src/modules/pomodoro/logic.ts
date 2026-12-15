import type { Settings, TimerState } from '../../shared/types';

export function remainingTime(timer: TimerState, now: number): number {
  return timer.running && timer.endsAt !== null
    ? Math.max(0, timer.endsAt - now)
    : timer.remainingMs;
}

export function toggleTimer(timer: TimerState, now: number): TimerState {
  if (timer.running) {
    return { ...timer, running: false, remainingMs: remainingTime(timer, now), endsAt: null };
  }
  const remainingMs = timer.remainingMs > 0 ? timer.remainingMs : timer.totalMs;
  return { ...timer, remainingMs, running: true, endsAt: now + remainingMs };
}

export function resetTimer(timer: TimerState, settings: Settings): TimerState {
  const totalMs = settings.pomodoro[`${timer.mode}Minutes`] * 60_000;
  return { ...timer, totalMs, remainingMs: totalMs, running: false, endsAt: null };
}

export function nextPhase(
  timer: TimerState,
  settings: Settings,
  at: number,
  completed = true,
): TimerState {
  const completedFocus = timer.completedFocus + (timer.mode === 'focus' && completed ? 1 : 0);
  const mode =
    timer.mode === 'focus'
      ? completed && completedFocus % settings.pomodoro.cycles === 0
        ? 'long'
        : 'short'
      : 'focus';
  const totalMs = settings.pomodoro[`${mode}Minutes`] * 60_000;
  const running = mode === 'focus' ? settings.pomodoro.autoFocus : settings.pomodoro.autoBreak;
  return {
    mode,
    completedFocus,
    totalMs,
    remainingMs: totalMs,
    running,
    endsAt: running ? at + totalMs : null,
  };
}
