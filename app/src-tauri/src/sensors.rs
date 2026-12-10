//! What Drip's brain needs to know about the PC. Nothing here leaves the PC: the readings
//! go to the hub on 127.0.0.1 and the brain keeps only app names and categories, never titles.
//!
//! `sys`, once a second:
//! - idle: seconds since the last keyboard or mouse input (GetLastInputInfo)
//! - state: "away" (locked or screensaver), "fullscreen" (a game or full-screen app),
//!   "presenting", or "ok" (SHQueryUserNotificationState)
//! - desktop: the desktop itself is in front (the foreground window is Progman/WorkerW)
//! - app, title: the program in front (its .exe name) and its window title
//! - mic, cam: the app using the microphone / camera right now, if any (the privacy
//!   consent store Windows keeps for its own "in use" icons)
//! - cpu, ram, gpu: percent busy / in use (gpu = the 3D engines, from performance counters)
//!
//! `media`, when it changes: what's playing (title, artist, the app) and whether it's playing.
//! `lvl`, ~12 times a second while sound is playing: the output's peak level, 0..1, so Drip
//! can bob to the beat. Only the loudness, never the sound.

use std::time::Duration;

use sysinfo::System;

use crate::hub::Hub;

#[derive(Default)]
pub struct Reading {
    pub idle: u64,
    pub state: &'static str,
    pub desktop: bool,
    pub app: String,
    pub title: String,
    pub mic: Option<String>,
    pub cam: Option<String>,
}

#[cfg(windows)]
mod win {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::{CloseHandle, ERROR_SUCCESS, HWND};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegGetValueW, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, KEY_READ, RRF_RT_REG_QWORD,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowTextW, GetWindowThreadProcessId};

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// The .exe name (lowercase, no path) of the process that owns a window.
    pub fn exe_of(hwnd: HWND) -> String {
        unsafe {
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 {
                return String::new();
            }
            let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return String::new();
            };
            let mut buf = [0u16; 512];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
            let _ = CloseHandle(h);
            if !ok {
                return String::new();
            }
            let path = String::from_utf16_lossy(&buf[..len as usize]);
            path.rsplit(['\\', '/']).next().unwrap_or("").to_lowercase()
        }
    }

    pub fn title_of(hwnd: HWND) -> String {
        let mut buf = [0u16; 256];
        let n = unsafe { GetWindowTextW(hwnd, &mut buf) };
        String::from_utf16_lossy(&buf[..n.max(0) as usize])
    }

    fn qword(key: HKEY, sub: &str, name: &str) -> Option<u64> {
        let sub = wide(sub);
        let name = wide(name);
        let mut v: u64 = 0;
        let mut size = 8u32;
        let r = unsafe {
            RegGetValueW(
                key,
                PCWSTR(sub.as_ptr()),
                PCWSTR(name.as_ptr()),
                RRF_RT_REG_QWORD,
                None,
                Some(&mut v as *mut u64 as *mut _),
                Some(&mut size),
            )
        };
        (r == ERROR_SUCCESS).then_some(v)
    }

    fn subkeys(key: HKEY) -> Vec<String> {
        let mut out = Vec::new();
        for i in 0.. {
            let mut buf = [0u16; 512];
            let mut len = buf.len() as u32;
            let r = unsafe { RegEnumKeyExW(key, i, Some(PWSTR(buf.as_mut_ptr())), &mut len, None, None, None, None) };
            if r != ERROR_SUCCESS {
                break;
            }
            out.push(String::from_utf16_lossy(&buf[..len as usize]));
        }
        out
    }

    /// Who is using the microphone or webcam right now: Windows records a start and stop
    /// time per app; a start with no stop means "in use".
    pub fn device_user(kind: &str) -> Option<String> {
        let base = format!("Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\{kind}");
        let open = |path: &str| -> Option<HKEY> {
            let p = wide(path);
            let mut k = HKEY::default();
            let r = unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, PCWSTR(p.as_ptr()), None, KEY_READ, &mut k) };
            (r == ERROR_SUCCESS).then_some(k)
        };
        let in_use = |k: HKEY, sub: &str| -> bool {
            matches!((qword(k, sub, "LastUsedTimeStart"), qword(k, sub, "LastUsedTimeStop")), (Some(s), Some(0)) if s > 0)
        };
        let root = open(&base)?;
        let mut found = None;
        for sub in subkeys(root) {
            if sub == "NonPackaged" {
                if let Some(np) = open(&format!("{base}\\NonPackaged")) {
                    for app in subkeys(np) {
                        if in_use(np, &app) {
                            // the key is the exe's path with # for \
                            found = Some(app.rsplit('#').next().unwrap_or(&app).to_lowercase());
                        }
                    }
                    unsafe {
                        let _ = RegCloseKey(np);
                    }
                }
            } else if in_use(root, &sub) {
                // a packaged app: "Microsoft.Teams_8wekyb3d8bbwe" -> "microsoft.teams"
                found = Some(sub.split('_').next().unwrap_or(&sub).to_lowercase());
            }
            if found.is_some() {
                break;
            }
        }
        unsafe {
            let _ = RegCloseKey(root);
        }
        found
    }

    /// GPU busy %: the busiest 3D engine across processes, from the "GPU Engine" counters.
    pub struct Gpu {
        query: windows::Win32::System::Performance::PDH_HQUERY,
        counter: windows::Win32::System::Performance::PDH_HCOUNTER,
        ok: bool,
    }

    impl Gpu {
        pub fn new() -> Self {
            use windows::Win32::System::Performance::{PdhAddEnglishCounterW, PdhCollectQueryData, PdhOpenQueryW};
            let mut g = Gpu { query: Default::default(), counter: Default::default(), ok: false };
            unsafe {
                if PdhOpenQueryW(PCWSTR::null(), 0, &mut g.query) != 0 {
                    return g;
                }
                let path = wide("\\GPU Engine(*engtype_3D)\\Utilization Percentage");
                if PdhAddEnglishCounterW(g.query, PCWSTR(path.as_ptr()), 0, &mut g.counter) != 0 {
                    return g;
                }
                PdhCollectQueryData(g.query);
            }
            g.ok = true;
            g
        }

        pub fn read(&mut self) -> f64 {
            use windows::Win32::System::Performance::{
                PdhCollectQueryData, PdhGetFormattedCounterArrayW, PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE,
            };
            if !self.ok {
                return 0.0;
            }
            unsafe {
                if PdhCollectQueryData(self.query) != 0 {
                    return 0.0;
                }
                let mut size = 0u32;
                let mut count = 0u32;
                PdhGetFormattedCounterArrayW(self.counter, PDH_FMT_DOUBLE, &mut size, &mut count, None);
                if size == 0 {
                    return 0.0;
                }
                let n = (size as usize).div_ceil(std::mem::size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>());
                let mut items: Vec<PDH_FMT_COUNTERVALUE_ITEM_W> = vec![Default::default(); n];
                if PdhGetFormattedCounterArrayW(self.counter, PDH_FMT_DOUBLE, &mut size, &mut count, Some(items.as_mut_ptr()))
                    != 0
                {
                    return 0.0;
                }
                // per-process engines add up on the same physical engine; sum them, capped
                let mut sum = 0.0;
                for it in items.iter().take(count as usize) {
                    sum += it.FmtValue.Anonymous.doubleValue;
                }
                sum.clamp(0.0, 100.0)
            }
        }
    }

    /// What's playing, through Windows' media controls (the same info as the volume flyout).
    pub fn now_playing() -> Option<(String, String, String, bool)> {
        use windows::Media::Control::{
            GlobalSystemMediaTransportControlsSessionManager as Manager,
            GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
        };
        let mgr = Manager::RequestAsync().ok()?.get().ok()?;
        let s = mgr.GetCurrentSession().ok()?;
        let props = s.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
        let title = props.Title().map(|h| h.to_string()).unwrap_or_default();
        let artist = props.Artist().map(|h| h.to_string()).unwrap_or_default();
        let app = s.SourceAppUserModelId().map(|h| h.to_string()).unwrap_or_default();
        let playing = s
            .GetPlaybackInfo()
            .and_then(|p| p.PlaybackStatus())
            .map(|st| st == Status::Playing)
            .unwrap_or(false);
        Some((title, artist, app.to_lowercase(), playing))
    }

    /// The speakers' peak level, 0..1.
    pub struct Meter(windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation);

    impl Meter {
        pub fn new() -> Option<Self> {
            use windows::Win32::Media::Audio::{eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
            use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};
            unsafe {
                let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                let dev = en.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
                dev.Activate(CLSCTX_ALL, None).ok().map(Meter)
            }
        }
        pub fn peak(&self) -> Option<f32> {
            unsafe { self.0.GetPeakValue().ok() }
        }
    }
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
    let fg = unsafe { GetForegroundWindow() };
    let desktop = unsafe {
        let mut buf = [0u16; 64];
        let n = GetClassNameW(fg, &mut buf);
        let class = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
        class == "Progman" || class == "WorkerW"
    };
    Reading {
        idle,
        state,
        desktop,
        app: win::exe_of(fg),
        title: win::title_of(fg),
        mic: win::device_user("microphone"),
        cam: win::device_user("webcam"),
    }
}

#[cfg(not(windows))]
pub fn read() -> Reading {
    Reading { state: "ok", ..Default::default() }
}

/// Publish `sys` every second, `media` when it changes, and `lvl` while sound plays.
pub fn spawn(hub: Hub) {
    let h = hub.clone();
    std::thread::spawn(move || {
        let mut sys = System::new();
        #[cfg(windows)]
        let mut gpu = win::Gpu::new();
        loop {
            sys.refresh_cpu_usage();
            sys.refresh_memory();
            let r = read();
            let ram = if sys.total_memory() > 0 {
                sys.used_memory() as f64 * 100.0 / sys.total_memory() as f64
            } else {
                0.0
            };
            #[cfg(windows)]
            let gpu_pct = gpu.read();
            #[cfg(not(windows))]
            let gpu_pct = 0.0;
            let msg = serde_json::json!({
                "t": "sys",
                "idle": r.idle,
                "state": r.state,
                "desktop": r.desktop,
                "app": r.app,
                "title": r.title,
                "mic": r.mic,
                "cam": r.cam,
                "cpu": sys.global_cpu_usage().round(),
                "gpu": gpu_pct.round(),
                "ram": ram.round(),
            });
            h.publish(msg.to_string());
            std::thread::sleep(Duration::from_secs(1));
        }
    });
    #[cfg(windows)]
    spawn_media(hub);
}

#[cfg(windows)]
fn spawn_media(hub: Hub) {
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
    let h = hub.clone();
    std::thread::spawn(move || {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let mut last = String::new();
        let mut since = 0u32;
        loop {
            let msg = match win::now_playing() {
                Some((title, artist, app, playing)) => serde_json::json!({
                    "t": "media", "title": title, "artist": artist, "app": app, "playing": playing,
                }),
                None => serde_json::json!({ "t": "media", "playing": false }),
            }
            .to_string();
            since += 1;
            // on change, and every 30 s so a page that just connected catches up
            if msg != last || since >= 15 {
                h.publish(msg.clone());
                last = msg;
                since = 0;
            }
            std::thread::sleep(Duration::from_secs(2));
        }
    });
    std::thread::spawn(move || {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let mut meter = win::Meter::new();
        let mut quiet = 0u32;
        let mut tries = 0u32;
        loop {
            match meter.as_ref().and_then(|m| m.peak()) {
                Some(v) => {
                    if v > 0.002 {
                        quiet = 0;
                    } else {
                        quiet += 1;
                    }
                    // stream while there's sound, and a moment after, then go silent
                    if quiet < 6 {
                        hub.publish(format!("{{\"t\":\"lvl\",\"v\":{:.3}}}", v));
                    }
                }
                None => {
                    // the default device changed or went away: try again now and then
                    tries += 1;
                    if tries % 20 == 0 {
                        meter = win::Meter::new();
                    }
                }
            }
            std::thread::sleep(Duration::from_millis(80));
        }
    });
}
