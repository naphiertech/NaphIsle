use tauri::{AppHandle, Manager, WebviewWindow};

use crate::models::{AutoHideMode, MonitorInfo, NaphIsleSettings};

pub const CANVAS_LOGICAL_WIDTH: f64 = 640.0;
pub const CANVAS_LOGICAL_HEIGHT: f64 = 340.0;

#[derive(Debug, Clone, Copy)]
pub struct MonitorRect {
    pub handle: isize,
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub dpi_scale: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MonitorGeometrySig {
    pub handle: isize,
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub dpi_milli: u32,
}

impl MonitorRect {
    pub fn geometry_sig(self) -> MonitorGeometrySig {
        MonitorGeometrySig {
            handle: self.handle,
            left: self.left,
            top: self.top,
            right: self.right,
            bottom: self.bottom,
            dpi_milli: (self.dpi_scale * 1000.0).round() as u32,
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct ActiveIslandBounds {
    pub expanded: bool,
    pub width: f64,
    pub height: f64,
}

impl Default for ActiveIslandBounds {
    fn default() -> Self {
        Self {
            expanded: false,
            width: 172.0,
            height: 30.0,
        }
    }
}

#[cfg(windows)]
pub fn enumerate_monitors() -> Vec<(MonitorInfo, MonitorRect)> {
    use windows::Win32::Foundation::{BOOL, LPARAM, RECT};
    use windows::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFOEXW,
    };
    use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};

    unsafe extern "system" fn callback(
        hmonitor: HMONITOR,
        _hdc: HDC,
        _rect: *mut RECT,
        data: LPARAM,
    ) -> BOOL {
        let list = &mut *(data.0 as *mut Vec<(MonitorInfo, MonitorRect)>);
        let mut info = MONITORINFOEXW::default();
        info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        if GetMonitorInfoW(hmonitor, &mut info.monitorInfo as *mut _).as_bool() {
            let r = info.monitorInfo.rcMonitor;
            let raw_name = String::from_utf16_lossy(
                &info.szDevice[..info
                    .szDevice
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(info.szDevice.len())],
            );
            let is_primary = (info.monitorInfo.dwFlags & 1) != 0;
            let mut dpi_x = 96u32;
            let mut dpi_y = 96u32;
            let scale = if GetDpiForMonitor(hmonitor, MDT_EFFECTIVE_DPI, &mut dpi_x, &mut dpi_y)
                .is_ok()
                && dpi_x > 0
            {
                (dpi_x as f64) / 96.0
            } else {
                1.0
            };
            let idx = list.len() + 1;
            list.push((
                MonitorInfo {
                    id: raw_name,
                    name: format!("Display {idx}"),
                    width: r.right - r.left,
                    height: r.bottom - r.top,
                    is_primary,
                },
                MonitorRect {
                    handle: hmonitor.0 as isize,
                    left: r.left,
                    top: r.top,
                    right: r.right,
                    bottom: r.bottom,
                    dpi_scale: scale,
                },
            ));
        }
        BOOL(1)
    }

    let mut monitors: Vec<(MonitorInfo, MonitorRect)> = Vec::new();
    let ptr = &mut monitors as *mut _ as isize;
    let _ = unsafe { EnumDisplayMonitors(HDC::default(), None, Some(callback), LPARAM(ptr)) };
    monitors
}

#[cfg(not(windows))]
pub fn enumerate_monitors() -> Vec<(MonitorInfo, MonitorRect)> {
    vec![(
        MonitorInfo {
            id: "primary".into(),
            name: "Primary Display".into(),
            width: 1920,
            height: 1080,
            is_primary: true,
        },
        MonitorRect {
            handle: 0,
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
            dpi_scale: 1.0,
        },
    )]
}

pub fn list_monitors() -> Vec<MonitorInfo> {
    enumerate_monitors().into_iter().map(|(m, _)| m).collect()
}

pub fn resolve_target_monitor(settings: &NaphIsleSettings) -> Option<MonitorRect> {
    let monitors = enumerate_monitors();
    settings
        .monitor_id
        .as_deref()
        .and_then(|id| monitors.iter().find(|(m, _)| m.id == id))
        .or_else(|| monitors.iter().find(|(m, _)| m.is_primary))
        .or_else(|| monitors.first())
        .map(|(_, rect)| *rect)
}

#[cfg(windows)]
pub fn configure_island_native_window(window: &WebviewWindow) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, GWL_EXSTYLE, GWL_STYLE, WS_BORDER, WS_CAPTION,
        WS_DLGFRAME, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_POPUP, WS_THICKFRAME,
    };

    let Ok(raw_hwnd) = window.hwnd() else {
        return;
    };
    let hwnd = HWND(raw_hwnd.0);
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
        let strip = (WS_CAPTION.0 | WS_THICKFRAME.0 | WS_BORDER.0 | WS_DLGFRAME.0) as isize;
        let next_style = (style & !strip) | (WS_POPUP.0 as isize);
        SetWindowLongPtrW(hwnd, GWL_STYLE, next_style);

        let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let next_ex = ex_style | (WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) as isize;
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next_ex);

        let corner_pref: u32 = 1; // DWMWCP_DONOTROUND
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corner_pref as *const u32 as *const _,
            std::mem::size_of::<u32>() as u32,
        );
    }
}

#[cfg(not(windows))]
pub fn configure_island_native_window(_window: &WebviewWindow) {}

/// Anchor the fixed-size transparent island canvas flush to the target monitor edge
/// using the target monitor's actual DPI scale (not the stale previous monitor scale).
pub fn anchor_island_canvas(window: &WebviewWindow, settings: &NaphIsleSettings) {
    let Some(rect) = resolve_target_monitor(settings) else {
        return;
    };
    let scale = rect.dpi_scale;
    let phys_w = (CANVAS_LOGICAL_WIDTH * scale).round() as i32;
    let phys_h = (CANVAS_LOGICAL_HEIGHT * scale).round() as i32;
    let mon_w = rect.right - rect.left;
    let mon_h = rect.bottom - rect.top;

    let is_notch = settings.shape == "notch";
    let (mut phys_x, mut phys_y) = match settings.edge.as_str() {
        "bottom" => (
            rect.left + (mon_w - phys_w) / 2,
            rect.bottom - phys_h + i32::from(is_notch),
        ),
        "left" => (
            rect.left - i32::from(is_notch),
            rect.top + (mon_h - phys_h) / 2,
        ),
        "right" => (
            rect.right - phys_w + i32::from(is_notch),
            rect.top + (mon_h - phys_h) / 2,
        ),
        _ => (
            rect.left + (mon_w - phys_w) / 2,
            rect.top - i32::from(is_notch),
        ),
    };

    #[cfg(windows)]
    {
        use windows::Win32::Foundation::{HWND, POINT};
        use windows::Win32::Graphics::Gdi::ClientToScreen;
        use windows::Win32::UI::WindowsAndMessaging::{
            SetWindowPos, HWND_TOPMOST, SWP_FRAMECHANGED, SWP_NOACTIVATE,
        };
        if let Ok(raw_hwnd) = window.hwnd() {
            let hwnd = HWND(raw_hwnd.0);
            unsafe {
                let _ = SetWindowPos(
                    hwnd,
                    HWND_TOPMOST,
                    phys_x,
                    phys_y,
                    phys_w,
                    phys_h,
                    SWP_NOACTIVATE | SWP_FRAMECHANGED,
                );

                // Calibrate exact WebView2 client origin against physical monitor edge
                // so Windows DWM/DPI non-client offsets never leave a wallpaper gap.
                let mut client_pt = POINT { x: 0, y: 0 };
                if ClientToScreen(hwnd, &mut client_pt).as_bool() {
                    let bleed = i32::from(is_notch);
                    let mut adjusted = false;
                    match settings.edge.as_str() {
                        "top" => {
                            let target_y = rect.top - bleed;
                            let dy = client_pt.y - target_y;
                            if dy != 0 && dy.abs() <= 24 {
                                phys_y -= dy;
                                adjusted = true;
                            }
                        }
                        "left" => {
                            let target_x = rect.left - bleed;
                            let dx = client_pt.x - target_x;
                            if dx != 0 && dx.abs() <= 24 {
                                phys_x -= dx;
                                adjusted = true;
                            }
                        }
                        _ => {}
                    }
                    if adjusted {
                        let _ = SetWindowPos(
                            hwnd,
                            HWND_TOPMOST,
                            phys_x,
                            phys_y,
                            phys_w,
                            phys_h,
                            SWP_NOACTIVATE | SWP_FRAMECHANGED,
                        );
                    }
                }
            }
            return;
        }
    }

    let _ = window.set_size(tauri::PhysicalSize::new(phys_w as u32, phys_h as u32));
    let _ = window.set_position(tauri::PhysicalPosition::new(phys_x, phys_y));
}

/// Compute the exact clickable physical rect of the visible island pill/card.
/// When `include_edge_bridge` is true (e.g. during floating edge-reveal), the rect
/// extends to the screen bezel so the cursor at the 2px reveal strip never flickers out.
pub fn compute_active_pill_physical_rect(
    rect: MonitorRect,
    settings: &NaphIsleSettings,
    bounds: ActiveIslandBounds,
    include_edge_bridge: bool,
) -> (i32, i32, i32, i32) {
    let scale = rect.dpi_scale;
    let is_horizontal = settings.edge == "top" || settings.edge == "bottom";
    let ear_pad = if settings.shape == "notch" && is_horizontal {
        16.0
    } else {
        0.0
    };
    let pill_w = ((bounds.width + ear_pad * 2.0) * scale).round() as i32;
    let pill_h = (bounds.height * scale).round() as i32;
    let float_offset = if settings.shape == "floating" {
        (8.0 * scale).round() as i32
    } else {
        0
    };

    let mon_w = rect.right - rect.left;
    let mon_h = rect.bottom - rect.top;

    match settings.edge.as_str() {
        "bottom" => {
            let x = rect.left + (mon_w - pill_w) / 2;
            let y = rect.bottom - pill_h - float_offset;
            let bottom = if include_edge_bridge {
                rect.bottom
            } else {
                y + pill_h
            };
            (x, y, x + pill_w, bottom)
        }
        "left" => {
            let x = rect.left + float_offset;
            let y = rect.top + (mon_h - pill_h) / 2;
            let left = if include_edge_bridge { rect.left } else { x };
            (left, y, x + pill_w, y + pill_h)
        }
        "right" => {
            let x = rect.right - pill_w - float_offset;
            let y = rect.top + (mon_h - pill_h) / 2;
            let right = if include_edge_bridge {
                rect.right
            } else {
                x + pill_w
            };
            (x, y, right, y + pill_h)
        }
        _ => {
            let x = rect.left + (mon_w - pill_w) / 2;
            let y = rect.top + float_offset;
            let top = if include_edge_bridge { rect.top } else { y };
            (x, top, x + pill_w, y + pill_h)
        }
    }
}

#[cfg(windows)]
pub fn get_cursor_physical_pos() -> Option<(i32, i32)> {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;
    let mut pt = POINT::default();
    unsafe {
        if GetCursorPos(&mut pt).is_ok() {
            Some((pt.x, pt.y))
        } else {
            None
        }
    }
}

#[cfg(not(windows))]
pub fn get_cursor_physical_pos() -> Option<(i32, i32)> {
    None
}

pub fn is_cursor_in_edge_reveal_strip(
    cursor: (i32, i32),
    rect: MonitorRect,
    edge: &str,
) -> bool {
    let scale = rect.dpi_scale;
    let strip = (2.0 * scale).ceil().max(2.0) as i32;
    let half_span = (64.0 * scale).round() as i32;
    let cx = (rect.left + rect.right) / 2;
    let cy = (rect.top + rect.bottom) / 2;
    match edge {
        "bottom" => cursor.1 >= rect.bottom - strip && (cursor.0 - cx).abs() <= half_span,
        "left" => cursor.0 <= rect.left + strip && (cursor.1 - cy).abs() <= half_span,
        "right" => cursor.0 >= rect.right - strip && (cursor.1 - cy).abs() <= half_span,
        _ => cursor.1 <= rect.top + strip && (cursor.0 - cx).abs() <= half_span,
    }
}

#[cfg(windows)]
pub fn is_left_mouse_button_down() -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    unsafe { (GetAsyncKeyState(i32::from(VK_LBUTTON.0)) as u16 & 0x8000) != 0 }
}

#[cfg(not(windows))]
pub fn is_left_mouse_button_down() -> bool {
    false
}

/// Returns true if cursor is anywhere inside the full-width 72px strip along the
/// docked edge (used to distinguish browser-tab / titlebar drags from upward file drags).
pub fn is_cursor_in_docked_edge_band(
    cursor: (i32, i32),
    rect: MonitorRect,
    edge: &str,
) -> bool {
    let depth = (72.0 * rect.dpi_scale).round() as i32;
    match edge {
        "bottom" => cursor.1 >= rect.bottom - depth,
        "left" => cursor.0 <= rect.left + depth,
        "right" => cursor.0 >= rect.right - depth,
        _ => cursor.1 <= rect.top + depth,
    }
}

/// Generous centered drop-catch zone along the docked edge so dragging files from
/// File Explorer toward the Dynamic Island reliably wakes OLE drop targeting.
pub fn is_cursor_in_drag_wake_zone(
    cursor: (i32, i32),
    rect: MonitorRect,
    edge: &str,
) -> bool {
    let scale = rect.dpi_scale;
    let depth = (72.0 * scale).round() as i32;
    let half_span = (148.0 * scale).round() as i32;
    let cx = (rect.left + rect.right) / 2;
    let cy = (rect.top + rect.bottom) / 2;
    match edge {
        "bottom" => cursor.1 >= rect.bottom - depth && (cursor.0 - cx).abs() <= half_span,
        "left" => cursor.0 <= rect.left + depth && (cursor.1 - cy).abs() <= half_span,
        "right" => cursor.0 >= rect.right - depth && (cursor.1 - cy).abs() <= half_span,
        _ => cursor.1 <= rect.top + depth && (cursor.0 - cx).abs() <= half_span,
    }
}

/// Pure state machine that wakes the transparent island drop-target ONLY when a
/// left-button drag originates *outside* the docked edge band (e.g. File Explorer /
/// Desktop) and sweeps into the centered island drop zone — never interfering with
/// browser tabs or maximized titlebar drags.
#[derive(Debug, Default)]
pub struct DragWakeTracker {
    was_down: bool,
    started_outside_edge: bool,
}

impl DragWakeTracker {
    pub fn update(
        &mut self,
        left_down: bool,
        in_edge_band: bool,
        in_wake_zone: bool,
        allowed: bool,
    ) -> bool {
        if !left_down {
            self.was_down = false;
            self.started_outside_edge = false;
            return false;
        }
        if !self.was_down {
            self.was_down = true;
            self.started_outside_edge = !in_edge_band;
        }
        allowed && self.started_outside_edge && in_wake_zone
    }
}

#[derive(Debug, Clone, Copy)]
pub struct ForegroundWindowMetrics {
    pub is_d3d_or_busy_fullscreen: bool,
    pub is_zoomed: bool,
    pub has_caption_or_frame: bool,
    pub win_rect: (i32, i32, i32, i32),
}

/// Pure classifier separating true fullscreen apps (games, F11/borderless video)
/// from maximized/top-edge desktop windows (including maximized windows when
/// Windows taskbar auto-hide is enabled).
pub fn classify_auto_hide_mode(
    metrics: ForegroundWindowMetrics,
    target_mon: MonitorRect,
    edge: &str,
    hide_on_fullscreen: bool,
    hide_on_maximized: bool,
) -> AutoHideMode {
    if !hide_on_fullscreen && !hide_on_maximized {
        return AutoHideMode::Visible;
    }

    if hide_on_fullscreen && metrics.is_d3d_or_busy_fullscreen {
        return AutoHideMode::Fullscreen;
    }

    let (left, top, right, bottom) = metrics.win_rect;
    let covers_full = left <= target_mon.left
        && top <= target_mon.top
        && right >= target_mon.right
        && bottom >= target_mon.bottom;

    // A true fullscreen window covers the full monitor and is either not a
    // standard zoomed frame or has stripped its caption/thickframe (e.g. F11,
    // borderless games, fullscreen video). A standard maximized app under an
    // auto-hidden taskbar stays classified as Maximized.
    let is_borderless_fullscreen = covers_full && (!metrics.is_zoomed || !metrics.has_caption_or_frame);
    if is_borderless_fullscreen {
        if hide_on_fullscreen {
            return AutoHideMode::Fullscreen;
        }
        if hide_on_maximized {
            return AutoHideMode::Maximized;
        }
        return AutoHideMode::Visible;
    }

    if hide_on_maximized {
        if metrics.is_zoomed || covers_full {
            return AutoHideMode::Maximized;
        }
        let touches_docked_edge = match edge {
            "bottom" => bottom >= target_mon.bottom - 4,
            "left" => left <= target_mon.left + 4,
            "right" => right >= target_mon.right - 4,
            _ => top <= target_mon.top + 4 && (right - left) > (target_mon.right - target_mon.left) / 2,
        };
        if touches_docked_edge {
            return AutoHideMode::Maximized;
        }
    }

    AutoHideMode::Visible
}

/// Monitor-scoped fullscreen & maximized detection:
/// - Only inspects foreground windows on the **same monitor** as the island.
/// - Does NOT hide when Windows temporarily hides the mouse pointer while typing!
/// - Separates `AutoHideMode::Fullscreen` from `AutoHideMode::Maximized`.
#[cfg(windows)]
pub fn detect_auto_hide_mode(
    own_hwnd: Option<isize>,
    target_mon: MonitorRect,
    edge: &str,
    hide_on_fullscreen: bool,
    hide_on_maximized: bool,
) -> AutoHideMode {
    use windows::Win32::Foundation::RECT;
    use windows::Win32::Graphics::Gdi::{MonitorFromWindow, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_BUSY, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetForegroundWindow, GetWindowLongPtrW, GetWindowRect, IsZoomed, GWL_STYLE,
        WS_CAPTION, WS_THICKFRAME,
    };

    if !hide_on_fullscreen && !hide_on_maximized {
        return AutoHideMode::Visible;
    }

    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return AutoHideMode::Visible;
        }
        if let Some(own) = own_hwnd {
            if fg.0 as isize == own {
                return AutoHideMode::Visible;
            }
        }

        // Ignore desktop shell windows
        let mut cls = [0u16; 64];
        let len = GetClassNameW(fg, &mut cls) as usize;
        if len > 0 {
            let class_name = String::from_utf16_lossy(&cls[..len]);
            if matches!(
                class_name.as_str(),
                "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
            ) {
                return AutoHideMode::Visible;
            }
        }

        // Strictly scope to the monitor where the island lives!
        let fg_mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
        if target_mon.handle != 0 && fg_mon.0 as isize != target_mon.handle {
            return AutoHideMode::Visible;
        }

        let is_d3d_or_busy_fullscreen = SHQueryUserNotificationState()
            .map(|state| state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_BUSY)
            .unwrap_or(false);

        let mut win_rect = RECT::default();
        if GetWindowRect(fg, &mut win_rect).is_err() {
            return if hide_on_fullscreen && is_d3d_or_busy_fullscreen {
                AutoHideMode::Fullscreen
            } else {
                AutoHideMode::Visible
            };
        }

        let style = GetWindowLongPtrW(fg, GWL_STYLE) as u32;
        let has_caption_or_frame = (style & (WS_CAPTION.0 | WS_THICKFRAME.0)) != 0;

        classify_auto_hide_mode(
            ForegroundWindowMetrics {
                is_d3d_or_busy_fullscreen,
                is_zoomed: IsZoomed(fg).as_bool(),
                has_caption_or_frame,
                win_rect: (win_rect.left, win_rect.top, win_rect.right, win_rect.bottom),
            },
            target_mon,
            edge,
            hide_on_fullscreen,
            hide_on_maximized,
        )
    }
}

#[cfg(not(windows))]
pub fn detect_auto_hide_mode(
    _own_hwnd: Option<isize>,
    _target_mon: MonitorRect,
    _edge: &str,
    _hide_on_fullscreen: bool,
    _hide_on_maximized: bool,
) -> AutoHideMode {
    AutoHideMode::Visible
}

pub fn get_island_hwnd(app: &AppHandle) -> Option<isize> {
    let win = app.get_webview_window("island")?;
    #[cfg(windows)]
    {
        win.hwnd().ok().map(|h| h.0 as isize)
    }
    #[cfg(not(windows))]
    {
        let _ = win;
        None
    }
}

#[derive(Debug, Clone)]
pub struct WindowCandidate {
    pub hwnd: isize,
    pub process_path: String,
    pub title: String,
    pub minimized: bool,
}

/// Deep AUMID / process-hint normalizer shared across window focusing and WASAPI audio lookup.
/// Handles:
/// - Hashed browser AUMIDs (`Brave.73JC4...` -> `brave`, `Chrome.XXXX` -> `chrome`, `MSEdge.XXXX` -> `msedge`)
/// - Microsoft Store / UWP AUMIDs (`SpotifyAB.SpotifyMusic_...!Spotify` -> `spotify`, `AppleInc.AppleMusicWin_...!App` -> `applemusic`)
/// - Classic paths and `.exe` stems (`C:\...\vlc.exe` -> `vlc`)
pub fn parse_process_hints_from_aumid(source_app: &str, source_key: &str) -> Vec<String> {
    let mut hints: Vec<String> = Vec::new();
    let mut push_unique = |s: &str| {
        let clean = s.trim().to_lowercase();
        if !clean.is_empty() && !hints.iter().any(|h| h == &clean) {
            hints.push(clean);
        }
    };

    let lower = source_app.trim().to_lowercase();

    // 1. Known browser AUMID prefixes (e.g. "Brave.73JC4...", "Chrome.XYZ", "MSEdge.XYZ", Firefox hash)
    for (needle, exe_stem) in [
        ("brave", "brave"),
        ("chrome", "chrome"),
        ("msedge", "msedge"),
        ("edge", "msedge"),
        ("firefox", "firefox"),
        ("308046b0af4a39cb", "firefox"),
        ("opera", "opera"),
        ("vivaldi", "vivaldi"),
        ("arc", "arc"),
        ("zen", "zen"),
    ] {
        if lower.contains(needle) {
            push_unique(exe_stem);
        }
    }

    // 2. Known media apps inside UWP / Store / desktop AUMIDs
    for (needle, exe_stem) in [
        ("spotify", "spotify"),
        ("applemusic", "applemusic"),
        ("apple.music", "applemusic"),
        ("itunes", "itunes"),
        ("tidal", "tidal"),
        ("deezer", "deezer"),
        ("soundcloud", "soundcloud"),
        ("vlc", "vlc"),
        ("foobar", "foobar2000"),
        ("musicbee", "musicbee"),
        ("pear-desktop", "pear-desktop"),
        ("ytmusic", "youtube music"),
        ("microsoft.zunemusic", "microsoft.media.player"),
    ] {
        if lower.contains(needle) {
            push_unique(exe_stem);
        }
    }

    // 3. Generic AUMID / path parsing
    if !lower.is_empty() {
        let after_slash = lower.rsplit(['\\', '/']).next().unwrap_or(&lower);
        let (before_bang, after_bang) = match after_slash.split_once('!') {
            Some((l, r)) => (l, Some(r)),
            None => (after_slash, None),
        };
        let without_exe = before_bang.strip_suffix(".exe").unwrap_or(before_bang);

        // UWP PackageFamilyName: Vendor.AppName_publisherHash
        if let Some((pkg_part, _hash)) = without_exe.split_once('_') {
            if let Some((_, app_token)) = pkg_part.rsplit_once('.') {
                let trimmed = app_token.strip_suffix("win").unwrap_or(app_token);
                if trimmed.len() >= 3 {
                    push_unique(trimmed);
                }
                push_unique(app_token);
            }
        } else if let Some((prefix, suffix)) = without_exe.split_once('.') {
            // Browser/Electron hashed AUMID: "AppName.HASH12345"
            let looks_like_hash = suffix.len() >= 8
                && suffix
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
            if looks_like_hash && !prefix.is_empty() {
                push_unique(prefix);
            } else {
                push_unique(without_exe);
            }
        } else {
            push_unique(without_exe);
        }

        if let Some(app_id) = after_bang {
            if app_id.len() >= 3 && app_id != "app" {
                push_unique(app_id);
            }
        }
    }

    // 4. Platform key hint for native desktop apps
    match source_key.trim().to_lowercase().as_str() {
        "spotify" => push_unique("spotify"),
        "apple-music" => push_unique("applemusic"),
        "tidal" => push_unique("tidal"),
        "deezer" => push_unique("deezer"),
        "vlc" => push_unique("vlc"),
        "foobar" => push_unique("foobar2000"),
        "musicbee" => push_unique("musicbee"),
        _ => {}
    }

    hints
}

fn process_exe_stem(process_path: &str) -> String {
    let base = process_path
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(process_path)
        .to_lowercase();
    base.strip_suffix(".exe").unwrap_or(&base).to_string()
}

/// Pure, testable window matcher: picks the exact top-level window for the playing media
/// session (preferring matching process + track/platform title over unrelated browser windows).
pub fn resolve_media_window(
    source_app: &str,
    source_key: &str,
    source_label: &str,
    track_title: &str,
    candidates: &[WindowCandidate],
) -> Option<isize> {
    let proc_hints = parse_process_hints_from_aumid(source_app, source_key);
    let label_needle = source_label.trim().to_lowercase();
    let track_needle = track_title.trim().to_lowercase();

    let mut best: Option<(i32, isize)> = None;

    for cand in candidates {
        let stem = process_exe_stem(&cand.process_path);
        if stem == "naphisle" {
            continue;
        }
        let title_lower = cand.title.to_lowercase();

        let proc_match = proc_hints
            .iter()
            .any(|h| stem == *h || stem.contains(h) || h.contains(&stem) && stem.len() >= 3);
        let track_match = track_needle.len() >= 2 && title_lower.contains(&track_needle);
        let label_match = label_needle.len() >= 2 && title_lower.contains(&label_needle);

        if !proc_match && !track_match && !label_match {
            continue;
        }

        let mut score = 0;
        if proc_match {
            score += 100;
        }
        if track_match {
            score += 80;
        }
        if label_match {
            score += 60;
        }
        if !cand.minimized {
            score += 5;
        }

        match best {
            Some((best_score, _)) if score <= best_score => {}
            _ => best = Some((score, cand.hwnd)),
        }
    }

    best.map(|(_, hwnd)| hwnd)
}

pub fn platform_fallback_url(source_key: &str) -> Option<&'static str> {
    match source_key.trim().to_lowercase().as_str() {
        "youtube-music" => Some("https://music.youtube.com"),
        "youtube" => Some("https://www.youtube.com"),
        "spotify" => Some("https://open.spotify.com"),
        "apple-music" => Some("https://music.apple.com"),
        "soundcloud" => Some("https://soundcloud.com"),
        "tidal" => Some("https://listen.tidal.com"),
        "deezer" => Some("https://www.deezer.com"),
        "twitch" => Some("https://www.twitch.tv"),
        "netflix" => Some("https://www.netflix.com"),
        _ => None,
    }
}

#[cfg(windows)]
fn enumerate_visible_windows() -> Vec<WindowCandidate> {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsIconic,
        IsWindowVisible,
    };

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let list = &mut *(lparam.0 as *mut Vec<WindowCandidate>);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let text_len = GetWindowTextLengthW(hwnd);
        if text_len <= 0 {
            return BOOL(1);
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return BOOL(1);
        }
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return BOOL(1);
        };
        let mut pbuf = [0u16; 512];
        let mut plen = pbuf.len() as u32;
        let proc_path = if QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(pbuf.as_mut_ptr()),
            &mut plen,
        )
        .is_ok()
        {
            String::from_utf16_lossy(&pbuf[..plen as usize])
        } else {
            String::new()
        };
        let _ = CloseHandle(handle);

        if proc_path.is_empty() {
            return BOOL(1);
        }

        let mut tbuf = vec![0u16; (text_len as usize) + 1];
        let read = GetWindowTextW(hwnd, &mut tbuf) as usize;
        let title = String::from_utf16_lossy(&tbuf[..read]);
        let minimized = IsIconic(hwnd).as_bool();

        list.push(WindowCandidate {
            hwnd: hwnd.0 as isize,
            process_path: proc_path,
            title,
            minimized,
        });
        BOOL(1)
    }

    let mut out = Vec::new();
    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut out as *mut _ as isize));
    }
    out
}

/// Reliably brings a target HWND to the foreground even when invoked from a
/// `WS_EX_NOACTIVATE` overlay window by temporarily attaching to the foreground thread.
#[cfg(windows)]
fn activate_hwnd(raw_hwnd: isize) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
    use windows::Win32::UI::WindowsAndMessaging::{
        AllowSetForegroundWindow, BringWindowToTop, GetForegroundWindow, GetWindowThreadProcessId,
        IsIconic, SetForegroundWindow, ShowWindow, ASFW_ANY, SW_RESTORE, SW_SHOW,
    };

    let hwnd = HWND(raw_hwnd as *mut std::ffi::c_void);
    unsafe {
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        } else {
            let _ = ShowWindow(hwnd, SW_SHOW);
        }
        let _ = AllowSetForegroundWindow(ASFW_ANY);

        let fg = GetForegroundWindow();
        let fg_tid = if !fg.0.is_null() {
            GetWindowThreadProcessId(fg, None)
        } else {
            0
        };
        let cur_tid = GetCurrentThreadId();
        let attached = fg_tid != 0 && fg_tid != cur_tid && AttachThreadInput(cur_tid, fg_tid, true).as_bool();

        let _ = BringWindowToTop(hwnd);
        let ok = SetForegroundWindow(hwnd).as_bool();

        if attached {
            let _ = AttachThreadInput(cur_tid, fg_tid, false);
        }
        ok
    }
}

#[cfg(windows)]
fn shell_open_target(target: &str) -> bool {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let verb: Vec<u16> = OsStr::new("open").encode_wide().chain(std::iter::once(0)).collect();
    let target_w: Vec<u16> = OsStr::new(target).encode_wide().chain(std::iter::once(0)).collect();
    unsafe {
        let res = ShellExecuteW(
            None,
            PCWSTR(verb.as_ptr()),
            PCWSTR(target_w.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        );
        (res.0 as isize) > 32
    }
}

#[cfg(windows)]
pub fn focus_media_target(
    source_app: &str,
    source_key: &str,
    source_label: &str,
    track_title: &str,
) -> bool {
    let candidates = enumerate_visible_windows();
    if let Some(hwnd) = resolve_media_window(source_app, source_key, source_label, track_title, &candidates) {
        if activate_hwnd(hwnd) {
            return true;
        }
    }

    // Fallback 1: wake tray-minimized UWP / Store / registered AUMID apps
    if !source_app.trim().is_empty() && source_app.contains('!') {
        let apps_folder = format!("shell:AppsFolder\\{}", source_app.trim());
        if shell_open_target(&apps_folder) {
            return true;
        }
    }

    // Fallback 2: open platform web app if no window is open
    if let Some(url) = platform_fallback_url(source_key) {
        return shell_open_target(url);
    }

    false
}

#[cfg(not(windows))]
pub fn focus_media_target(
    _source_app: &str,
    _source_key: &str,
    _source_label: &str,
    _track_title: &str,
) -> bool {
    false
}

#[cfg(windows)]
pub fn focus_window_by_process_hint(hint: &str) -> bool {
    let candidates = enumerate_visible_windows();
    if let Some(hwnd) = resolve_media_window(hint, "", hint, "", &candidates) {
        return activate_hwnd(hwnd);
    }
    false
}

#[cfg(not(windows))]
pub fn focus_window_by_process_hint(_hint: &str) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edge_reveal_strip_rejects_browser_tab_bar_y_offset() {
        let mon = MonitorRect {
            handle: 1,
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
            dpi_scale: 1.0,
        };
        assert!(is_cursor_in_edge_reveal_strip((960, 0), mon, "top"));
        assert!(is_cursor_in_edge_reveal_strip((960, 2), mon, "top"));
        assert!(!is_cursor_in_edge_reveal_strip((960, 14), mon, "top"));
        assert!(!is_cursor_in_edge_reveal_strip((960, 22), mon, "top"));
    }

    #[test]
    fn floating_edge_reveal_bridge_includes_top_strip_to_prevent_flicker() {
        let mon = MonitorRect {
            handle: 1,
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
            dpi_scale: 1.0,
        };
        let s = NaphIsleSettings {
            shape: "floating".into(),
            edge: "top".into(),
            ..Default::default()
        };
        let bounds = ActiveIslandBounds {
            expanded: false,
            width: 204.0,
            height: 34.0,
        };
        let (_, top_bridged, _, bottom_bridged) =
            compute_active_pill_physical_rect(mon, &s, bounds, true);
        assert_eq!(top_bridged, 0);
        assert!(bottom_bridged >= 42);
    }

    #[test]
    fn aumid_parser_and_media_window_resolver_handle_browsers_uwp_and_native_players() {
        // Hashed Brave AUMID + multiple Brave windows -> picks exact YouTube Music window
        let brave_hints = parse_process_hints_from_aumid("Brave.73JC4XTNWSM2MKX5MFGE3OWI3I", "youtube-music");
        assert!(brave_hints.iter().any(|h| h == "brave"));

        let candidates = vec![
            WindowCandidate {
                hwnd: 101,
                process_path: r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe".into(),
                title: "GitHub - Brave".into(),
                minimized: false,
            },
            WindowCandidate {
                hwnd: 202,
                process_path: r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe".into(),
                title: "the cure - YouTube Music - Brave".into(),
                minimized: true,
            },
            WindowCandidate {
                hwnd: 303,
                process_path: r"C:\Users\User\AppData\Roaming\Spotify\Spotify.exe".into(),
                title: "Spotify Premium".into(),
                minimized: false,
            },
            WindowCandidate {
                hwnd: 404,
                process_path: r"C:\Program Files\WindowsApps\AppleInc.AppleMusicWin\AppleMusic.exe".into(),
                title: "Apple Music".into(),
                minimized: false,
            },
        ];

        assert_eq!(
            resolve_media_window(
                "Brave.73JC4XTNWSM2MKX5MFGE3OWI3I",
                "youtube-music",
                "YouTube Music",
                "the cure",
                &candidates
            ),
            Some(202)
        );
        assert_eq!(
            resolve_media_window(
                "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify",
                "spotify",
                "Spotify",
                "Blinding Lights",
                &candidates
            ),
            Some(303)
        );
        assert_eq!(
            resolve_media_window(
                "AppleInc.AppleMusicWin_nzyj5cx40ttqa!App",
                "apple-music",
                "Apple Music",
                "Drivers License",
                &candidates
            ),
            Some(404)
        );
    }

    #[test]
    fn classify_auto_hide_distinguishes_fullscreen_from_maximized_and_floating() {
        let mon = MonitorRect {
            handle: 1,
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1080,
            dpi_scale: 1.0,
        };

        // 1. Exclusive D3D game -> Fullscreen
        assert_eq!(
            classify_auto_hide_mode(
                ForegroundWindowMetrics {
                    is_d3d_or_busy_fullscreen: true,
                    is_zoomed: false,
                    has_caption_or_frame: false,
                    win_rect: (0, 0, 1920, 1080),
                },
                mon,
                "top",
                true,
                true
            ),
            AutoHideMode::Fullscreen
        );

        // 2. Borderless F11 browser / fullscreen video -> Fullscreen
        assert_eq!(
            classify_auto_hide_mode(
                ForegroundWindowMetrics {
                    is_d3d_or_busy_fullscreen: false,
                    is_zoomed: true,
                    has_caption_or_frame: false,
                    win_rect: (0, 0, 1920, 1080),
                },
                mon,
                "top",
                true,
                true
            ),
            AutoHideMode::Fullscreen
        );

        // 3. Maximized Chrome with auto-hidden Windows taskbar (covers full monitor but keeps caption/frame) -> Maximized
        assert_eq!(
            classify_auto_hide_mode(
                ForegroundWindowMetrics {
                    is_d3d_or_busy_fullscreen: false,
                    is_zoomed: true,
                    has_caption_or_frame: true,
                    win_rect: (-8, -8, 1928, 1088),
                },
                mon,
                "top",
                true,
                true
            ),
            AutoHideMode::Maximized
        );

        // 4. Standard maximized app above taskbar -> Maximized
        assert_eq!(
            classify_auto_hide_mode(
                ForegroundWindowMetrics {
                    is_d3d_or_busy_fullscreen: false,
                    is_zoomed: true,
                    has_caption_or_frame: true,
                    win_rect: (-8, -8, 1928, 1040),
                },
                mon,
                "top",
                true,
                true
            ),
            AutoHideMode::Maximized
        );

        // 5. Floating window away from docked edge -> Visible
        assert_eq!(
            classify_auto_hide_mode(
                ForegroundWindowMetrics {
                    is_d3d_or_busy_fullscreen: false,
                    is_zoomed: false,
                    has_caption_or_frame: true,
                    win_rect: (200, 120, 1400, 900),
                },
                mon,
                "top",
                true,
                true
            ),
            AutoHideMode::Visible
        );

        // 6. Maximized ignored when hide_on_maximized = false
        assert_eq!(
            classify_auto_hide_mode(
                ForegroundWindowMetrics {
                    is_d3d_or_busy_fullscreen: false,
                    is_zoomed: true,
                    has_caption_or_frame: true,
                    win_rect: (-8, -8, 1928, 1040),
                },
                mon,
                "top",
                true,
                false
            ),
            AutoHideMode::Visible
        );
    }

    #[test]
    fn drag_wake_tracker_wakes_for_explorer_drag_and_ignores_tab_bar_and_fullscreen() {
        let mut tracker = DragWakeTracker::default();
        // Starting drag in browser tab bar (in_edge_band = true) never wakes drop-zone
        assert!(!tracker.update(true, true, true, true));
        assert!(!tracker.update(true, true, true, true));
        // Release
        assert!(!tracker.update(false, false, false, true));

        // Starting drag in File Explorer body (in_edge_band = false), moving into wake zone
        assert!(!tracker.update(true, false, false, true));
        assert!(tracker.update(true, true, true, true));
        // Blocked during true fullscreen (allowed = false)
        assert!(!tracker.update(true, true, true, false));
        // Release resets
        assert!(!tracker.update(false, true, true, true));
    }

    #[test]
    fn monitor_geometry_sig_detects_dpi_and_resolution_changes() {
        let a = MonitorRect {
            handle: 1,
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1200,
            dpi_scale: 1.25,
        };
        let mut b = a;
        assert_eq!(a.geometry_sig(), b.geometry_sig());
        b.dpi_scale = 1.5;
        assert_ne!(a.geometry_sig(), b.geometry_sig());
        b.dpi_scale = 1.25;
        b.right = 2560;
        assert_ne!(a.geometry_sig(), b.geometry_sig());
    }
}
