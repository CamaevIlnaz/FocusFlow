//! The data the app keeps, shaped exactly as the renderer reads it (`src/shared/types.ts`):
//! the same field names in camelCase, so one JSON travels between Rust, the UI and the disk.

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Focus,
    Short,
    Long,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pomodoro {
    pub focus_minutes: i64,
    pub short_minutes: i64,
    pub long_minutes: i64,
    pub cycles: i64,
    pub auto_break: bool,
    pub auto_focus: bool,
}

impl Pomodoro {
    pub fn minutes(&self, mode: Mode) -> i64 {
        match mode {
            Mode::Focus => self.focus_minutes,
            Mode::Short => self.short_minutes,
            Mode::Long => self.long_minutes,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Hydration {
    pub enabled: bool,
    pub interval_minutes: i64,
    pub snooze_minutes: i64,
    pub start_time: String,
    pub end_time: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Notifications {
    pub enabled: bool,
    pub focus_sound: bool,
    pub water_sound: bool,
    pub volume: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Appearance {
    /// A preset id from `src/shared/backgrounds.ts`, or `custom` for the uploaded image.
    pub background: String,
    pub custom_background: Option<String>,
    pub dimming: f64,
    pub opacity: f64,
    pub animations: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub auto_launch: bool,
    pub minimize_to_tray: bool,
    pub close_to_tray: bool,
    pub always_on_top: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub pomodoro: Pomodoro,
    pub hydration: Hydration,
    pub notifications: Notifications,
    pub appearance: Appearance,
    pub app: AppSettings,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerState {
    pub mode: Mode,
    pub running: bool,
    /// Absolute end of the running phase, in Unix milliseconds.
    pub ends_at: Option<i64>,
    pub remaining_ms: i64,
    pub total_ms: i64,
    pub completed_focus: i64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HydrationState {
    pub next_at: i64,
    pub active: bool,
    pub glasses: i64,
    pub day: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub date: String,
    pub time: String,
    pub completed: bool,
    pub order: i64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppData {
    pub schema_version: u32,
    pub settings: Settings,
    pub timer: TimerState,
    pub hydration: HydrationState,
    pub tasks: Vec<Task>,
}

/// What the UI asks for. Always built by `validation::parse_action`, never deserialized blindly.
#[derive(Clone, Debug, PartialEq)]
pub enum Action {
    TimerToggle,
    TimerReset,
    TimerSkip,
    HydrationDrink,
    HydrationSnooze,
    TasksSave(Task),
    TasksDelete(String),
    TasksToggle(String),
    TasksReorder { ids: Vec<String>, date: String },
    TasksMove { from: String, to: String },
    SettingsSave(Box<Settings>),
    SettingsReset,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum EventKind {
    Focus,
    Water,
}

/// A moment worth telling the user about: a phase ended, or it is time to drink.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct AppEvent {
    pub kind: EventKind,
    pub title: String,
    pub body: String,
}
