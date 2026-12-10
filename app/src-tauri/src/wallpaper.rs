//! Put a window behind the desktop icons, like Lively Wallpaper does.
//!
//! Sending Progman the undocumented 0x052C message makes Explorer create a WorkerW
//! window between the wallpaper and the icons. Before Windows 11 24H2 that WorkerW is
//! a top-level window right after the one holding the icons (SHELLDLL_DefView), and we
//! become its child. From 24H2 the WorkerW and the icons are both children of Progman,
//! so we become a child of Progman, slotted in just behind the icons.

use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::{HWND, LPARAM, POINT, WPARAM};
use windows::Win32::Graphics::Gdi::MapWindowPoints;
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, FindWindowExW, FindWindowW, GetWindowLongPtrW, SendMessageTimeoutW, SetParent,
    SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, GWL_STYLE, SMTO_NORMAL, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_SHOWWINDOW,
    WS_CHILD, WS_CLIPCHILDREN, WS_CLIPSIBLINGS, WS_EX_NOACTIVATE, WS_VISIBLE,
};

unsafe extern "system" fn find_worker(top: HWND, out: LPARAM) -> windows::core::BOOL {
    if FindWindowExW(Some(top), None, w!("SHELLDLL_DefView"), PCWSTR::null()).is_ok() {
        if let Ok(worker) = FindWindowExW(None, Some(top), w!("WorkerW"), PCWSTR::null()) {
            *(out.0 as *mut HWND) = worker;
        }
    }
    true.into()
}

/// Attach `hwnd` behind the icons, covering the screen rect (x, y, w, h). Returns false
/// if Explorer's windows couldn't be found (then the window just stays a normal one).
pub fn attach(hwnd: HWND, x: i32, y: i32, w: i32, h: i32) -> bool {
    unsafe {
        let Ok(progman) = FindWindowW(w!("Progman"), PCWSTR::null()) else { return false };
        let mut result = 0usize;
        SendMessageTimeoutW(progman, 0x052C, WPARAM(0xD), LPARAM(0x1), SMTO_NORMAL, 1000, Some(&mut result));

        // Before 24H2: a top-level WorkerW after the icons' window.
        let mut worker = HWND::default();
        let _ = EnumWindows(Some(find_worker), LPARAM(&mut worker as *mut HWND as isize));
        let (parent, insert_after) = if !worker.is_invalid() {
            (worker, None)
        } else {
            // 24H2 and later: everything lives under Progman.
            let icons = FindWindowExW(Some(progman), None, w!("SHELLDLL_DefView"), PCWSTR::null()).ok();
            (progman, icons)
        };

        // A plain child window: no caption, border or (invisible) resize frame, which
        // otherwise eats a few pixels at the screen's edges.
        let _ = GetWindowLongPtrW(hwnd, GWL_STYLE);
        SetWindowLongPtrW(hwnd, GWL_STYLE, (WS_CHILD.0 | WS_VISIBLE.0 | WS_CLIPCHILDREN.0 | WS_CLIPSIBLINGS.0) as isize);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, WS_EX_NOACTIVATE.0 as isize);
        if SetParent(hwnd, Some(parent)).is_err() {
            return false;
        }
        // Screen coordinates -> the parent's.
        let mut pt = [POINT { x, y }];
        MapWindowPoints(None, Some(parent), &mut pt);
        let _ = SetWindowPos(hwnd, insert_after, pt[0].x, pt[0].y, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_FRAMECHANGED);
        true
    }
}
