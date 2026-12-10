//! What Drip's brain needs to know about the PC, once a second:
//! - idle: seconds since the last keyboard or mouse input (GetLastInputInfo)
//! - state: "away" (locked or screensaver), "fullscreen" (a game or full-screen app),
//!   "presenting", or "ok" (SHQueryUserNotificationState)
//! - desktop: the desktop itself is in front (the foreground window is Progman/WorkerW)
//! - cpu, ram: percent busy / in use

use std::time::Duration;

use sysinfo::System;

use crate::hub::Hub;

pub struct Reading {
    pub idle: u64,
    pub state: &'static str,
    pub desktop: bool,
}

#[cfg(windows)]
pub fn read() -> Reading {
    use windows::Win32::System::SystemInformation::GetTickCount;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_APP, QUNS_BUSY, QUNS_NOT_PRESENT, QUNS_PRESENTATION_MODE,
        QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetClassNameW, GetForegroundWindow};

    let idle = unsafe {
        let mut lii = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        if GetLastInputInfo(&mut lii).as_bool() {
            (GetTickCount().wrapping_sub(lii.dwTime) / 1000) as u64
        } else {
            0
        }
    };
    let state = match unsafe { SHQueryUserNotificationState() } {
        Ok(s) if s == QUNS_NOT_PRESENT => "away",
        Ok(s) if s == QUNS_BUSY || s == QUNS_RUNNING_D3D_FULL_SCREEN || s == QUNS_APP => "fullscreen",
        Ok(s) if s == QUNS_PRESENTATION_MODE => "presenting",
        _ => "ok",
    };
    let desktop = unsafe {
        let fg = GetForegroundWindow();
        let mut buf = [0u16; 64];
        let n = GetClassNameW(fg, &mut buf);
        let class = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
        class == "Progman" || class == "WorkerW"
    };
    Reading { idle, state, desktop }
}

#[cfg(not(windows))]
pub fn read() -> Reading {
    Reading { idle: 0, state: "ok", desktop: false }
}

/// Publish a `sys` message every second.
pub fn spawn(hub: Hub) {
    std::thread::spawn(move || {
        let mut sys = System::new();
        loop {
            sys.refresh_cpu_usage();
            sys.refresh_memory();
            let r = read();
            let ram = if sys.total_memory() > 0 {
                sys.used_memory() as f64 * 100.0 / sys.total_memory() as f64
            } else {
                0.0
            };
            let msg = serde_json::json!({
                "t": "sys",
                "idle": r.idle,
                "state": r.state,
                "desktop": r.desktop,
                "cpu": sys.global_cpu_usage().round(),
                "ram": ram.round(),
            });
            hub.publish(msg.to_string());
            std::thread::sleep(Duration::from_secs(1));
        }
    });
}
