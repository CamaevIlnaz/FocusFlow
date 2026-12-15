//! Pomodoro phases and water reminders (`src/modules/pomodoro` and `src/modules/hydration`).

use crate::model::{Hydration, Mode, Settings, TimerState};
use crate::time::{at_local_time, minute_of_day, minute_of_time};

const MINUTE: i64 = 60_000;

pub fn remaining_time(timer: &TimerState, now: i64) -> i64 {
    match (timer.running, timer.ends_at) {
        (true, Some(end)) => (end - now).max(0),
        _ => timer.remaining_ms,
    }
}

pub fn toggle_timer(timer: &TimerState, now: i64) -> TimerState {
    if timer.running {
        return TimerState {
            running: false,
            remaining_ms: remaining_time(timer, now),
            ends_at: None,
            ..timer.clone()
        };
    }
    let remaining_ms = if timer.remaining_ms > 0 { timer.remaining_ms } else { timer.total_ms };
    TimerState { remaining_ms, running: true, ends_at: Some(now + remaining_ms), ..timer.clone() }
}

pub fn reset_timer(timer: &TimerState, settings: &Settings) -> TimerState {
    let total_ms = settings.pomodoro.minutes(timer.mode) * MINUTE;
    TimerState { total_ms, remaining_ms: total_ms, running: false, ends_at: None, ..timer.clone() }
}

/// The phase after this one, starting at `at`. A skipped focus phase is not a completed one.
pub fn next_phase(timer: &TimerState, settings: &Settings, at: i64, completed: bool) -> TimerState {
    let p = &settings.pomodoro;
    let completed_focus = timer.completed_focus + i64::from(timer.mode == Mode::Focus && completed);
    let mode = match timer.mode {
        Mode::Focus if completed && completed_focus % p.cycles == 0 => Mode::Long,
        Mode::Focus => Mode::Short,
        _ => Mode::Focus,
    };
    let total_ms = p.minutes(mode) * MINUTE;
    let running = if mode == Mode::Focus { p.auto_focus } else { p.auto_break };
    TimerState {
        mode,
        completed_focus,
        total_ms,
        remaining_ms: total_ms,
        running,
        ends_at: running.then_some(at + total_ms),
    }
}

/// Whether reminders may sound at `now`. Equal start and end means all day; a window may
/// cross midnight.
pub fn in_hydration_window(now: i64, h: &Hydration) -> bool {
    if !h.enabled {
        return false;
    }
    let start = minute_of_time(&h.start_time);
    let end = minute_of_time(&h.end_time);
    let minute = minute_of_day(now);
    if start == end {
        return true;
    }
    if start < end {
        minute >= start && minute <= end
    } else {
        minute >= start || minute <= end
    }
}

/// `at` itself when it falls in the window, else the next start of the window.
pub fn next_allowed_time(at: i64, h: &Hydration) -> i64 {
    let enabled = Hydration { enabled: true, ..h.clone() };
    if in_hydration_window(at, &enabled) {
        return at;
    }
    let today = at_local_time(at, &h.start_time, false);
    if today < at {
        at_local_time(at, &h.start_time, true)
    } else {
        today
    }
}

pub fn next_drink(now: i64, h: &Hydration, snooze: bool) -> i64 {
    let minutes = if snooze { h.snooze_minutes } else { h.interval_minutes };
    next_allowed_time(now + minutes * MINUTE, h)
}
