use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex};

use crate::error::{AppResult, NaphIsleError};

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct KeepAwakeState {
    pub active: bool,
    pub until_ms: Option<i64>,
    pub duration_min: Option<u32>,
}

impl KeepAwakeState {
    pub fn set(&mut self, active: bool, duration_min: Option<u32>, now_ms: i64) {
        if !active {
            self.active = false;
            self.until_ms = None;
            self.duration_min = None;
            return;
        }
        self.active = true;
        let clamped_min = duration_min.filter(|&m| m > 0);
        self.duration_min = clamped_min;
        self.until_ms = clamped_min.map(|m| now_ms.saturating_add(i64::from(m) * 60_000));
    }

    /// Returns `true` if Keep-Awake just expired and transitioned to inactive.
    pub fn check_expired(&mut self, now_ms: i64) -> bool {
        if self.active {
            if let Some(until) = self.until_ms {
                if now_ms >= until {
                    self.active = false;
                    self.until_ms = None;
                    self.duration_min = None;
                    return true;
                }
            }
        }
        false
    }
}

/// Manages Windows `SetThreadExecutionState` on a dedicated long-lived thread
/// (because Win32 execution state flags are scoped per-thread).
pub struct KeepAwakeManager {
    state: Mutex<KeepAwakeState>,
    tx: mpsc::Sender<bool>,
}

impl KeepAwakeManager {
    pub fn new() -> Self {
        let (tx, rx) = mpsc::channel::<bool>();
        std::thread::spawn(move || {
            while let Ok(active) = rx.recv() {
                apply_thread_execution_state(active);
            }
            apply_thread_execution_state(false);
        });
        Self {
            state: Mutex::new(KeepAwakeState::default()),
            tx,
        }
    }

    pub fn snapshot(&self) -> KeepAwakeState {
        self.state.lock().map(|g| g.clone()).unwrap_or_default()
    }

    pub fn set(&self, active: bool, duration_min: Option<u32>, now_ms: i64) -> KeepAwakeState {
        let next = if let Ok(mut guard) = self.state.lock() {
            guard.set(active, duration_min, now_ms);
            guard.clone()
        } else {
            KeepAwakeState::default()
        };
        let _ = self.tx.send(next.active);
        next
    }

    pub fn check_expired(&self, now_ms: i64) -> Option<KeepAwakeState> {
        let mut guard = self.state.lock().ok()?;
        if guard.check_expired(now_ms) {
            let next = guard.clone();
            let _ = self.tx.send(false);
            Some(next)
        } else {
            None
        }
    }
}

#[cfg(windows)]
fn apply_thread_execution_state(active: bool) {
    use windows::Win32::System::Power::{
        SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED,
    };
    unsafe {
        if active {
            let _ = SetThreadExecutionState(
                ES_CONTINUOUS | ES_DISPLAY_REQUIRED | ES_SYSTEM_REQUIRED,
            );
        } else {
            let _ = SetThreadExecutionState(ES_CONTINUOUS);
        }
    }
}

#[cfg(not(windows))]
fn apply_thread_execution_state(_active: bool) {}

// ── Display Brightness (DDC/CI first, WMI laptop backlight fallback) ────────

#[cfg(windows)]
pub fn read_display_brightness() -> Option<u8> {
    if let Some(level) = read_ddcci_brightness() {
        return Some(level);
    }
    read_wmi_brightness()
}

#[cfg(not(windows))]
pub fn read_display_brightness() -> Option<u8> {
    None
}

#[cfg(windows)]
pub fn set_display_brightness(level: u8) -> Option<u8> {
    let clamped = level.clamp(5, 100);
    if set_ddcci_brightness(clamped) {
        return Some(clamped);
    }
    if set_wmi_brightness(clamped) {
        return Some(clamped);
    }
    None
}

#[cfg(not(windows))]
pub fn set_display_brightness(_level: u8) -> Option<u8> {
    None
}

#[cfg(windows)]
fn read_ddcci_brightness() -> Option<u8> {
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTOPRIMARY};

    unsafe {
        let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        if hmon.is_invalid() {
            return None;
        }
        let mut count = 0u32;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_err() || count == 0 {
            return None;
        }
        let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
        if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_err() {
            return None;
        }
        let mut min_b = 0u32;
        let mut cur_b = 0u32;
        let mut max_b = 0u32;
        let ok = GetMonitorBrightness(monitors[0].hPhysicalMonitor, &mut min_b, &mut cur_b, &mut max_b) != 0;
        let _ = DestroyPhysicalMonitors(&monitors);
        if !ok || max_b <= min_b {
            return None;
        }
        let pct = (((cur_b.saturating_sub(min_b)) as f64 / (max_b - min_b) as f64) * 100.0)
            .round()
            .clamp(0.0, 100.0) as u8;
        Some(pct)
    }
}

#[cfg(windows)]
fn set_ddcci_brightness(level: u8) -> bool {
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTOPRIMARY};

    unsafe {
        let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        if hmon.is_invalid() {
            return false;
        }
        let mut count = 0u32;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_err() || count == 0 {
            return false;
        }
        let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
        if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_err() {
            return false;
        }
        let mut min_b = 0u32;
        let mut cur_b = 0u32;
        let mut max_b = 0u32;
        let mut success = false;
        if GetMonitorBrightness(monitors[0].hPhysicalMonitor, &mut min_b, &mut cur_b, &mut max_b) != 0
            && max_b > min_b
        {
            let target = min_b + (((max_b - min_b) as f64) * (f64::from(level) / 100.0)).round() as u32;
            success = SetMonitorBrightness(monitors[0].hPhysicalMonitor, target) != 0;
        }
        let _ = DestroyPhysicalMonitors(&monitors);
        success
    }
}

#[cfg(windows)]
fn read_wmi_brightness() -> Option<u8> {
    use windows::core::{BSTR, PCWSTR, VARIANT};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoSetProxyBlanket, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_MULTITHREADED, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE,
    };
    use windows::Win32::System::Rpc::{RPC_C_AUTHN_WINNT, RPC_C_AUTHZ_NONE};
    use windows::Win32::System::Wmi::{
        IWbemLocator, WbemLocator, WBEM_FLAG_FORWARD_ONLY, WBEM_FLAG_RETURN_IMMEDIATELY,
        WBEM_INFINITE,
    };

    unsafe {
        let init_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let res = (|| -> Option<u8> {
            let locator: IWbemLocator =
                CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER).ok()?;
            let ns = BSTR::from(r"ROOT\WMI");
            let svc = locator
                .ConnectServer(&ns, &BSTR::new(), &BSTR::new(), &BSTR::new(), 0, &BSTR::new(), None)
                .ok()?;
            let _ = CoSetProxyBlanket(
                &svc,
                RPC_C_AUTHN_WINNT,
                RPC_C_AUTHZ_NONE,
                PCWSTR::null(),
                RPC_C_AUTHN_LEVEL_CALL,
                RPC_C_IMP_LEVEL_IMPERSONATE,
                None,
                EOAC_NONE,
            );
            let enumerator = svc
                .ExecQuery(
                    &BSTR::from("WQL"),
                    &BSTR::from("SELECT CurrentBrightness FROM WmiMonitorBrightness"),
                    WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                    None,
                )
                .ok()?;
            let mut objs = [None];
            let mut returned = 0u32;
            enumerator.Next(WBEM_INFINITE, &mut objs, &mut returned).ok().ok()?;
            if returned == 0 {
                return None;
            }
            let obj = objs[0].as_ref()?;
            let mut val = VARIANT::default();
            obj.Get(
                windows::core::w!("CurrentBrightness"),
                0,
                &mut val,
                None,
                None,
            )
            .ok()?;
            let num = i32::try_from(&val).ok()?;
            Some(num.clamp(0, 100) as u8)
        })();
        if init_ok {
            CoUninitialize();
        }
        res
    }
}

#[cfg(windows)]
fn set_wmi_brightness(level: u8) -> bool {
    use windows::core::{BSTR, PCWSTR, VARIANT};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoSetProxyBlanket, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_MULTITHREADED, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE,
    };
    use windows::Win32::System::Rpc::{RPC_C_AUTHN_WINNT, RPC_C_AUTHZ_NONE};
    use windows::Win32::System::Wmi::{
        IWbemLocator, WbemLocator, WBEM_FLAG_FORWARD_ONLY, WBEM_FLAG_RETURN_IMMEDIATELY,
        WBEM_INFINITE,
    };

    unsafe {
        let init_ok = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let res = (|| -> Option<bool> {
            let locator: IWbemLocator =
                CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER).ok()?;
            let ns = BSTR::from(r"ROOT\WMI");
            let svc = locator
                .ConnectServer(&ns, &BSTR::new(), &BSTR::new(), &BSTR::new(), 0, &BSTR::new(), None)
                .ok()?;
            let _ = CoSetProxyBlanket(
                &svc,
                RPC_C_AUTHN_WINNT,
                RPC_C_AUTHZ_NONE,
                PCWSTR::null(),
                RPC_C_AUTHN_LEVEL_CALL,
                RPC_C_IMP_LEVEL_IMPERSONATE,
                None,
                EOAC_NONE,
            );
            let mut class_obj = None;
            svc.GetObject(
                &BSTR::from("WmiMonitorBrightnessMethods"),
                Default::default(),
                None,
                Some(&mut class_obj),
                None,
            )
            .ok()?;
            let class_obj = class_obj?;
            let mut in_params_def = None;
            class_obj
                .GetMethod(
                    windows::core::w!("WmiSetBrightness"),
                    0,
                    &mut in_params_def,
                    std::ptr::null_mut(),
                )
                .ok()?;
            let in_params = in_params_def?.SpawnInstance(0).ok()?;
            let v_timeout = VARIANT::from(0u32);
            let v_brightness = VARIANT::from(level);
            in_params
                .Put(windows::core::w!("Timeout"), 0, &v_timeout, 0)
                .ok()?;
            in_params
                .Put(windows::core::w!("Brightness"), 0, &v_brightness, 0)
                .ok()?;

            let enumerator = svc
                .ExecQuery(
                    &BSTR::from("WQL"),
                    &BSTR::from("SELECT InstanceName FROM WmiMonitorBrightnessMethods"),
                    WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                    None,
                )
                .ok()?;
            let mut objs = [None];
            let mut returned = 0u32;
            enumerator.Next(WBEM_INFINITE, &mut objs, &mut returned).ok().ok()?;
            if returned == 0 {
                return None;
            }
            let inst = objs[0].as_ref()?;
            let mut relpath = VARIANT::default();
            inst.Get(windows::core::w!("__RELPATH"), 0, &mut relpath, None, None)
                .ok()?;
            let path_bstr = BSTR::try_from(&relpath).ok()?;
            svc.ExecMethod(
                &path_bstr,
                &BSTR::from("WmiSetBrightness"),
                Default::default(),
                None,
                &in_params,
                None,
                None,
            )
            .ok()?;
            Some(true)
        })();
        if init_ok {
            CoUninitialize();
        }
        res.unwrap_or(false)
    }
}

// ── Wi-Fi & Bluetooth Radios (WinRT Windows.Devices.Radios) ─────────────────

#[derive(Debug, Clone, Copy, Default)]
pub struct RadioSnapshot {
    pub wifi_supported: bool,
    pub wifi_enabled: bool,
    pub bluetooth_supported: bool,
    pub bluetooth_enabled: bool,
}

#[cfg(windows)]
pub fn read_radio_snapshot() -> RadioSnapshot {
    use windows::Devices::Radios::{Radio, RadioKind, RadioState};

    let Ok(op) = Radio::GetRadiosAsync() else {
        return RadioSnapshot::default();
    };
    let Ok(radios) = op.get() else {
        return RadioSnapshot::default();
    };
    let mut snap = RadioSnapshot::default();
    let count = radios.Size().unwrap_or(0);
    for i in 0..count {
        let Ok(radio) = radios.GetAt(i) else {
            continue;
        };
        let Ok(kind) = radio.Kind() else {
            continue;
        };
        let on = radio.State().ok() == Some(RadioState::On);
        if kind == RadioKind::WiFi {
            snap.wifi_supported = true;
            snap.wifi_enabled = snap.wifi_enabled || on;
        } else if kind == RadioKind::Bluetooth {
            snap.bluetooth_supported = true;
            snap.bluetooth_enabled = snap.bluetooth_enabled || on;
        }
    }
    snap
}

#[cfg(not(windows))]
pub fn read_radio_snapshot() -> RadioSnapshot {
    RadioSnapshot::default()
}

#[cfg(windows)]
pub fn set_radio_enabled(kind_str: &str, enabled: bool) -> AppResult<()> {
    use windows::Devices::Radios::{Radio, RadioKind, RadioState};

    let target_kind = match kind_str {
        "wifi" => RadioKind::WiFi,
        "bluetooth" => RadioKind::Bluetooth,
        _ => return Err(NaphIsleError::InvalidInput("Unknown radio kind".into())),
    };
    let target_state = if enabled {
        RadioState::On
    } else {
        RadioState::Off
    };

    let radios = Radio::GetRadiosAsync()
        .and_then(|op| op.get())
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
    let count = radios.Size().unwrap_or(0);
    let mut found = false;
    for i in 0..count {
        if let Ok(radio) = radios.GetAt(i) {
            if radio.Kind().ok() == Some(target_kind) {
                found = true;
                let _ = radio.SetStateAsync(target_state).and_then(|op| op.get());
            }
        }
    }
    if !found {
        return Err(NaphIsleError::Platform(format!(
            "{kind_str} radio not available on this PC"
        )));
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn set_radio_enabled(_kind_str: &str, _enabled: bool) -> AppResult<()> {
    Ok(())
}

// ── System Actions (Lock, Sleep, Screen Snip) ───────────────────────────────

#[cfg(windows)]
pub fn run_system_action(action: &str) -> AppResult<()> {
    match action {
        "lock" => {
            use windows::Win32::System::Shutdown::LockWorkStation;
            unsafe {
                LockWorkStation().map_err(|e| NaphIsleError::Platform(e.to_string()))?;
            }
            Ok(())
        }
        "sleep" => {
            use windows::Win32::System::Power::SetSuspendState;
            unsafe {
                let ok = SetSuspendState(false, false, false);
                if !ok.as_bool() {
                    return Err(NaphIsleError::Platform("Windows declined sleep request".into()));
                }
            }
            Ok(())
        }
        "snip" => crate::files_shelf::open_path_with_shell("ms-screenclip:"),
        _ => Err(NaphIsleError::InvalidInput("Unknown system action".into())),
    }
}

#[cfg(not(windows))]
pub fn run_system_action(_action: &str) -> AppResult<()> {
    Ok(())
}

// ── Color Eyedropper (Non-Click-Through Virtual Screen Capture) ─────────────

pub fn format_rgb_hex(r: u8, g: u8, b: u8) -> (String, String) {
    (
        format!("#{r:02X}{g:02X}{b:02X}"),
        format!("rgb({r}, {g}, {b})"),
    )
}

#[cfg(windows)]
pub fn run_color_eyedropper<F>(
    cancel: Arc<AtomicBool>,
    mut on_hover_hex: F,
) -> Option<(String, String)>
where
    F: FnMut(&str),
{
    use std::cell::Cell;
    use std::time::Duration;

    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, LRESULT, POINT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
        SRCCOPY,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::Input::KeyboardAndMouse::VK_ESCAPE;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetCursorPos,
        GetSystemMetrics, LoadCursorW, PeekMessageW, RegisterClassW, SetCursor,
        SetLayeredWindowAttributes, ShowWindow, TranslateMessage, UnregisterClassW, IDC_CROSS,
        LWA_ALPHA, MSG, PM_REMOVE, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN,
        SM_YVIRTUALSCREEN, SW_SHOW, WM_KEYDOWN, WM_LBUTTONDOWN, WM_RBUTTONDOWN, WM_SETCURSOR,
        WNDCLASSW, WS_EX_LAYERED, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
    };

    thread_local! {
        static PICK_RESULT: Cell<i32> = const { Cell::new(0) }; // 0=pending, 1=picked, -1=cancelled
    }

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_LBUTTONDOWN => {
                PICK_RESULT.with(|c| c.set(1));
                LRESULT(0)
            }
            WM_RBUTTONDOWN => {
                PICK_RESULT.with(|c| c.set(-1));
                LRESULT(0)
            }
            WM_KEYDOWN => {
                if wparam.0 as u16 == VK_ESCAPE.0 {
                    PICK_RESULT.with(|c| c.set(-1));
                }
                LRESULT(0)
            }
            WM_SETCURSOR => {
                if let Ok(cur) = LoadCursorW(None, IDC_CROSS) {
                    SetCursor(cur);
                }
                LRESULT(1)
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    unsafe {
        let vx = GetSystemMetrics(SM_XVIRTUALSCREEN);
        let vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
        let vw = GetSystemMetrics(SM_CXVIRTUALSCREEN).max(1);
        let vh = GetSystemMetrics(SM_CYVIRTUALSCREEN).max(1);

        // Capture virtual desktop once so sampling never reads our crosshair or overlay
        let screen_dc = GetDC(None);
        if screen_dc.is_invalid() {
            return None;
        }
        let mem_dc = CreateCompatibleDC(screen_dc);
        let bmp = CreateCompatibleBitmap(screen_dc, vw, vh);
        let old = SelectObject(mem_dc, bmp);
        let _ = BitBlt(mem_dc, 0, 0, vw, vh, screen_dc, vx, vy, SRCCOPY);

        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: vw,
                biHeight: -vh, // top-down
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut pixels = vec![0u8; (vw as usize) * (vh as usize) * 4];
        let lines = GetDIBits(
            mem_dc,
            bmp,
            0,
            vh as u32,
            Some(pixels.as_mut_ptr() as *mut _),
            &mut bmi,
            DIB_RGB_COLORS,
        );
        SelectObject(mem_dc, old);
        let _ = DeleteObject(bmp);
        let _ = DeleteDC(mem_dc);
        ReleaseDC(None, screen_dc);
        if lines == 0 {
            return None;
        }

        let sample_at = |px: i32, py: i32| -> (u8, u8, u8) {
            let rx = (px - vx).clamp(0, vw - 1) as usize;
            let ry = (py - vy).clamp(0, vh - 1) as usize;
            let idx = (ry * (vw as usize) + rx) * 4;
            let b = pixels[idx];
            let g = pixels[idx + 1];
            let r = pixels[idx + 2];
            (r, g, b)
        };

        // Invisible fullscreen click-capturing crosshair window
        PICK_RESULT.with(|c| c.set(0));
        let hinst = GetModuleHandleW(None).ok()?;
        let class_name: Vec<u16> = "NaphIsleEyedropperOverlay\0".encode_utf16().collect();
        let wc = WNDCLASSW {
            lpfnWndProc: Some(wnd_proc),
            hInstance: hinst.into(),
            hCursor: LoadCursorW(None, IDC_CROSS).unwrap_or_default(),
            lpszClassName: PCWSTR(class_name.as_ptr()),
            ..Default::default()
        };
        RegisterClassW(&wc);

        let hwnd = CreateWindowExW(
            WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_LAYERED,
            PCWSTR(class_name.as_ptr()),
            PCWSTR::null(),
            WS_POPUP,
            vx,
            vy,
            vw,
            vh,
            None,
            None,
            hinst,
            None,
        )
        .ok()?;

        // Alpha 1/255 is visually invisible yet receives 100% of clicks so underlying apps aren't clicked
        let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 1, LWA_ALPHA);
        let _ = ShowWindow(hwnd, SW_SHOW);

        let mut last_hex = String::new();
        let mut msg = MSG::default();
        let mut picked: Option<(String, String)> = None;

        while !cancel.load(Ordering::Relaxed) {
            while PeekMessageW(&mut msg, hwnd, 0, 0, PM_REMOVE).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }

            let mut pt = POINT::default();
            if GetCursorPos(&mut pt).is_ok() {
                let (r, g, b) = sample_at(pt.x, pt.y);
                let (hex, rgb) = format_rgb_hex(r, g, b);
                if hex != last_hex {
                    last_hex = hex.clone();
                    on_hover_hex(&hex);
                }
                let state = PICK_RESULT.with(|c| c.get());
                if state == 1 {
                    picked = Some((hex, rgb));
                    break;
                } else if state == -1 {
                    break;
                }
            }

            std::thread::sleep(Duration::from_millis(24));
        }

        let _ = DestroyWindow(hwnd);
        let _ = UnregisterClassW(PCWSTR(class_name.as_ptr()), hinst);
        picked
    }
}

#[cfg(not(windows))]
pub fn run_color_eyedropper<F>(
    _cancel: Arc<AtomicBool>,
    _on_hover_hex: F,
) -> Option<(String, String)>
where
    F: FnMut(&str),
{
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keep_awake_handles_indefinite_and_timed_expiry() {
        let mut ka = KeepAwakeState::default();
        ka.set(true, None, 1_000);
        assert!(ka.active);
        assert_eq!(ka.until_ms, None);
        assert!(!ka.check_expired(9_999_999));

        ka.set(true, Some(30), 10_000);
        assert!(ka.active);
        assert_eq!(ka.until_ms, Some(10_000 + 30 * 60_000));
        assert!(!ka.check_expired(10_000 + 29 * 60_000));
        assert!(ka.check_expired(10_000 + 30 * 60_000));
        assert!(!ka.active);
        assert_eq!(ka.until_ms, None);
    }

    #[test]
    fn formats_hex_and_rgb_uppercase() {
        let (hex, rgb) = format_rgb_hex(45, 212, 191);
        assert_eq!(hex, "#2DD4BF");
        assert_eq!(rgb, "rgb(45, 212, 191)");
    }
}
