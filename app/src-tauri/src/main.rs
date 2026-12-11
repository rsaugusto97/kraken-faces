//! Drip: a tray app that is Drip's home on your PC.
//!
//! - Serves the faces and a WebSocket hub on 127.0.0.1:3747 (hub.rs). Point NZXT CAM's
//!   Web Integration at http://127.0.0.1:3747/ and the cooler joins in.
//! - Shows Drip's world (desk.html) behind your desktop icons (wallpaper.rs). That page
//!   also runs Drip's brain.
//! - Tells the brain about the PC every second: idle time, locked, full screen,
//!   presenting, desktop showing (sensors.rs).
//! - Tray menu and Ctrl+Alt+W for "I drank water".

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod hub;
#[cfg(windows)]
mod pointer;
mod sensors;
#[cfg(windows)]
mod wallpaper;

use std::path::PathBuf;
use std::time::Duration;

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, RunEvent, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use hub::{Hub, PORT};

// WebView2 needs the same arguments for every window. Keep Drip's brain running at
// full speed behind other windows.
#[cfg(windows)]
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";

fn page(path: &str) -> WebviewUrl {
    WebviewUrl::External(format!("http://127.0.0.1:{PORT}/{path}").parse().expect("valid url"))
}

fn builder<'a>(app: &'a AppHandle, label: &'a str, path: &str) -> WebviewWindowBuilder<'a, tauri::Wry, AppHandle> {
    let b = WebviewWindowBuilder::new(app, label, page(path));
    #[cfg(windows)]
    let b = b.additional_browser_args(BROWSER_ARGS);
    b
}

/// The web files: bundled next to the app, or the repository when running from source.
fn web_root(app: &AppHandle) -> PathBuf {
    if let Ok(dir) = app.path().resource_dir() {
        let web = dir.join("web");
        if web.join("index.html").exists() {
            return web;
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..").join("..")
}

// ---- preferences kept by the app itself ----

fn prefs_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("drip.json"))
}

fn wallpaper_mode(app: &AppHandle) -> bool {
    prefs_path(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
        .and_then(|v| v.get("wallpaper").and_then(|b| b.as_bool()))
        .unwrap_or(true)
}

fn set_wallpaper_mode(app: &AppHandle, on: bool) {
    if let Some(p) = prefs_path(app) {
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(p, serde_json::json!({ "wallpaper": on }).to_string());
    }
}

// ---- windows ----

/// Drip's world: behind the desktop icons, or (if that's off) a normal window.
fn open_desk(app: &AppHandle) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window("desk") {
        w.destroy()?;
    }
    let as_wallpaper = wallpaper_mode(app);
    let monitor = app.primary_monitor()?;
    let (pos, size) = match &monitor {
        Some(m) => (*m.position(), *m.size()),
        None => (PhysicalPosition::new(0, 0), PhysicalSize::new(1920, 1080)),
    };
    let win = builder(app, "desk", "desk.html")
        .title("Drip")
        .decorations(!as_wallpaper)
        .shadow(!as_wallpaper)
        .skip_taskbar(as_wallpaper)
        .resizable(!as_wallpaper)
        .focused(false)
        .visible(false)
        .build()?;
    if as_wallpaper {
        win.set_position(pos)?;
        win.set_size(size)?;
        #[cfg(windows)]
        {
            let hwnd = win.hwnd()?;
            let ok = wallpaper::attach(windows::Win32::Foundation::HWND(hwnd.0 as _), pos.x, pos.y, size.width as i32, size.height as i32);
            if !ok {
                eprintln!("drip: couldn't get behind the desktop icons; showing a window instead");
            }
            pointer::set_wallpaper(ok, pos.x, pos.y);
        }
    } else {
        #[cfg(windows)]
        pointer::set_wallpaper(false, 0, 0);
        win.set_size(PhysicalSize::new(size.width * 2 / 3, size.height * 2 / 3))?;
        win.center()?;
    }
    win.show()?;
    Ok(())
}

fn open_memory(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("memory") {
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let _ = builder(app, "memory", "memory.html").title("What Drip remembers").inner_size(1180.0, 900.0).center().build();
}

/// Point NZXT CAM's Web Integration at the page this app serves, through CAM's own link
/// (the same thing as typing the URL into CAM, without the typing). CAM opens and asks.
fn link_cooler() {
    #[cfg(windows)]
    unsafe {
        use windows::core::{w, HSTRING};
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        // CAM only takes https, so it loads the bridge page on GitHub Pages, which hands the
        // cooler over to this app's own page as soon as the app answers
        let url = "nzxt-cam://action/load-web-integration?url=https%3A%2F%2Frsaugusto97.github.io%2Fkraken-faces%2Fdrip.html".to_string();
        let _ = ShellExecuteW(None, w!("open"), &HSTRING::from(url), None, None, SW_SHOWNORMAL);
    }
}

fn open_test(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("test") {
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let _ = builder(app, "test", "test.html").title("Test Drip").inner_size(820.0, 900.0).center().build();
}

fn open_settings(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let _ = builder(app, "settings", "?app=1").title("Drip settings").inner_size(1180.0, 860.0).center().build();
}

/// Wait for the local server, then open Drip's world.
fn when_server_ready(app: AppHandle) {
    std::thread::spawn(move || {
        for _ in 0..100 {
            if std::net::TcpStream::connect(("127.0.0.1", PORT)).is_ok() {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            if let Err(e) = open_desk(&handle) {
                eprintln!("drip: couldn't open the desktop: {e}");
            }
        });
    });
}

fn send(app: &AppHandle, what: &str) {
    app.state::<Hub>().publish(serde_json::json!({ "t": "do", "what": what }).to_string());
}

/// "Drip is on your desktop: watering the garden"
fn status_text(world: &serde_json::Value) -> String {
    let where_ = world.get("where").and_then(|v| v.as_str()).unwrap_or("desk");
    let act = world.get("activity").and_then(|a| a.get("text")).and_then(|v| v.as_str());
    let glasses = world.get("care").and_then(|c| c.get("glasses")).and_then(|v| v.as_u64()).unwrap_or(0);
    let goal = world.get("care").and_then(|c| c.get("goal")).and_then(|v| v.as_u64()).unwrap_or(8);
    let place = if where_ == "cooler" {
        "Drip is on your cooler".to_string()
    } else {
        match act {
            Some(a) => format!("Drip: {}", a.to_lowercase()),
            None => "Drip is on your desktop".to_string(),
        }
    };
    let cooler = if world.get("cooler").and_then(|v| v.as_bool()).unwrap_or(false) { "cooler linked" } else { "cooler not linked" };
    format!("{place} · water {glasses}/{goal} · {cooler}")
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| open_settings(app)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--autostart"])))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        send(app, "water");
                    }
                })
                .build(),
        )
        .setup(|app| {
            let handle = app.handle().clone();
            let hub = Hub::new();
            app.manage(hub.clone());
            if let Ok(dir) = handle.path().app_data_dir() {
                let _ = hub::MEMORY_FILE.set(dir.join("memory.json"));
            }
            tauri::async_runtime::spawn(hub::serve(hub.clone(), web_root(&handle)));
            sensors::spawn(hub.clone());
            #[cfg(windows)]
            pointer::spawn(hub.clone());

            // ---- tray ----
            let status = MenuItem::with_id(app, "status", "Drip is waking up…", false, None::<&str>)?;
            let water = MenuItem::with_id(app, "water", "I drank water", true, Some("Ctrl+Alt+W"))?;
            let call = MenuItem::with_id(app, "call", "Call Drip to the desktop", true, None::<&str>)?;
            let home = MenuItem::with_id(app, "home", "Send Drip to the cooler", true, None::<&str>)?;
            let peek = MenuItem::with_id(app, "weather", "Peek at the weather", true, None::<&str>)?;
            let wallpaper = CheckMenuItem::with_id(app, "wallpaper", "Show his world as the wallpaper", true, wallpaper_mode(&handle), None::<&str>)?;
            let settings = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
            let memory = MenuItem::with_id(app, "memory", "What Drip remembers…", true, None::<&str>)?;
            let test = MenuItem::with_id(app, "test", "Test Drip…", true, None::<&str>)?;
            let link = MenuItem::with_id(app, "link", "Link the cooler screen (opens NZXT CAM)…", true, None::<&str>)?;
            let autostart = CheckMenuItem::with_id(app, "autostart", "Start with Windows", true, handle.autolaunch().is_enabled().unwrap_or(false), None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Drip", true, None::<&str>)?;
            let sep = || PredefinedMenuItem::separator(app);
            let menu = Menu::with_items(app, &[&status, &sep()?, &water, &peek, &call, &home, &sep()?, &wallpaper, &link, &memory, &settings, &test, &autostart, &sep()?, &quit])?;
            let tray = TrayIconBuilder::with_id("drip")
                .icon(app.default_window_icon().cloned().expect("app icon"))
                .tooltip("Drip")
                .menu(&menu)
                .show_menu_on_left_click(true)
                .on_menu_event(move |app, event| match event.id().as_ref() {
                    "water" => send(app, "water"),
                    "call" => send(app, "call"),
                    "home" => send(app, "home"),
                    "weather" => send(app, "weather"),
                    "settings" => open_settings(app),
                    "memory" => open_memory(app),
                    "test" => open_test(app),
                    "link" => link_cooler(),
                    "wallpaper" => {
                        let on = !wallpaper_mode(app);
                        set_wallpaper_mode(app, on);
                        let _ = open_desk(app);
                    }
                    "autostart" => {
                        let al = app.autolaunch();
                        let _ = if al.is_enabled().unwrap_or(false) { al.disable() } else { al.enable() };
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            // Keep the tray's status line in step with Drip.
            let mut rx = hub.subscribe();
            tauri::async_runtime::spawn(async move {
                let mut last = String::new();
                while let Ok((_, msg)) = rx.recv().await {
                    let t = hub::msg_type(&msg);
                    #[cfg(windows)]
                    if t.as_deref() == Some("grab") {
                        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&msg) {
                            pointer::set_grabs(&v);
                        }
                        continue;
                    }
                    if t.as_deref() != Some("world") {
                        continue;
                    }
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&msg) {
                        let text = status_text(&v);
                        if text != last {
                            let _ = status.set_text(&text);
                            let _ = tray.set_tooltip(Some(&text));
                            last = text;
                        }
                    }
                }
            });

            app.global_shortcut().register(Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyW))?;
            when_server_ready(handle);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Drip");

    // Drip lives in the tray: closing windows doesn't quit.
    app.run(|_app, event| {
        if let RunEvent::ExitRequested { api, code, .. } = event {
            if code.is_none() {
                api.prevent_exit();
            }
        }
    });
}
