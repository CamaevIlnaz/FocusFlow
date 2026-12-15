//! Defaults and the checks every value passes before the app trusts it
//! (`src/shared/defaults.ts` and `src/shared/validation.ts`, rule for rule). Data from the disk
//! and from the UI is plain JSON here: anything malformed falls back to a safe value.

use std::collections::HashSet;
use std::sync::OnceLock;

use regex::Regex;
use serde_json::{Map, Value};

use crate::model::*;
use crate::time::{date_key, parse_date_key};

/// Background presets the UI knows (`src/shared/backgrounds.ts`); a test keeps them in step.
pub const BACKGROUND_IDS: &[&str] = &[
    "cozy",
    "forest",
    "pexels-18541715",
    "pexels-18541716",
    "pexels-7130870",
    "pexels-29609552",
    "pexels-31050193",
    "pexels-28614832",
    "pexels-31009531",
    "pexels-39048083",
    "pexels-1166209",
    "pexels-8278194",
    "pexels-31415640",
    "pexels-15640624",
    "pexels-5621256",
    "pexels-35213045",
    "mixkit-4038",
    "mixkit-30",
    "mixkit-26108",
    "mixkit-2846",
    "mixkit-48004",
    "mixkit-22728",
    "mixkit-44373",
    "mixkit-35040",
    "mixkit-4148",
    "mixkit-2707",
];

pub const MAX_TASKS: usize = 20_000;

pub fn default_settings() -> Settings {
    Settings {
        pomodoro: Pomodoro {
            focus_minutes: 25,
            short_minutes: 5,
            long_minutes: 15,
            cycles: 4,
            auto_break: true,
            auto_focus: false,
        },
        hydration: Hydration {
            enabled: true,
            interval_minutes: 45,
            snooze_minutes: 10,
            start_time: "00:00".into(),
            end_time: "23:59".into(),
        },
        notifications: Notifications { enabled: true, focus_sound: true, water_sound: true, volume: 0.45 },
        appearance: Appearance {
            background: "cozy".into(),
            custom_background: None,
            dimming: 0.18,
            opacity: 0.83,
            animations: true,
        },
        app: AppSettings {
            auto_launch: false,
            minimize_to_tray: false,
            close_to_tray: true,
            always_on_top: false,
        },
    }
}

pub fn default_data(now: i64) -> AppData {
    AppData {
        schema_version: 1,
        settings: default_settings(),
        timer: TimerState {
            mode: Mode::Focus,
            running: false,
            ends_at: None,
            remaining_ms: 25 * 60_000,
            total_ms: 25 * 60_000,
            completed_focus: 0,
        },
        hydration: HydrationState {
            next_at: now + 45 * 60_000,
            active: false,
            glasses: 0,
            day: date_key(now),
        },
        tasks: Vec::new(),
    }
}

static EMPTY: OnceLock<Map<String, Value>> = OnceLock::new();

fn record(value: Option<&Value>) -> &Map<String, Value> {
    match value {
        Some(Value::Object(map)) => map,
        _ => EMPTY.get_or_init(Map::new),
    }
}

/// A finite number clamped to `[min, max]`, rounded unless `integer` is false; else `fallback`.
fn number(value: Option<&Value>, fallback: f64, min: f64, max: f64, integer: bool) -> f64 {
    match value.and_then(Value::as_f64) {
        Some(n) if n.is_finite() => {
            let n = n.clamp(min, max);
            // JavaScript's Math.round: halves go up.
            if integer {
                (n + 0.5).floor()
            } else {
                n
            }
        }
        _ => fallback,
    }
}

fn int(value: Option<&Value>, fallback: i64, min: i64, max: i64) -> i64 {
    number(value, fallback as f64, min as f64, max as f64, true) as i64
}

fn real(value: Option<&Value>, fallback: f64, min: f64, max: f64) -> f64 {
    number(value, fallback, min, max, false)
}

fn boolean(value: Option<&Value>, fallback: bool) -> bool {
    value.and_then(Value::as_bool).unwrap_or(fallback)
}

fn text(value: Option<&Value>) -> Option<&str> {
    value.and_then(Value::as_str)
}

fn regex(cell: &'static OnceLock<Regex>, pattern: &str) -> &'static Regex {
    cell.get_or_init(|| Regex::new(pattern).expect("valid pattern"))
}

pub fn valid_time(value: Option<&Value>) -> Option<String> {
    static RE: OnceLock<Regex> = OnceLock::new();
    text(value).filter(|s| regex(&RE, r"^([01]\d|2[0-3]):[0-5]\d$").is_match(s)).map(str::to_owned)
}

pub fn valid_date_str(value: &str) -> bool {
    static RE: OnceLock<Regex> = OnceLock::new();
    regex(&RE, r"^20\d{2}-\d{2}-\d{2}$").is_match(value)
        && parse_date_key(value).is_some_and(|d| d.format("%Y-%m-%d").to_string() == value)
}

pub fn valid_date(value: Option<&Value>) -> Option<String> {
    text(value).filter(|s| valid_date_str(s)).map(str::to_owned)
}

fn custom_background(value: Option<&Value>) -> Option<String> {
    static RE: OnceLock<Regex> = OnceLock::new();
    text(value)
        .filter(|s| s.len() < 20_000_000)
        .filter(|s| regex(&RE, r"^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$").is_match(s))
        .map(str::to_owned)
}

pub fn normalize_settings(value: Option<&Value>) -> Settings {
    let root = record(value);
    let p = record(root.get("pomodoro"));
    let h = record(root.get("hydration"));
    let n = record(root.get("notifications"));
    let a = record(root.get("appearance"));
    let app = record(root.get("app"));
    let d = default_settings();
    Settings {
        pomodoro: Pomodoro {
            focus_minutes: int(p.get("focusMinutes"), d.pomodoro.focus_minutes, 1, 180),
            short_minutes: int(p.get("shortMinutes"), d.pomodoro.short_minutes, 1, 60),
            long_minutes: int(p.get("longMinutes"), d.pomodoro.long_minutes, 1, 120),
            cycles: int(p.get("cycles"), d.pomodoro.cycles, 1, 12),
            auto_break: boolean(p.get("autoBreak"), d.pomodoro.auto_break),
            auto_focus: boolean(p.get("autoFocus"), d.pomodoro.auto_focus),
        },
        hydration: Hydration {
            enabled: boolean(h.get("enabled"), d.hydration.enabled),
            interval_minutes: int(h.get("intervalMinutes"), d.hydration.interval_minutes, 1, 240),
            snooze_minutes: int(h.get("snoozeMinutes"), d.hydration.snooze_minutes, 1, 60),
            start_time: valid_time(h.get("startTime")).unwrap_or(d.hydration.start_time),
            end_time: valid_time(h.get("endTime")).unwrap_or(d.hydration.end_time),
        },
        notifications: Notifications {
            enabled: boolean(n.get("enabled"), d.notifications.enabled),
            focus_sound: boolean(n.get("focusSound"), d.notifications.focus_sound),
            water_sound: boolean(n.get("waterSound"), d.notifications.water_sound),
            volume: real(n.get("volume"), d.notifications.volume, 0.0, 1.0),
        },
        appearance: Appearance {
            background: text(a.get("background"))
                .filter(|b| *b == "custom" || BACKGROUND_IDS.contains(b))
                .unwrap_or("cozy")
                .to_owned(),
            custom_background: custom_background(a.get("customBackground")),
            dimming: real(a.get("dimming"), d.appearance.dimming, 0.0, 0.8),
            opacity: real(a.get("opacity"), d.appearance.opacity, 0.45, 0.98),
            animations: boolean(a.get("animations"), d.appearance.animations),
        },
        app: AppSettings {
            auto_launch: boolean(app.get("autoLaunch"), d.app.auto_launch),
            minimize_to_tray: boolean(app.get("minimizeToTray"), d.app.minimize_to_tray),
            close_to_tray: boolean(app.get("closeToTray"), d.app.close_to_tray),
            always_on_top: boolean(app.get("alwaysOnTop"), d.app.always_on_top),
        },
    }
}

/// JavaScript's `.trim()` and `.slice(0, 300)` (UTF-16 units; whole characters here).
fn clip_title(title: &str) -> String {
    let mut out = String::new();
    let mut units = 0;
    for c in title.trim().chars() {
        units += c.len_utf16();
        if units > 300 {
            break;
        }
        out.push(c);
    }
    out
}

pub fn normalize_task(value: Option<&Value>) -> Option<Task> {
    let t = record(value);
    let id = text(t.get("id")).filter(|id| !id.is_empty() && id.encode_utf16().count() <= 100)?;
    let title = text(t.get("title")).filter(|s| !s.trim().is_empty())?;
    let date = valid_date(t.get("date"))?;
    Some(Task {
        id: id.to_owned(),
        title: clip_title(title),
        date,
        time: valid_time(t.get("time")).unwrap_or_default(),
        completed: t.get("completed") == Some(&Value::Bool(true)),
        order: int(t.get("order"), 0, 0, 100_000),
    })
}

/// Saved data made safe: wrong or missing parts take defaults, and a foreign schema starts over.
pub fn restore_data(value: &Value, now: i64) -> AppData {
    let d = default_data(now);
    let root = record(Some(value));
    if root.get("schemaVersion").and_then(Value::as_f64) != Some(1.0) {
        return d;
    }
    let settings = normalize_settings(root.get("settings"));
    let t = record(root.get("timer"));
    let h = record(root.get("hydration"));
    let mode = match text(t.get("mode")) {
        Some("short") => Mode::Short,
        Some("long") => Mode::Long,
        _ => Mode::Focus,
    };
    let default_ms = settings.pomodoro.minutes(mode) * 60_000;
    let total_ms = int(t.get("totalMs"), default_ms, 60_000, 180 * 60_000);
    let ends_at =
        t.get("endsAt").and_then(Value::as_f64).filter(|v| v.is_finite() && *v > 0.0).map(|v| v as i64);
    let running = t.get("running") == Some(&Value::Bool(true));
    let mut seen = HashSet::new();
    let tasks = match root.get("tasks") {
        Some(Value::Array(items)) => items
            .iter()
            .take(MAX_TASKS)
            .filter_map(|item| normalize_task(Some(item)))
            .filter(|task| seen.insert(task.id.clone()))
            .collect(),
        _ => Vec::new(),
    };
    AppData {
        schema_version: 1,
        settings,
        timer: TimerState {
            mode,
            total_ms,
            running: running && ends_at.is_some(),
            ends_at: if running { ends_at } else { None },
            remaining_ms: int(t.get("remainingMs"), total_ms, 0, total_ms),
            completed_focus: int(t.get("completedFocus"), 0, 0, 9_007_199_254_740_991),
        },
        hydration: HydrationState {
            next_at: int(h.get("nextAt"), d.hydration.next_at, 0, 8_640_000_000_000_000),
            active: h.get("active") == Some(&Value::Bool(true)),
            glasses: int(h.get("glasses"), 0, 0, 10_000),
            day: valid_date(h.get("day")).unwrap_or_else(|| date_key(now)),
        },
        tasks,
    }
}

fn short_id(value: Option<&Value>) -> Option<String> {
    text(value).filter(|id| id.encode_utf16().count() <= 100).map(str::to_owned)
}

/// What the UI sent, if it is an action the app knows and its data is valid.
pub fn parse_action(value: &Value) -> Option<Action> {
    let a = record(Some(value));
    Some(match text(a.get("type"))? {
        "timer/toggle" => Action::TimerToggle,
        "timer/reset" => Action::TimerReset,
        "timer/skip" => Action::TimerSkip,
        "hydration/drink" => Action::HydrationDrink,
        "hydration/snooze" => Action::HydrationSnooze,
        "settings/reset" => Action::SettingsReset,
        "settings/save" => Action::SettingsSave(Box::new(normalize_settings(a.get("settings")))),
        "tasks/save" => Action::TasksSave(normalize_task(a.get("task"))?),
        "tasks/delete" => Action::TasksDelete(short_id(a.get("id"))?),
        "tasks/toggle" => Action::TasksToggle(short_id(a.get("id"))?),
        "tasks/reorder" => {
            let date = valid_date(a.get("date"))?;
            let Some(Value::Array(raw)) = a.get("ids") else { return None };
            if raw.len() > MAX_TASKS {
                return None;
            }
            let mut seen = HashSet::new();
            let mut ids = Vec::with_capacity(raw.len());
            for id in raw {
                let id = short_id(Some(id))?;
                if seen.insert(id.clone()) {
                    ids.push(id);
                }
            }
            Action::TasksReorder { ids, date }
        }
        "tasks/move" => Action::TasksMove { from: valid_date(a.get("from"))?, to: valid_date(a.get("to"))? },
        _ => return None,
    })
}
