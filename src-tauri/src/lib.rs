//! FocusFlow's desktop shell in Rust (Tauri 2). It owns the state: the timer runs here by
//! absolute deadlines, every change is validated and saved here, and the UI (React, Liquid
//! Glass) only shows it and sends actions through four typed commands.

mod engine;
mod logic;
mod model;
mod storage;
mod time;
mod validation;

#[cfg(test)]
mod tests;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use base64::Engine as _;
use serde_json::Value;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, RunEvent, State, WebviewWindow, WindowEvent,
    Wry,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt as _};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;

use crate::engine::{reduce, tick};
use crate::logic::remaining_time;
use crate::model::{AppData, AppEvent, Mode};
use crate::storage::{Storage, WindowBounds};
use crate::time::{format_time, now_ms};
use crate::validation::parse_action;

const MAIN: &str = "main";
const MAX_BACKGROUND: u64 = 12 * 1024 * 1024;

struct TrayItems {
    toggle: MenuItem<Wry>,
    remaining: MenuItem<Wry>,
    label: String,
}

struct Core {
    data: AppData,
    storage: Storage,
    tray: Option<TrayItems>,
    quitting: bool,
    /// When the window last moved or resized: its bounds are saved once it settles.
    bounds_changed: Option<Instant>,
}

type Shared = Arc<Mutex<Core>>;

fn main_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(MAIN)
}

fn show(app: &AppHandle, settings: bool) {
    if let Some(window) = main_window(app) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        if settings {
            let _ = app.emit("focusflow:navigate", "settings");
        }
    }
}

fn notify(app: &AppHandle, core: &Core, event: &AppEvent) {
    if core.data.settings.notifications.enabled {
        let _ = app.notification().builder().title(&event.title).body(&event.body).show();
    }
    let _ = app.emit("focusflow:event", event);
}

fn update_tray(app: &AppHandle, core: &mut Core) {
    let data = &core.data;
    let time = format_time(remaining_time(&data.timer, now_ms()));
    let label = format!("{:?}:{}:{}", data.timer.mode, data.timer.running, time);
    let Some(items) = core.tray.as_mut() else { return };
    if items.label == label {
        return;
    }
    items.label = label;
    let phase = if data.timer.mode == Mode::Focus { "Фокус" } else { "Отдых" };
    let toggle = if data.timer.running {
        "Приостановить Pomodoro"
    } else {
        "Запустить Pomodoro"
    };
    let _ = items.toggle.set_text(toggle);
    let _ = items.remaining.set_text(format!("Осталось {time}"));
    if let Some(tray) = app.tray_by_id(MAIN) {
        let _ = tray.set_tooltip(Some(format!("FocusFlow · {phase} · {time}")));
    }
}

/// Moves time forward: finished phases, due reminders, a new day. Saves and tells the UI.
fn advance(app: &AppHandle, core: &mut Core) {
    let result = tick(&core.data, now_ms());
    if result.changed {
        core.data = result.data;
        core.storage.save(&core.data);
        let _ = app.emit("focusflow:state", &core.data);
    }
    for event in &result.events {
        notify(app, core, event);
    }
    update_tray(app, core);
}

fn apply_app_settings(app: &AppHandle, before: &AppData, after: &AppData) {
    let (old, new) = (&before.settings.app, &after.settings.app);
    if old.always_on_top != new.always_on_top {
        if let Some(window) = main_window(app) {
            let _ = window.set_always_on_top(new.always_on_top);
        }
    }
    // Login items only make sense for an installed build.
    if old.auto_launch != new.auto_launch && !cfg!(debug_assertions) {
        let launcher = app.autolaunch();
        let _ = if new.auto_launch { launcher.enable() } else { launcher.disable() };
    }
}

fn dispatch_action(app: &AppHandle, core: &mut Core, action: crate::model::Action) -> AppData {
    advance(app, core);
    let before = core.data.clone();
    core.data = reduce(&core.data, action, now_ms());
    core.storage.save(&core.data);
    apply_app_settings(app, &before, &core.data);
    let _ = app.emit("focusflow:state", &core.data);
    update_tray(app, core);
    core.data.clone()
}

#[tauri::command]
fn load(app: AppHandle, core: State<'_, Shared>) -> AppData {
    let mut core = core.lock().expect("state lock");
    advance(&app, &mut core);
    core.data.clone()
}

#[tauri::command]
fn dispatch(app: AppHandle, core: State<'_, Shared>, action: Value) -> Result<AppData, String> {
    let action = parse_action(&action).ok_or("Некорректное действие")?;
    let mut core = core.lock().expect("state lock");
    Ok(dispatch_action(&app, &mut core, action))
}

#[tauri::command]
fn window_action(window: WebviewWindow, action: String) -> Result<(), String> {
    match action.as_str() {
        "minimize" => window.minimize(),
        "maximize" if window.is_maximized().unwrap_or(false) => window.unmaximize(),
        "maximize" => window.maximize(),
        "close" => window.close(),
        _ => return Err("Некорректное действие окна".into()),
    }
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_background(app: AppHandle) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Выберите фон для FocusFlow")
        .add_filter("Изображения", &["png", "jpg", "jpeg", "webp"])
        .blocking_pick_file();
    let Some(path) = picked.and_then(|p| p.into_path().ok()) else { return Ok(None) };
    let extension = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    let mime = match extension.as_str() {
        "png" => "png",
        "webp" => "webp",
        "jpg" | "jpeg" => "jpeg",
        _ => return Err("Выберите PNG, JPG или WebP".into()),
    };
    let size = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    if size > MAX_BACKGROUND {
        return Err("Изображение должно быть меньше 12 МБ".into());
    }
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(Some(format!("data:image/{mime};base64,{encoded}")))
}

fn build_tray(app: &AppHandle) -> tauri::Result<TrayItems> {
    let open = MenuItem::with_id(app, "open", "Открыть FocusFlow", true, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", "Запустить Pomodoro", true, None::<&str>)?;
    let remaining = MenuItem::with_id(app, "remaining", "Осталось 25:00", false, None::<&str>)?;
    let drink = MenuItem::with_id(app, "drink", "Вода выпита", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Настройки", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &open,
            &PredefinedMenuItem::separator(app)?,
            &toggle,
            &remaining,
            &drink,
            &PredefinedMenuItem::separator(app)?,
            &settings,
            &quit,
        ],
    )?;
    let mut builder = TrayIconBuilder::with_id(MAIN)
        .tooltip("FocusFlow")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let shared = app.state::<Shared>().inner().clone();
            match event.id.as_ref() {
                "open" => show(app, false),
                "settings" => show(app, true),
                "toggle" | "drink" => {
                    let action = if event.id.as_ref() == "toggle" {
                        crate::model::Action::TimerToggle
                    } else {
                        crate::model::Action::HydrationDrink
                    };
                    let mut core = shared.lock().expect("state lock");
                    dispatch_action(app, &mut core, action);
                }
                "quit" => {
                    shared.lock().expect("state lock").quitting = true;
                    app.exit(0);
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            }
            | TrayIconEvent::DoubleClick { button: MouseButton::Left, .. } = event
            {
                show(tray.app_handle(), false);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(TrayItems { toggle, remaining, label: String::new() })
}

fn current_bounds(window: &WebviewWindow, previous: WindowBounds) -> WindowBounds {
    let maximized = window.is_maximized().unwrap_or(false);
    if maximized || window.is_minimized().unwrap_or(false) {
        // Keep the restored size and place; remember only that it was maximized.
        return WindowBounds { maximized, ..previous };
    }
    let scale = window.scale_factor().unwrap_or(1.0);
    let size = window.inner_size().map(|s| s.to_logical::<f64>(scale)).ok();
    let place = window.outer_position().map(|p| p.to_logical::<f64>(scale)).ok();
    WindowBounds {
        x: place.map(|p| p.x.round() as i32),
        y: place.map(|p| p.y.round() as i32),
        width: size.map_or(previous.width, |s| s.width.round() as u32),
        height: size.map_or(previous.height, |s| s.height.round() as u32),
        maximized: false,
    }
}

fn save_bounds(window: &WebviewWindow, core: &mut Core) {
    let bounds = current_bounds(window, core.storage.load_window());
    core.storage.save_window(&bounds);
    core.bounds_changed = None;
}

/// Puts the window where it was, if that place is still on a screen.
fn restore_window(window: &WebviewWindow, core: &Core) {
    let bounds = core.storage.load_window();
    let width = f64::from(bounds.width.clamp(920, 2560));
    let height = f64::from(bounds.height.clamp(680, 1600));
    let _ = window.set_size(LogicalSize::new(width, height));
    if let (Some(x), Some(y)) = (bounds.x, bounds.y) {
        let on_screen = window.available_monitors().unwrap_or_default().iter().any(|m| {
            let scale = m.scale_factor();
            let at = m.position().to_logical::<f64>(scale);
            let size = m.size().to_logical::<f64>(scale);
            let (x, y) = (f64::from(x), f64::from(y));
            x + 100.0 > at.x && x < at.x + size.width - 100.0 && y >= at.y && y < at.y + size.height - 100.0
        });
        if on_screen {
            let _ = window.set_position(LogicalPosition::new(f64::from(x), f64::from(y)));
        }
    }
    if bounds.maximized {
        let _ = window.maximize();
    }
    let _ = window.set_always_on_top(core.data.settings.app.always_on_top);
}

fn data_dir(app: &AppHandle) -> (PathBuf, Option<PathBuf>) {
    if let Ok(dir) = std::env::var("FOCUSFLOW_DATA_DIR") {
        return (PathBuf::from(dir), None);
    }
    let dir = app.path().app_data_dir().unwrap_or_else(|_| PathBuf::from("."));
    // The Electron build kept its file in %APPDATA%/focusflow.
    let legacy = app.path().data_dir().ok().map(|d| d.join("focusflow").join("focusflow.json"));
    (dir, legacy)
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show(app, false)))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .invoke_handler(tauri::generate_handler![load, dispatch, window_action, pick_background])
        .setup(|app| {
            let handle = app.handle().clone();
            let (dir, legacy) = data_dir(&handle);
            let storage = Storage::open(&dir, legacy);
            let data = storage.load();
            let shared: Shared = Arc::new(Mutex::new(Core {
                data,
                storage,
                tray: None,
                quitting: false,
                bounds_changed: None,
            }));
            app.manage(shared.clone());
            let tray = build_tray(&handle)?;
            {
                let mut core = shared.lock().expect("state lock");
                core.tray = Some(tray);
                if let Some(window) = main_window(&handle) {
                    restore_window(&window, &core);
                    if std::env::var("FOCUSFLOW_TEST_MODE").as_deref() != Ok("1") {
                        let _ = window.show();
                    }
                }
                advance(&handle, &mut core);
            }
            // The clock: every half second (after sleep the absolute deadlines catch up). The work
            // runs on the main thread, as commands, menus and window events do: the state, the
            // window and the tray are only ever touched from one thread, so nothing can deadlock.
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_millis(500));
                let (app, shared) = (handle.clone(), shared.clone());
                let sent = handle.run_on_main_thread(move || {
                    let Ok(mut core) = shared.try_lock() else { return };
                    advance(&app, &mut core);
                    if core.bounds_changed.is_some_and(|at| at.elapsed() > Duration::from_millis(350)) {
                        if let Some(window) = main_window(&app) {
                            save_bounds(&window, &mut core);
                        }
                    }
                });
                if sent.is_err() {
                    break;
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            let app = window.app_handle();
            let Some(webview) = main_window(app) else { return };
            let shared = app.state::<Shared>().inner().clone();
            // A window call made while the state is held (always on top, hide) can raise an event
            // right here on the same thread: that event is skipped instead of waiting on itself.
            let Ok(mut core) = shared.try_lock() else { return };
            match event {
                WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
                    core.bounds_changed = Some(Instant::now());
                    if core.data.settings.app.minimize_to_tray && webview.is_minimized().unwrap_or(false) {
                        let _ = webview.hide();
                    }
                }
                WindowEvent::CloseRequested { api, .. } => {
                    save_bounds(&webview, &mut core);
                    core.storage.save(&core.data);
                    if !core.quitting && core.data.settings.app.close_to_tray {
                        api.prevent_close();
                        let _ = webview.hide();
                    } else {
                        core.quitting = true;
                    }
                }
                _ => {}
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building FocusFlow");

    app.run(|app, event| {
        if let RunEvent::ExitRequested { .. } | RunEvent::Exit = event {
            if let Some(shared) = app.try_state::<Shared>() {
                if let Ok(core) = shared.lock() {
                    core.storage.save(&core.data);
                }
            }
        }
    });
}
