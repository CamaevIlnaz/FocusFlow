//! `focusflow.json` on disk: the app's state and the window's place, the same shape the
//! Electron build kept with electron-store (`{ state, window }`), so its data carries over.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::model::AppData;
use crate::time::now_ms;
use crate::validation::restore_data;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowBounds {
    pub x: Option<i32>,
    pub y: Option<i32>,
    pub width: u32,
    pub height: u32,
    pub maximized: bool,
}

impl Default for WindowBounds {
    fn default() -> Self {
        Self { x: None, y: None, width: 1360, height: 900, maximized: false }
    }
}

pub struct Storage {
    path: PathBuf,
}

impl Storage {
    /// Opens the store in `dir`. On first run it takes the Electron build's file, if there is one.
    pub fn open(dir: &Path, legacy: Option<PathBuf>) -> Self {
        let _ = fs::create_dir_all(dir);
        let path = dir.join("focusflow.json");
        if let Some(old) = legacy.filter(|old| !path.exists() && old.exists()) {
            let _ = fs::copy(old, &path);
        }
        Self { path }
    }

    fn read(&self) -> Value {
        let Ok(text) = fs::read_to_string(&self.path) else { return json!({}) };
        match serde_json::from_str::<Value>(&text) {
            Ok(value) => value,
            Err(error) => {
                // Keep what could not be read before it is replaced by safe values.
                eprintln!("Ошибка чтения хранилища, создаётся резервная копия: {error}");
                let backup = self.path.with_extension(format!("json.backup-{}", now_ms()));
                let _ = fs::copy(&self.path, backup);
                json!({})
            }
        }
    }

    pub fn load(&self) -> AppData {
        restore_data(self.read().get("state").unwrap_or(&Value::Null), now_ms())
    }

    pub fn load_window(&self) -> WindowBounds {
        self.read().get("window").and_then(|w| serde_json::from_value(w.clone()).ok()).unwrap_or_default()
    }

    fn write(&self, state: Option<&AppData>, window: Option<&WindowBounds>) {
        let mut root = self.read();
        if !root.is_object() {
            root = json!({});
        }
        if let Some(state) = state {
            root["state"] = serde_json::to_value(state).unwrap_or(Value::Null);
        }
        if let Some(window) = window {
            root["window"] = serde_json::to_value(window).unwrap_or(Value::Null);
        }
        // Written beside the file and renamed over it: a crash never leaves half a file.
        let tmp = self.path.with_extension("json.tmp");
        let result = fs::File::create(&tmp)
            .and_then(|mut file| {
                file.write_all(serde_json::to_string_pretty(&root).unwrap_or_default().as_bytes())?;
                file.sync_all()
            })
            .and_then(|_| fs::rename(&tmp, &self.path));
        if let Err(error) = result {
            eprintln!("Не удалось сохранить данные: {error}");
        }
    }

    pub fn save(&self, state: &AppData) {
        self.write(Some(state), None);
    }

    pub fn save_window(&self, window: &WindowBounds) {
        self.write(None, Some(window));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::validation::default_data;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("focusflow-test-{name}-{}", now_ms()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn saves_and_restores_state_and_window() {
        let dir = temp_dir("roundtrip");
        let storage = Storage::open(&dir, None);
        let mut data = default_data(now_ms());
        data.settings.pomodoro.focus_minutes = 40;
        storage.save(&data);
        let bounds = WindowBounds { x: Some(10), y: Some(20), width: 1000, height: 700, maximized: true };
        storage.save_window(&bounds);
        assert_eq!(storage.load().settings.pomodoro.focus_minutes, 40);
        assert_eq!(storage.load_window(), bounds);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn backs_up_corrupt_json_and_starts_safely() {
        let dir = temp_dir("corrupt");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("focusflow.json"), "{ broken").unwrap();
        let storage = Storage::open(&dir, None);
        assert_eq!(storage.load().schema_version, 1);
        let backups = fs::read_dir(&dir)
            .unwrap()
            .filter(|e| e.as_ref().unwrap().file_name().to_string_lossy().contains("backup"))
            .count();
        assert_eq!(backups, 1);
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn takes_over_the_electron_file_once() {
        let dir = temp_dir("legacy");
        let old_dir = temp_dir("legacy-old");
        fs::create_dir_all(&old_dir).unwrap();
        let mut data = default_data(now_ms());
        data.settings.pomodoro.cycles = 7;
        let old = old_dir.join("focusflow.json");
        fs::write(&old, json!({ "state": data }).to_string()).unwrap();
        let storage = Storage::open(&dir, Some(old));
        assert_eq!(storage.load().settings.pomodoro.cycles, 7);
        let _ = fs::remove_dir_all(dir);
        let _ = fs::remove_dir_all(old_dir);
    }
}
