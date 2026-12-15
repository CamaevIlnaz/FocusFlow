//! The TypeScript suite (`tests/*.test.ts`) rewritten for the Rust engine, case for case, so both
//! implementations are held to the same behaviour.

use chrono::{Local, TimeZone};
use serde_json::{json, Value};

use crate::engine::{reduce, tick};
use crate::logic::{in_hydration_window, next_allowed_time, next_phase, remaining_time};
use crate::model::*;
use crate::time::{date_key, format_time};
use crate::validation::*;

const MINUTE: i64 = 60_000;

fn at(y: i32, m: u32, d: u32, h: u32) -> i64 {
    Local.with_ymd_and_hms(y, m, d, h, 0, 0).unwrap().timestamp_millis()
}

fn now() -> i64 {
    at(2026, 12, 15, 12)
}

fn data() -> AppData {
    default_data(now())
}

fn round_trip(data: &AppData, at: i64) -> AppData {
    restore_data(&serde_json::to_value(data).unwrap(), at)
}

fn task() -> Task {
    Task {
        id: "one".into(),
        title: "Подготовить отчёт".into(),
        date: "2026-12-15".into(),
        time: "14:00".into(),
        completed: false,
        order: 0,
    }
}

mod pomodoro {
    use super::*;

    #[test]
    fn starts_with_25_minutes_and_a_timestamp_deadline() {
        let d = reduce(&data(), Action::TimerToggle, now());
        assert!(d.timer.running);
        assert_eq!(d.timer.ends_at, Some(now() + 25 * MINUTE));
        assert_eq!(remaining_time(&d.timer, now() + 23_400), 25 * MINUTE - 23_400);
    }

    #[test]
    fn pauses_and_resumes_without_counting_time_spent_paused() {
        let start = reduce(&data(), Action::TimerToggle, now());
        let pause = reduce(&start, Action::TimerToggle, now() + MINUTE);
        assert!(!pause.timer.running);
        assert_eq!(pause.timer.ends_at, None);
        assert_eq!(remaining_time(&pause.timer, now() + 100 * MINUTE), 24 * MINUTE);
        let resumed = reduce(&pause, Action::TimerToggle, now() + 100 * MINUTE);
        assert_eq!(resumed.timer.ends_at, Some(now() + 124 * MINUTE));
    }

    #[test]
    fn resets_the_current_phase_and_pauses_it() {
        let started = reduce(&data(), Action::TimerToggle, now());
        let reset = reduce(&started, Action::TimerReset, now() + MINUTE);
        assert_eq!(reset.timer.remaining_ms, 25 * MINUTE);
        assert_eq!(reset.timer.ends_at, None);
        assert!(!reset.timer.running);
    }

    #[test]
    fn moves_to_a_short_break_with_one_notification_at_the_exact_deadline() {
        let d = reduce(&data(), Action::TimerToggle, now());
        let result = tick(&d, now() + 25 * MINUTE);
        let t = &result.data.timer;
        assert_eq!((t.mode, t.running, t.completed_focus, t.total_ms), (Mode::Short, true, 1, 5 * MINUTE));
        assert_eq!(result.events.len(), 1);
        assert!(tick(&result.data, now() + 25 * MINUTE + 500).events.is_empty());
    }

    #[test]
    fn takes_a_long_break_after_four_completed_focus_sessions() {
        let mut d = data();
        for i in 1..=4 {
            d.timer = next_phase(&d.timer, &d.settings, now(), true);
            assert_eq!(d.timer.mode, if i == 4 { Mode::Long } else { Mode::Short });
            d.timer = next_phase(&d.timer, &d.settings, now(), true);
            assert_eq!(d.timer.mode, Mode::Focus);
        }
        assert_eq!(d.timer.completed_focus, 4);
    }

    #[test]
    fn does_not_count_skipped_focus_sessions_as_completed() {
        let d = reduce(&data(), Action::TimerSkip, now());
        assert_eq!(d.timer.mode, Mode::Short);
        assert_eq!(d.timer.completed_focus, 0);
    }

    #[test]
    fn honors_disabled_automatic_break_start() {
        let mut initial = data();
        initial.settings.pomodoro.auto_break = false;
        let started = reduce(&initial, Action::TimerToggle, now());
        let t = tick(&started, now() + 30 * MINUTE).data.timer;
        assert_eq!((t.mode, t.running, t.ends_at, t.remaining_ms), (Mode::Short, false, None, 5 * MINUTE));
    }

    #[test]
    fn waits_for_the_user_to_start_focus_by_default_after_a_break() {
        let started = reduce(&data(), Action::TimerToggle, now());
        let t = tick(&started, now() + 35 * MINUTE).data.timer;
        assert_eq!((t.mode, t.running), (Mode::Focus, false));
    }

    #[test]
    fn catches_up_from_sleep_using_absolute_deadlines() {
        let mut initial = data();
        initial.settings.pomodoro.auto_focus = true;
        let started = reduce(&initial, Action::TimerToggle, now());
        let result = tick(&started, now() + 62 * MINUTE);
        let t = &result.data.timer;
        assert_eq!((t.mode, t.running, t.completed_focus), (Mode::Focus, true, 2));
        assert_eq!(remaining_time(t, now() + 62 * MINUTE), 23 * MINUTE);
        assert_eq!(result.events.iter().filter(|e| e.kind == EventKind::Focus).count(), 1);
    }

    #[test]
    fn restores_a_running_timer_after_restart_with_its_original_deadline() {
        let started = reduce(&data(), Action::TimerToggle, now());
        let loaded = round_trip(&started, now() + 10 * MINUTE);
        assert_eq!(remaining_time(&loaded.timer, now() + 10 * MINUTE), 15 * MINUTE);
    }

    #[test]
    fn restores_a_paused_timer_without_subtracting_offline_time() {
        let start = reduce(&data(), Action::TimerToggle, now());
        let paused = reduce(&start, Action::TimerToggle, now() + MINUTE);
        let loaded = round_trip(&paused, now() + 100 * MINUTE);
        assert_eq!(remaining_time(&loaded.timer, now() + 100 * MINUTE), 24 * MINUTE);
    }
}

mod hydration {
    use super::*;

    #[test]
    fn schedules_a_first_reminder_45_minutes_later_independently_of_pomodoro() {
        let d = data();
        assert_eq!(d.hydration.next_at, now() + 45 * MINUTE);
        assert!(!tick(&d, now() + 44 * MINUTE).data.hydration.active);
        let due = tick(&d, now() + 45 * MINUTE);
        assert!(due.data.hydration.active);
        assert!(!due.data.timer.running);
        assert_eq!(due.events[0].kind, EventKind::Water);
    }

    #[test]
    fn notifies_once_while_an_active_reminder_waits() {
        let due = tick(&data(), now() + 45 * MINUTE);
        assert!(tick(&due.data, now() + 100 * MINUTE).events.is_empty());
    }

    #[test]
    fn drinking_clears_the_reminder_and_schedules_a_new_interval() {
        let due = tick(&data(), now() + 45 * MINUTE).data;
        let drank = reduce(&due, Action::HydrationDrink, now() + 46 * MINUTE);
        let h = drank.hydration;
        assert_eq!((h.active, h.glasses, h.next_at), (false, 1, now() + 91 * MINUTE));
    }

    #[test]
    fn snoozes_by_10_minutes_without_recording_a_drink() {
        let due = tick(&data(), now() + 45 * MINUTE).data;
        let snoozed = reduce(&due, Action::HydrationSnooze, now() + 45 * MINUTE);
        let h = &snoozed.hydration;
        assert_eq!((h.active, h.glasses, h.next_at), (false, 0, now() + 55 * MINUTE));
        assert!(tick(&snoozed, now() + 55 * MINUTE).data.hydration.active);
    }

    #[test]
    fn preserves_the_next_reminder_after_restart() {
        let snoozed = reduce(&data(), Action::HydrationSnooze, now());
        assert_eq!(round_trip(&snoozed, now() + 5 * MINUTE).hydration.next_at, now() + 10 * MINUTE);
    }

    #[test]
    fn does_not_notify_while_disabled() {
        let mut d = data();
        d.settings.hydration.enabled = false;
        assert!(tick(&d, now() + 100 * MINUTE).events.is_empty());
    }

    #[test]
    fn respects_daytime_quiet_hours_and_schedules_the_following_morning() {
        let h =
            Hydration { start_time: "09:00".into(), end_time: "18:00".into(), ..data().settings.hydration };
        let late = at(2026, 12, 15, 20);
        assert!(!in_hydration_window(late, &h));
        assert_eq!(next_allowed_time(late, &h), at(2026, 12, 16, 9));
    }

    #[test]
    fn supports_a_notification_window_across_midnight() {
        let h =
            Hydration { start_time: "22:00".into(), end_time: "06:00".into(), ..data().settings.hydration };
        assert!(in_hydration_window(at(2026, 12, 15, 23), &h));
        assert!(in_hydration_window(at(2026, 12, 16, 5), &h));
        assert!(!in_hydration_window(now(), &h));
    }

    #[test]
    fn rolls_the_daily_count_over_at_local_midnight() {
        let drank = reduce(&data(), Action::HydrationDrink, now());
        assert_eq!(tick(&drank, now() + 24 * 60 * MINUTE).data.hydration.glasses, 0);
    }
}

mod tasks {
    use super::*;

    fn with(tasks: Vec<Task>) -> AppData {
        AppData { tasks, ..data() }
    }

    #[test]
    fn creates_persists_and_restores_a_task_with_its_date_and_time() {
        let created = reduce(&data(), Action::TasksSave(task()), now());
        assert_eq!(round_trip(&created, now()).tasks, vec![task()]);
    }

    #[test]
    fn edits_a_task_and_changes_its_scheduled_date() {
        let created = reduce(&data(), Action::TasksSave(task()), now());
        let edited = Task {
            title: "Обновлённый отчёт".into(),
            date: "2026-12-16".into(),
            time: String::new(),
            ..task()
        };
        assert_eq!(reduce(&created, Action::TasksSave(edited.clone()), now()).tasks, vec![edited]);
    }

    #[test]
    fn toggles_completion_and_deletes_a_task() {
        let created = reduce(&data(), Action::TasksSave(task()), now());
        let complete = reduce(&created, Action::TasksToggle("one".into()), now());
        assert!(complete.tasks[0].completed);
        assert!(reduce(&complete, Action::TasksDelete("one".into()), now()).tasks.is_empty());
    }

    #[test]
    fn reorders_only_tasks_belonging_to_the_selected_date() {
        let d = with(vec![
            task(),
            Task { id: "two".into(), order: 1, ..task() },
            Task { id: "other".into(), date: "2026-12-16".into(), order: 7, ..task() },
        ]);
        let ids = vec!["two".into(), "other".into(), "one".into()];
        let r = reduce(&d, Action::TasksReorder { ids, date: "2026-12-15".into() }, now());
        let order = |id: &str| r.tasks.iter().find(|t| t.id == id).unwrap().order;
        assert_eq!((order("two"), order("one"), order("other")), (0, 1, 7));
    }

    #[test]
    fn moves_unfinished_tasks_and_leaves_completed_ones() {
        let d = with(vec![
            task(),
            Task { id: "done".into(), completed: true, ..task() },
            Task { id: "tomorrow".into(), date: "2026-12-16".into(), order: 4, ..task() },
        ]);
        let moved =
            reduce(&d, Action::TasksMove { from: "2026-12-15".into(), to: "2026-12-16".into() }, now());
        let one = moved.tasks.iter().find(|t| t.id == "one").unwrap();
        assert_eq!((one.date.as_str(), one.order), ("2026-12-16", 5));
        assert_eq!(moved.tasks.iter().find(|t| t.id == "done").unwrap().date, "2026-12-15");
    }
}

mod settings_and_storage {
    use super::*;

    fn save(d: &AppData, settings: Settings, at: i64) -> AppData {
        reduce(d, Action::SettingsSave(Box::new(settings)), at)
    }

    #[test]
    fn changes_settings_and_updates_an_unstarted_timer_immediately() {
        let d = data();
        let mut s = d.settings.clone();
        s.pomodoro.focus_minutes = 40;
        let r = save(&d, s, now());
        assert_eq!(r.timer.remaining_ms, 40 * MINUTE);
        assert_eq!(round_trip(&r, now()).settings.pomodoro.focus_minutes, 40);
    }

    #[test]
    fn does_not_alter_a_running_timer_when_duration_settings_change() {
        let d = reduce(&data(), Action::TimerToggle, now());
        let mut s = d.settings.clone();
        s.pomodoro.focus_minutes = 40;
        assert_eq!(save(&d, s, now()).timer.ends_at, Some(now() + 25 * MINUTE));
    }

    #[test]
    fn reschedules_reminders_after_changing_the_water_interval() {
        let d = data();
        let mut s = d.settings.clone();
        s.hydration.interval_minutes = 60;
        assert_eq!(save(&d, s, now()).hydration.next_at, now() + 60 * MINUTE);
    }

    #[test]
    fn resets_preferences_without_removing_tasks() {
        let mut d = reduce(&data(), Action::TasksSave(task()), now());
        d.settings.pomodoro.focus_minutes = 40;
        let d = reduce(&d, Action::SettingsReset, now());
        assert_eq!(d.settings.pomodoro.focus_minutes, 25);
        assert_eq!(d.tasks, vec![task()]);
    }

    #[test]
    fn clamps_numeric_settings_and_rejects_malformed_values() {
        let s = normalize_settings(Some(&json!({
            "pomodoro": { "focusMinutes": -3, "cycles": 100, "shortMinutes": "NaN" },
            "notifications": { "volume": 5 },
            "hydration": { "startTime": "25:80" },
        })));
        assert_eq!((s.pomodoro.focus_minutes, s.pomodoro.cycles, s.pomodoro.short_minutes), (1, 12, 5));
        assert_eq!(s.notifications.volume, 1.0);
        assert_eq!(s.hydration.start_time, "00:00");
    }

    #[test]
    fn uses_safe_defaults_for_missing_corrupt_and_unsupported_schema_versions() {
        for value in [Value::Null, json!({}), json!("bad"), json!({ "schemaVersion": 99 })] {
            assert_eq!(restore_data(&value, now()), data());
        }
    }

    #[test]
    fn sanitizes_partially_corrupted_state_and_deduplicates_tasks() {
        let mut raw = serde_json::to_value(data()).unwrap();
        raw["tasks"] = json!([task(), task(), { "id": "bad" }]);
        raw["timer"] = json!({ "mode": "hack", "running": true, "endsAt": "bad", "totalMs": -2 });
        let r = restore_data(&raw, now());
        assert_eq!(r.tasks, vec![task()]);
        assert!(!r.timer.running);
        assert_eq!(r.timer.mode, Mode::Focus);
    }

    #[test]
    fn rejects_unknown_ipc_actions_and_malformed_task_actions() {
        assert_eq!(parse_action(&json!({ "type": "shell/exec", "command": "anything" })), None);
        let mut bad = serde_json::to_value(task()).unwrap();
        bad["date"] = json!("2026-02-31");
        assert_eq!(parse_action(&json!({ "type": "tasks/save", "task": bad })), None);
        assert_eq!(
            parse_action(&json!({ "type": "tasks/reorder", "ids": [42], "date": "2026-12-15" })),
            None
        );
    }

    #[test]
    fn parses_every_action_the_ui_sends() {
        let ok = |v: Value| parse_action(&v).is_some();
        assert!(ok(json!({ "type": "timer/toggle" })));
        assert!(ok(json!({ "type": "hydration/snooze" })));
        assert!(ok(json!({ "type": "tasks/save", "task": task() })));
        assert!(ok(json!({ "type": "tasks/move", "from": "2026-12-15", "to": "2026-12-16" })));
        assert!(ok(json!({ "type": "settings/save", "settings": default_settings() })));
        assert_eq!(
            parse_action(&json!({ "type": "tasks/reorder", "ids": ["a", "a", "b"], "date": "2026-12-15" })),
            Some(Action::TasksReorder { ids: vec!["a".into(), "b".into()], date: "2026-12-15".into() })
        );
    }

    #[test]
    fn rejects_remote_and_svg_custom_backgrounds() {
        for bad in ["https://example.com/image.jpg", "data:image/svg+xml;base64,YQ=="] {
            let s = normalize_settings(Some(&json!({ "appearance": { "customBackground": bad } })));
            assert_eq!(s.appearance.custom_background, None);
        }
    }

    #[test]
    fn accepts_only_known_background_presets() {
        let pick = |b: Value| {
            normalize_settings(Some(&json!({ "appearance": { "background": b } }))).appearance.background
        };
        assert_eq!(pick(json!("mixkit-4038")), "mixkit-4038");
        assert_eq!(pick(json!("custom")), "custom");
        for bad in [json!("https://example.com/video.mp4"), json!("mixkit-1"), json!(42), Value::Null] {
            assert_eq!(pick(bad), "cozy");
        }
    }

    #[test]
    fn background_ids_match_the_ui_catalogue() {
        // `src/shared/backgrounds.ts` is the catalogue the UI shows; the ids must be the same.
        let source = include_str!("../../src/shared/backgrounds.ts");
        let re = regex::Regex::new(r"(pexels|mixkit)\((\d+),").unwrap();
        let mut ui: Vec<String> = vec!["cozy".into(), "forest".into()];
        ui.extend(re.captures_iter(source).map(|c| format!("{}-{}", &c[1], &c[2])));
        let mut rust: Vec<String> = BACKGROUND_IDS.iter().map(|s| s.to_string()).collect();
        ui.sort();
        rust.sort();
        assert_eq!(rust, ui);
    }

    #[test]
    fn writes_the_json_the_ui_reads() {
        let v = serde_json::to_value(reduce(&data(), Action::TimerToggle, now())).unwrap();
        assert_eq!(v["schemaVersion"], 1);
        assert_eq!(v["timer"]["mode"], "focus");
        assert!(v["timer"]["endsAt"].is_number());
        assert_eq!(v["settings"]["pomodoro"]["focusMinutes"], 25);
        assert_eq!(v["settings"]["appearance"]["customBackground"], Value::Null);
    }
}

mod dates {
    use super::*;

    #[test]
    fn handles_leap_days_and_month_boundaries() {
        assert!(valid_date_str("2028-02-29"));
        assert!(!valid_date_str("2026-02-29"));
        assert!(!valid_date_str("2026-1-05"));
        assert_eq!(date_key(now()), "2026-12-15");
        assert_eq!(date_key(at(2026, 12, 31, 12) + 24 * 60 * MINUTE), "2027-01-01");
    }

    #[test]
    fn never_displays_negative_time_and_rounds_up_partial_seconds() {
        assert_eq!(format_time(-1), "00:00");
        assert_eq!(format_time(59_001), "01:00");
        assert_eq!(format_time(25 * MINUTE), "25:00");
    }
}
