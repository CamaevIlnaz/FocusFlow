//! The app's state machine (`src/shared/engine.ts`): `tick` moves time forward, `reduce` applies
//! what the user did. Both are pure, so the timer survives sleep and restarts by absolute
//! deadlines, and the tests run without a window.

use crate::logic::{
    in_hydration_window, next_allowed_time, next_drink, next_phase, reset_timer, toggle_timer,
};
use crate::model::*;
use crate::time::date_key;
use crate::validation::{default_settings, normalize_settings, MAX_TASKS};

pub struct Transition {
    pub data: AppData,
    pub events: Vec<AppEvent>,
    pub changed: bool,
}

/// Catch up to `now`: finished phases (one notification for any number of them, after sleep)
/// and a water reminder that is due.
pub fn tick(data: &AppData, now: i64) -> Transition {
    let mut timer = data.timer.clone();
    let mut hydration = data.hydration.clone();
    let mut events = Vec::new();
    let mut count = 0;
    while timer.running && timer.ends_at.is_some_and(|end| end <= now) && count < 10_000 {
        let at = timer.ends_at.unwrap_or(now);
        timer = next_phase(&timer, &data.settings, at, true);
        count += 1;
    }
    if count > 0 {
        // Keep an extreme clock jump bounded, without creating an overdue loop.
        if count == 10_000 && timer.ends_at.is_some_and(|end| end <= now) {
            timer.ends_at = Some(now + timer.total_ms);
        }
        let (title, body) = match timer.mode {
            Mode::Focus => ("Пора вернуться к важному", "Новый этап концентрации готов к запуску."),
            Mode::Long => ("Вы заслужили отдых", "Рабочий цикл завершён. Время большого перерыва."),
            Mode::Short => ("Вы заслужили отдых", "Отвлекитесь от экрана и немного потянитесь."),
        };
        events.push(AppEvent { kind: EventKind::Focus, title: title.into(), body: body.into() });
    }
    let today = date_key(now);
    if hydration.day != today {
        hydration.day = today;
        hydration.glasses = 0;
    }
    let h = &data.settings.hydration;
    if h.enabled && !hydration.active && now >= hydration.next_at {
        if in_hydration_window(now, h) {
            hydration.active = true;
            events.push(AppEvent {
                kind: EventKind::Water,
                title: "Время выпить воду!".into(),
                body: "Небольшой глоток — хорошая забота о себе.".into(),
            });
        } else {
            hydration.next_at = next_allowed_time(now, h);
        }
    }
    let changed = timer != data.timer || hydration != data.hydration;
    Transition { data: AppData { timer, hydration, ..data.clone() }, events, changed }
}

pub fn reduce(data: &AppData, action: Action, now: i64) -> AppData {
    let mut next = data.clone();
    match action {
        Action::TimerToggle => next.timer = toggle_timer(&data.timer, now),
        Action::TimerReset => next.timer = reset_timer(&data.timer, &data.settings),
        Action::TimerSkip => next.timer = next_phase(&data.timer, &data.settings, now, false),
        Action::HydrationDrink => {
            let today = date_key(now);
            let before = if data.hydration.day == today { data.hydration.glasses } else { 0 };
            next.hydration = HydrationState {
                active: false,
                next_at: next_drink(now, &data.settings.hydration, false),
                day: today,
                glasses: before + 1,
            };
        }
        Action::HydrationSnooze => {
            next.hydration.active = false;
            next.hydration.next_at = next_drink(now, &data.settings.hydration, true);
        }
        Action::TasksSave(task) => {
            if let Some(existing) = next.tasks.iter_mut().find(|t| t.id == task.id) {
                *existing = task;
            } else if next.tasks.len() < MAX_TASKS {
                next.tasks.push(task);
            }
        }
        Action::TasksDelete(id) => next.tasks.retain(|t| t.id != id),
        Action::TasksToggle(id) => {
            for task in next.tasks.iter_mut().filter(|t| t.id == id) {
                task.completed = !task.completed;
            }
        }
        Action::TasksReorder { ids, date } => {
            let on_day = |id: &String| data.tasks.iter().any(|t| &t.id == id && t.date == date);
            let mut ordered: Vec<String> = ids.into_iter().filter(on_day).collect();
            let mut rest: Vec<&Task> =
                data.tasks.iter().filter(|t| t.date == date && !ordered.contains(&t.id)).collect();
            rest.sort_by_key(|t| t.order);
            ordered.extend(rest.into_iter().map(|t| t.id.clone()));
            for task in next.tasks.iter_mut().filter(|t| t.date == date) {
                task.order = ordered.iter().position(|id| *id == task.id).map_or(-1, |i| i as i64);
            }
        }
        Action::TasksMove { from, to } => {
            if from == to {
                return next;
            }
            let end = data.tasks.iter().filter(|t| t.date == to).map(|t| t.order).max().unwrap_or(-1).max(-1);
            let mut offset = 0;
            for task in next.tasks.iter_mut().filter(|t| t.date == from && !t.completed) {
                offset += 1;
                task.date = to.clone();
                task.order = end + offset;
            }
        }
        Action::SettingsSave(_) | Action::SettingsReset => {
            let settings = match action {
                Action::SettingsSave(settings) => *settings,
                _ => default_settings(),
            };
            // Normalized again, as the TypeScript engine does, whatever built the value.
            let settings = normalize_settings(Some(&serde_json::to_value(&settings).unwrap_or_default()));
            if !data.timer.running && data.timer.remaining_ms == data.timer.total_ms {
                next.timer = reset_timer(&data.timer, &settings);
            }
            if settings.hydration != data.settings.hydration {
                next.hydration.active = false;
                next.hydration.next_at = next_drink(now, &settings.hydration, false);
            }
            next.settings = settings;
        }
    }
    next
}
