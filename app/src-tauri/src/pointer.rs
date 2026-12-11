//! Lets you touch Drip's world behind the desktop icons.
//!
//! Windows sends the mouse to the icons' window, never to a wallpaper behind it, so a
//! low-level mouse hook watches the mouse (it never reads the keyboard). When the
//! pointer is over the bare desktop (the root window under it is Progman or WorkerW),
//! its position and presses go to the desktop page through the hub as
//! `{"t":"mouse","k":"move|down|up|leave","x":..,"y":..}` in physical pixels from the
//! monitor's top-left. Nothing is saved, and nothing leaves the PC.
//!
//! The page tells us where its touchable things are (Drip, his clam, the board) with
//! `{"t":"grab","r":[[x,y,w,h],...]}`. A press on one of them is kept from Explorer, so
//! picking Drip up doesn't also draw Explorer's selection box; every other press goes
//! on to the icons as usual.

use std::sync::atomic::{AtomicBool, AtomicI32, AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GetAncestor, GetClassNameW, GetMessageW, SetWindowsHookExW, WindowFromPoint, GA_ROOT, MSG,
    MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MOUSEMOVE,
};

use crate::hub::Hub;

static HUB: OnceLock<Hub> = OnceLock::new();
/// On only while the world is the wallpaper (in a window the page gets the mouse itself).
static ENABLED: AtomicBool = AtomicBool::new(false);
static ORIGIN_X: AtomicI32 = AtomicI32::new(0);
static ORIGIN_Y: AtomicI32 = AtomicI32::new(0);
static HOLDING: AtomicBool = AtomicBool::new(false);
static ON_DESK: AtomicBool = AtomicBool::new(false);
static LAST_MOVE: AtomicU64 = AtomicU64::new(0);
static GRABS: Mutex<Vec<[i32; 4]>> = Mutex::new(Vec::new());

/// Where the wallpaper window starts on screen; turns the hook on or off.
pub fn set_wallpaper(on: bool, x: i32, y: i32) {
    ORIGIN_X.store(x, Ordering::Relaxed);
    ORIGIN_Y.store(y, Ordering::Relaxed);
    ENABLED.store(on, Ordering::Relaxed);
}

/// A `{"t":"grab"}` message from the page.
pub fn set_grabs(v: &serde_json::Value) {
    let Some(list) = v.get("r").and_then(|r| r.as_array()) else { return };
    let rects: Vec<[i32; 4]> = list
        .iter()
        .filter_map(|r| {
            let a = r.as_array()?;
            if a.len() != 4 {
                return None;
            }
            let n = |i: usize| a[i].as_f64().map(|f| f as i32);
            Some([n(0)?, n(1)?, n(2)?, n(3)?])
        })
        .take(16)
        .collect();
    if let Ok(mut g) = GRABS.lock() {
        *g = rects;
    }
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn send(kind: &str, x: i32, y: i32) {
    if let Some(hub) = HUB.get() {
        hub.publish_quiet(format!(r#"{{"t":"mouse","k":"{kind}","x":{x},"y":{y}}}"#));
    }
}

fn in_grab(x: i32, y: i32) -> bool {
    GRABS
        .lock()
        .map(|g| g.iter().any(|r| x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]))
        .unwrap_or(false)
}

/// Is the pointer over the bare desktop (the icons' window or the wallpaper), not a window?
unsafe fn over_desktop(pt: POINT) -> bool {
    let hwnd = WindowFromPoint(pt);
    if hwnd.is_invalid() {
        return false;
    }
    let root: HWND = GetAncestor(hwnd, GA_ROOT);
    let mut buf = [0u16; 32];
    let n = GetClassNameW(root, &mut buf);
    let class = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
    class == "Progman" || class == "WorkerW"
}

unsafe extern "system" fn hook(code: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if code >= 0 && ENABLED.load(Ordering::Relaxed) {
        let info = &*(lp.0 as *const MSLLHOOKSTRUCT);
        let msg = wp.0 as u32;
        if msg == WM_MOUSEMOVE || msg == WM_LBUTTONDOWN || msg == WM_LBUTTONUP {
            let holding = HOLDING.load(Ordering::Relaxed);
            let x = info.pt.x - ORIGIN_X.load(Ordering::Relaxed);
            let y = info.pt.y - ORIGIN_Y.load(Ordering::Relaxed);
            let desk = holding || over_desktop(info.pt);
            if desk {
                ON_DESK.store(true, Ordering::Relaxed);
                match msg {
                    WM_MOUSEMOVE => {
                        // about 60 a second is plenty
                        let t = now_ms();
                        if t.saturating_sub(LAST_MOVE.load(Ordering::Relaxed)) >= 15 {
                            LAST_MOVE.store(t, Ordering::Relaxed);
                            send("move", x, y);
                        }
                    }
                    WM_LBUTTONDOWN => {
                        send("down", x, y);
                        if in_grab(x, y) {
                            HOLDING.store(true, Ordering::Relaxed);
                            return LRESULT(1); // Drip's, not Explorer's
                        }
                    }
                    _ => {
                        send("up", x, y);
                        if holding {
                            HOLDING.store(false, Ordering::Relaxed);
                            return LRESULT(1);
                        }
                    }
                }
            } else if ON_DESK.swap(false, Ordering::Relaxed) {
                send("leave", x, y);
            }
        }
    }
    CallNextHookEx(None, code, wp, lp)
}

/// Start watching the mouse (on its own thread, which the hook needs a message loop on).
pub fn spawn(hub: Hub) {
    let _ = HUB.set(hub);
    std::thread::spawn(|| unsafe {
        let module = GetModuleHandleW(None).ok();
        let Ok(_hook) = SetWindowsHookExW(WH_MOUSE_LL, Some(hook), module.map(|m| m.into()), 0) else {
            eprintln!("drip: couldn't watch the mouse; his world won't react to clicks");
            return;
        };
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {}
    });
}
