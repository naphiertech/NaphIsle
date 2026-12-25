use crate::models::PrivacyDotsState;

/// Pure session check: a ConsentStore entry is active when Windows wrote a
/// non-zero `LastUsedTimeStart` and `LastUsedTimeStop` is either `0` or not
/// yet created (first-ever active session).
pub fn is_registry_session_active(start: Option<u64>, stop: Option<u64>) -> bool {
    start.unwrap_or(0) > 0 && stop.unwrap_or(0) == 0
}

/// Converts raw Registry subkeys (`C:#...#Discord.exe`, `Microsoft.WindowsCamera_8wekyb3d8bbwe`)
/// or process filenames (`brave.exe`) into clean human-readable app labels.
pub fn prettify_privacy_app_name(raw: &str) -> String {
    let segment = raw
        .rsplit(['#', '\\', '/'])
        .next()
        .unwrap_or(raw)
        .trim();
    let without_exe = segment
        .strip_suffix(".exe")
        .or_else(|| segment.strip_suffix(".EXE"))
        .unwrap_or(segment);

    // Strip Store PackageFamilyName publisher suffix (`_8wekyb3d8bbwe`)
    let before_pkg_hash = match without_pkg_hash(without_exe) {
        Some(stem) => stem,
        None => without_exe,
    };

    let lower = before_pkg_hash.to_lowercase();
    match lower.as_str() {
        "microsoft.windowscamera" | "windowscamera" => return "Camera".into(),
        "microsoft.screensketch" | "screensketch" => return "Snipping Tool".into(),
        "microsoft.teams" | "msteams" | "ms-teams" => return "Microsoft Teams".into(),
        "microsoft.windowssoundrecorder" | "soundrecorder" => return "Voice Recorder".into(),
        "windows.immersivecontrolpanel" => return "Windows Settings".into(),
        "msedge" => return "Edge".into(),
        "brave" => return "Brave".into(),
        "chrome" => return "Chrome".into(),
        "firefox" => return "Firefox".into(),
        "discord" => return "Discord".into(),
        "obs64" | "obs32" => return "OBS Studio".into(),
        "zoom" => return "Zoom".into(),
        "whatsapp" => return "WhatsApp".into(),
        "telegram" => return "Telegram".into(),
        "mediasdk_server" => return "TikTok LIVE Studio".into(),
        _ => {}
    }

    // For `Vendor.AppName` Store identifiers, prefer the AppName token
    let cleaned = if let Some((_, app_token)) = before_pkg_hash.rsplit_once('.') {
        if app_token.len() >= 2 {
            app_token
        } else {
            before_pkg_hash
        }
    } else {
        before_pkg_hash
    };

    let mut chars = cleaned.chars();
    match chars.next() {
        Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
        None => "App".into(),
    }
}

fn without_pkg_hash(input: &str) -> Option<&str> {
    let (prefix, hash) = input.rsplit_once('_')?;
    // Publisher IDs are 13 lowercase alphanumeric chars (e.g. 8wekyb3d8bbwe)
    if hash.len() == 13 && hash.bytes().all(|b| b.is_ascii_alphanumeric()) && !prefix.is_empty() {
        Some(prefix)
    } else {
        None
    }
}

fn is_ignored_app(raw: &str, friendly: &str, ignored: &[String]) -> bool {
    ignored.iter().any(|ig| {
        ig.eq_ignore_ascii_case(friendly) || ig.eq_ignore_ascii_case(raw)
    })
}

fn push_unique_app(raw: &str, ignored: &[String], out: &mut Vec<String>) {
    let friendly = prettify_privacy_app_name(raw);
    if friendly.eq_ignore_ascii_case("naphisle") {
        return;
    }
    if is_ignored_app(raw, &friendly, ignored) {
        return;
    }
    if !out.iter().any(|existing| existing.eq_ignore_ascii_case(&friendly)) {
        out.push(friendly);
    }
}

#[cfg(windows)]
fn scan_capability_store(capability: &str, ignored: &[String]) -> Vec<String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::{ERROR_MORE_DATA, ERROR_NO_MORE_ITEMS};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER,
        HKEY_LOCAL_MACHINE, KEY_READ, REG_VALUE_TYPE,
    };

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    fn read_qword(hkey: HKEY, name: &str) -> Option<u64> {
        let wide = to_wide(name);
        let mut data: u64 = 0;
        let mut size = std::mem::size_of::<u64>() as u32;
        let mut kind = REG_VALUE_TYPE::default();
        let status = unsafe {
            RegQueryValueExW(
                hkey,
                PCWSTR(wide.as_ptr()),
                None,
                Some(&mut kind),
                Some(&mut data as *mut u64 as *mut u8),
                Some(&mut size),
            )
        };
        if status.is_ok() {
            Some(data)
        } else {
            None
        }
    }

    fn scan_parent(root: HKEY, path: &str, ignored: &[String], out: &mut Vec<String>) {
        let wide = to_wide(path);
        let mut parent = HKEY::default();
        let status = unsafe {
            RegOpenKeyExW(root, PCWSTR(wide.as_ptr()), 0, KEY_READ, &mut parent)
        };
        if status.is_err() {
            return;
        }

        let mut index = 0u32;
        let mut buf = vec![0u16; 1024];
        loop {
            let mut len = buf.len() as u32;
            let res = unsafe {
                RegEnumKeyExW(
                    parent,
                    index,
                    PWSTR(buf.as_mut_ptr()),
                    &mut len,
                    None,
                    PWSTR::null(),
                    None,
                    None,
                )
            };
            if res == ERROR_NO_MORE_ITEMS {
                break;
            }
            if res == ERROR_MORE_DATA {
                if buf.len() < 8192 {
                    buf.resize(buf.len() * 2, 0);
                    continue;
                }
                index += 1;
                continue;
            }
            if res.is_err() {
                break;
            }
            index += 1;
            let subname = String::from_utf16_lossy(&buf[..len as usize]);
            if subname.eq_ignore_ascii_case("NonPackaged") {
                continue;
            }
            let child_path = format!("{path}\\{subname}");
            let child_wide = to_wide(&child_path);
            let mut child = HKEY::default();
            if unsafe {
                RegOpenKeyExW(root, PCWSTR(child_wide.as_ptr()), 0, KEY_READ, &mut child)
            }
            .is_ok()
            {
                let start = read_qword(child, "LastUsedTimeStart");
                let stop = read_qword(child, "LastUsedTimeStop");
                let _ = unsafe { RegCloseKey(child) };

                if is_registry_session_active(start, stop) {
                    push_unique_app(&subname, ignored, out);
                }
            }
        }
        let _ = unsafe { RegCloseKey(parent) };
    }

    let base_hkcu = format!(
        "Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\{capability}"
    );
    let non_packaged_hkcu = format!("{base_hkcu}\\NonPackaged");
    let base_hklm = format!(
        "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\{capability}"
    );
    let non_packaged_hklm = format!("{base_hklm}\\NonPackaged");

    let mut active = Vec::new();
    scan_parent(HKEY_CURRENT_USER, &base_hkcu, ignored, &mut active);
    scan_parent(HKEY_CURRENT_USER, &non_packaged_hkcu, ignored, &mut active);
    scan_parent(HKEY_LOCAL_MACHINE, &base_hklm, ignored, &mut active);
    scan_parent(HKEY_LOCAL_MACHINE, &non_packaged_hklm, ignored, &mut active);
    active
}

/// Real-time WASAPI capture-session scanner for active microphones (catches apps
/// immediately even when CapabilityAccessManager registry timestamps lag or omit entries).
#[cfg(windows)]
fn scan_active_wasapi_capture_apps(ignored: &[String], out: &mut Vec<String>) {
    use windows::core::Interface;
    use windows::Win32::Media::Audio::{
        eCapture, AudioSessionStateActive, IAudioSessionControl2, IAudioSessionManager2,
        IMMDeviceEnumerator, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    struct ComGuard(bool);
    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    let _com = ComGuard(unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok());
    let own_pid = std::process::id();

    unsafe {
        let Ok(enumerator): Result<IMMDeviceEnumerator, _> =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
        else {
            return;
        };
        let Ok(collection) = enumerator.EnumAudioEndpoints(eCapture, DEVICE_STATE_ACTIVE) else {
            return;
        };
        let count = collection.GetCount().unwrap_or(0);
        for dev_idx in 0..count {
            let Ok(device) = collection.Item(dev_idx) else {
                continue;
            };
            let Ok(mgr) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                continue;
            };
            let Ok(sessions) = mgr.GetSessionEnumerator() else {
                continue;
            };
            let sess_count = sessions.GetCount().unwrap_or(0);
            for i in 0..sess_count {
                let Ok(ctrl) = sessions.GetSession(i) else {
                    continue;
                };
                if ctrl.GetState().ok() != Some(AudioSessionStateActive) {
                    continue;
                }
                let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                let pid = ctrl2.GetProcessId().unwrap_or(0);
                if pid == 0 || pid == own_pid {
                    continue;
                }
                let (exe_name, _) = crate::audio::process_info_for_pid(pid);
                if !exe_name.is_empty() && !exe_name.eq_ignore_ascii_case("System") {
                    push_unique_app(&exe_name, ignored, out);
                }
            }
        }
    }
}

/// Detects the built-in Windows Camera app (`WindowsCamera.exe`) when actively open
/// and visible (locale-independent via `EnumChildWindows` inside `ApplicationFrameHost.exe`),
/// covering Windows 11 builds where `Microsoft.WindowsCamera` omits `LastUsedTimeStart`.
#[cfg(windows)]
fn detect_active_windows_camera(ignored: &[String], out: &mut Vec<String>) {
    use std::collections::HashSet;
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM};
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumChildWindows, EnumWindows, GetWindowThreadProcessId, IsIconic, IsWindowVisible,
    };

    let mut cam_pids: HashSet<u32> = HashSet::new();
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return;
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        if Process32FirstW(snap, &mut entry).is_ok() {
            loop {
                let len = entry
                    .szExeFile
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(entry.szExeFile.len());
                let exe = String::from_utf16_lossy(&entry.szExeFile[..len]);
                if exe.eq_ignore_ascii_case("WindowsCamera.exe") {
                    cam_pids.insert(entry.th32ProcessID);
                }
                if Process32NextW(snap, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);
    }

    if cam_pids.is_empty() {
        return;
    }

    struct SearchCtx<'a> {
        cam_pids: &'a HashSet<u32>,
        found: bool,
    }

    unsafe extern "system" fn child_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut SearchCtx<'_>);
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if ctx.cam_pids.contains(&pid) {
            ctx.found = true;
            return BOOL(0);
        }
        BOOL(1)
    }

    unsafe extern "system" fn top_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut SearchCtx<'_>);
        if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if ctx.cam_pids.contains(&pid) {
            ctx.found = true;
            return BOOL(0);
        }
        let _ = EnumChildWindows(hwnd, Some(child_cb), lparam);
        if ctx.found {
            BOOL(0)
        } else {
            BOOL(1)
        }
    }

    let mut ctx = SearchCtx {
        cam_pids: &cam_pids,
        found: false,
    };
    unsafe {
        let _ = EnumWindows(Some(top_cb), LPARAM(&mut ctx as *mut _ as isize));
    }

    if ctx.found {
        push_unique_app("Microsoft.WindowsCamera_8wekyb3d8bbwe", ignored, out);
    }
}

fn browser_proc_needle(friendly: &str) -> Option<&'static str> {
    match friendly.to_lowercase().as_str() {
        "brave" => Some("brave"),
        "chrome" | "google chrome" => Some("chrome"),
        "edge" | "microsoft edge" => Some("msedge"),
        "firefox" => Some("firefox"),
        "opera" => Some("opera"),
        "vivaldi" => Some("vivaldi"),
        "arc" => Some("arc"),
        "zen" | "zen browser" => Some("zen"),
        _ => None,
    }
}

/// Resolves known web conferencing/call/recording sites from visible browser window
/// titles (e.g. `"Meet - abc-defg-hij - Brave"` -> `"Google Meet"`), falling back
/// to `browser_label` when no recognized web call tab is open.
pub fn resolve_browser_call_site(browser_label: &str, window_titles: &[String]) -> String {
    for title in window_titles {
        let lower = title.to_lowercase();
        if lower.contains("google meet")
            || lower.contains("meet.google.com")
            || lower.starts_with("meet - ")
            || lower.starts_with("meet – ")
            || lower.contains(" - meet - ")
        {
            return "Google Meet".into();
        }
        if lower.contains("zoom meeting")
            || lower.contains("zoom workplace")
            || lower.contains("zoom.us")
            || lower.starts_with("zoom - ")
        {
            return "Zoom".into();
        }
        if lower.contains("microsoft teams") || lower.contains("teams.microsoft") {
            return "Microsoft Teams".into();
        }
        if lower.contains("messenger") {
            return "Messenger".into();
        }
        if lower.contains("discord") {
            return "Discord".into();
        }
        if lower.contains("slack") {
            return "Slack".into();
        }
        if lower.contains("whatsapp") {
            return "WhatsApp".into();
        }
        if lower.contains("twitch") {
            return "Twitch".into();
        }
        if lower.contains("jitsi") {
            return "Jitsi Meet".into();
        }
        if lower.contains("webex") {
            return "Webex".into();
        }
        if lower.contains("loom") {
            return "Loom".into();
        }
        if lower.contains("streamyard") {
            return "StreamYard".into();
        }
        if lower.contains("whereby") {
            return "Whereby".into();
        }
    }
    browser_label.to_string()
}

#[cfg(windows)]
fn resolve_browser_entries(apps: &mut Vec<String>, ignored: &[String]) {
    use std::collections::HashMap;
    let mut titles_cache: HashMap<&'static str, Vec<String>> = HashMap::new();
    let mut resolved = Vec::with_capacity(apps.len());
    for app in apps.drain(..) {
        let next = if let Some(needle) = browser_proc_needle(&app) {
            let titles = titles_cache
                .entry(needle)
                .or_insert_with(|| crate::media::collect_browser_window_titles(needle));
            resolve_browser_call_site(&app, titles)
        } else {
            app
        };
        if ignored.iter().any(|ig| ig.eq_ignore_ascii_case(&next)) {
            continue;
        }
        if !resolved.iter().any(|e: &String| e.eq_ignore_ascii_case(&next)) {
            resolved.push(next);
        }
    }
    *apps = resolved;
}

#[cfg(windows)]
pub fn poll_privacy_dots(ignored_apps: &[String]) -> PrivacyDotsState {
    let mut mic_apps = scan_capability_store("microphone", ignored_apps);
    scan_active_wasapi_capture_apps(ignored_apps, &mut mic_apps);
    resolve_browser_entries(&mut mic_apps, ignored_apps);

    let mut cam_apps = scan_capability_store("webcam", ignored_apps);
    detect_active_windows_camera(ignored_apps, &mut cam_apps);
    resolve_browser_entries(&mut cam_apps, ignored_apps);

    PrivacyDotsState {
        mic_active: !mic_apps.is_empty(),
        mic_apps,
        cam_active: !cam_apps.is_empty(),
        cam_apps,
    }
}

#[cfg(not(windows))]
pub fn poll_privacy_dots(_ignored_apps: &[String]) -> PrivacyDotsState {
    PrivacyDotsState::default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registry_session_active_handles_first_run_missing_stop_and_closed_sessions() {
        assert!(!is_registry_session_active(None, None));
        assert!(!is_registry_session_active(Some(0), None));
        assert!(is_registry_session_active(Some(134_426_394_975_253_937), None));
        assert!(is_registry_session_active(Some(134_426_394_975_253_937), Some(0)));
        assert!(!is_registry_session_active(
            Some(134_426_394_975_253_937),
            Some(134_426_395_100_000_000)
        ));
    }

    #[test]
    fn prettify_privacy_app_name_formats_store_packages_and_desktop_paths() {
        assert_eq!(
            prettify_privacy_app_name("Microsoft.WindowsCamera_8wekyb3d8bbwe"),
            "Camera"
        );
        assert_eq!(
            prettify_privacy_app_name("Microsoft.ScreenSketch_8wekyb3d8bbwe"),
            "Snipping Tool"
        );
        assert_eq!(
            prettify_privacy_app_name(
                "C:#Users#User#AppData#Local#Discord#app-1.0.9256#Discord.exe"
            ),
            "Discord"
        );
        assert_eq!(prettify_privacy_app_name("brave.exe"), "Brave");
        assert_eq!(
            prettify_privacy_app_name("Vendor.CustomStudio_8wekyb3d8bbwe"),
            "CustomStudio"
        );
    }

    #[test]
    fn resolve_browser_call_site_detects_google_meet_zoom_and_falls_back_to_browser() {
        assert_eq!(
            resolve_browser_call_site(
                "Brave",
                &[
                    "GitHub - Brave".into(),
                    "Meet - abc-defg-hij - Brave".into()
                ]
            ),
            "Google Meet"
        );
        assert_eq!(
            resolve_browser_call_site("Chrome", &["Zoom Meeting - Google Chrome".into()]),
            "Zoom"
        );
        assert_eq!(
            resolve_browser_call_site("Edge", &["Messenger - Microsoft Edge".into()]),
            "Messenger"
        );
        assert_eq!(
            resolve_browser_call_site("Brave", &["Docs - Brave".into()]),
            "Brave"
        );
    }
}
