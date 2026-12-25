use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

fn icon_cache() -> &'static Mutex<HashMap<String, Option<String>>> {
    static CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn app_name_icon_cache() -> &'static Mutex<HashMap<String, String>> {
    static CACHE: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Extract the real native Windows icon from an `.exe` path as a cached
/// `data:image/png;base64,...` URI. Returns `None` if Windows denies access.
#[cfg(windows)]
pub fn extract_exe_icon_data_url(exe_path: &str) -> Option<String> {
    if exe_path.is_empty() {
        return None;
    }
    let key = exe_path.to_lowercase();
    if let Ok(cache) = icon_cache().lock() {
        if let Some(hit) = cache.get(&key) {
            return hit.clone();
        }
    }

    let extracted = extract_icon_png_inner(exe_path);
    if let Ok(mut cache) = icon_cache().lock() {
        if cache.len() > 160 {
            cache.clear();
        }
        cache.insert(key, extracted.clone());
    }
    extracted
}

#[cfg(not(windows))]
pub fn extract_exe_icon_data_url(_exe_path: &str) -> Option<String> {
    None
}

/// Resolve the real native Windows `.exe` icon for a notifying app name (e.g. "Discord",
/// "Google Chrome", "Microsoft Teams", "Outlook", "Phone Link", "Spotify", "NaphIsle")
/// by checking the current executable, running processes, and Windows `App Paths` registry keys.
#[cfg(windows)]
pub fn resolve_app_icon_data_url(app_name: &str) -> Option<String> {
    let trimmed = app_name.trim();
    if trimmed.is_empty() {
        return None;
    }
    let cache_key = trimmed.to_lowercase();
    if let Ok(cache) = app_name_icon_cache().lock() {
        if let Some(hit) = cache.get(&cache_key) {
            return Some(hit.clone());
        }
    }

    let resolved = resolve_exe_for_app_name(trimmed)
        .and_then(|exe| extract_exe_icon_data_url(&exe));

    if let Some(ref url) = resolved {
        if let Ok(mut cache) = app_name_icon_cache().lock() {
            if cache.len() > 128 {
                cache.clear();
            }
            cache.insert(cache_key, url.clone());
        }
    }
    resolved
}

#[cfg(not(windows))]
pub fn resolve_app_icon_data_url(_app_name: &str) -> Option<String> {
    None
}

#[cfg(windows)]
fn candidate_exe_stems(app_name: &str) -> Vec<String> {
    let lower = app_name.trim().to_lowercase();
    let mut stems = Vec::new();
    match lower.as_str() {
        s if s.contains("chrome") => stems.extend(["chrome", "googlechrome"]),
        s if s.contains("brave") => stems.push("brave"),
        s if s.contains("edge") => stems.push("msedge"),
        s if s.contains("firefox") => stems.push("firefox"),
        s if s.contains("discord") => stems.push("discord"),
        s if s.contains("teams") => stems.extend(["ms-teams", "teams"]),
        s if s.contains("outlook") => stems.extend(["olk", "outlook"]),
        s if s.contains("phone link") || s.contains("phone-link") => {
            stems.extend(["phoneexperiencehost", "yourphone"])
        }
        s if s.contains("spotify") => stems.push("spotify"),
        s if s.contains("slack") => stems.push("slack"),
        s if s.contains("telegram") => stems.push("telegram"),
        s if s.contains("whatsapp") => stems.push("whatsapp"),
        s if s.contains("steam") => stems.push("steam"),
        s if s.contains("vs code") || s.contains("visual studio code") => stems.push("code"),
        s if s.contains("cursor") => stems.push("cursor"),
        s if s.contains("windsurf") => stems.push("windsurf"),
        s if s.contains("terminal") => stems.push("windowsterminal"),
        s if s.contains("notion") => stems.push("notion"),
        s if s.contains("obsidian") => stems.push("obsidian"),
        _ => {}
    }

    let compact: String = lower
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();
    let mut out: Vec<String> = stems.into_iter().map(String::from).collect();
    if !compact.is_empty() && !out.contains(&compact) {
        out.push(compact);
    }
    for word in lower.split(|c: char| !c.is_ascii_alphanumeric()) {
        if word.len() >= 3 && !matches!(word, "microsoft" | "google" | "windows" | "app") {
            let w = word.to_string();
            if !out.contains(&w) {
                out.push(w);
            }
        }
    }
    out
}

#[cfg(windows)]
fn resolve_exe_for_app_name(app_name: &str) -> Option<String> {
    let lower = app_name.trim().to_lowercase();
    if lower.contains("naphisle") {
        if let Ok(cur) = std::env::current_exe() {
            return Some(cur.to_string_lossy().to_string());
        }
    }

    let stems = candidate_exe_stems(app_name);
    if stems.is_empty() {
        return None;
    }

    if let Some(running_exe) = find_running_process_exe(&stems) {
        return Some(running_exe);
    }

    find_registry_app_path(&stems)
}

#[cfg(windows)]
fn find_running_process_exe(stems: &[String]) -> Option<String> {
    use std::path::Path;
    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0).ok()?;
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };

        let mut found = None;
        if Process32FirstW(snap, &mut entry).is_ok() {
            loop {
                let len = entry
                    .szExeFile
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(entry.szExeFile.len());
                let exe_name = String::from_utf16_lossy(&entry.szExeFile[..len]).to_lowercase();
                let stem = exe_name.trim_end_matches(".exe");
                if stems.iter().any(|s| stem == s || stem.starts_with(s)) {
                    if let Ok(proc_handle) =
                        OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, entry.th32ProcessID)
                    {
                        let mut buf = [0u16; 512];
                        let mut size = buf.len() as u32;
                        if QueryFullProcessImageNameW(
                            proc_handle,
                            PROCESS_NAME_FORMAT(0),
                            PWSTR(buf.as_mut_ptr()),
                            &mut size,
                        )
                        .is_ok()
                            && size > 0
                        {
                            let full = String::from_utf16_lossy(&buf[..size as usize]);
                            if Path::new(&full).exists() {
                                found = Some(full);
                            }
                        }
                        let _ = CloseHandle(proc_handle);
                    }
                    if found.is_some() {
                        break;
                    }
                }
                if Process32NextW(snap, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);
        found
    }
}

#[cfg(windows)]
fn find_registry_app_path(stems: &[String]) -> Option<String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;
    use windows::core::PCWSTR;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE,
        KEY_READ, REG_VALUE_TYPE,
    };

    for root in [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE] {
        for stem in stems {
            let subkey = format!(
                "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\{stem}.exe"
            );
            let wide: Vec<u16> = OsStr::new(&subkey)
                .encode_wide()
                .chain(std::iter::once(0))
                .collect();
            unsafe {
                let mut hkey = HKEY::default();
                if RegOpenKeyExW(root, PCWSTR(wide.as_ptr()), 0, KEY_READ, &mut hkey).is_ok() {
                    let mut val_type = REG_VALUE_TYPE(0);
                    let mut buf = vec![0u8; 1024];
                    let mut len = buf.len() as u32;
                    let ok = RegQueryValueExW(
                        hkey,
                        PCWSTR::null(),
                        None,
                        Some(&mut val_type),
                        Some(buf.as_mut_ptr()),
                        Some(&mut len),
                    )
                    .is_ok();
                    let _ = RegCloseKey(hkey);
                    if ok && len >= 2 {
                        let u16s: Vec<u16> = buf[..len as usize]
                            .as_chunks::<2>()
                            .0
                            .iter()
                            .map(|c| u16::from_le_bytes([c[0], c[1]]))
                            .collect();
                        let nul = u16s.iter().position(|&c| c == 0).unwrap_or(u16s.len());
                        let raw = String::from_utf16_lossy(&u16s[..nul]);
                        let cleaned = raw.trim().trim_matches('"').to_string();
                        if !cleaned.is_empty() && Path::new(&cleaned).exists() {
                            return Some(cleaned);
                        }
                    }
                }
            }
        }
    }
    None
}

#[cfg(windows)]
fn extract_icon_png_inner(exe_path: &str) -> Option<String> {
    use std::ffi::OsStr;
    use std::io::Cursor;
    use std::os::windows::ffi::OsStrExt;

    use base64::Engine;
    use image::{ImageFormat, RgbaImage};
    use windows::core::PCWSTR;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HGDIOBJ,
    };
    use windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES;
    use windows::Win32::UI::Shell::{SHGetFileInfoW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON};
    use windows::Win32::UI::WindowsAndMessaging::{DestroyIcon, GetIconInfo, ICONINFO};

    let wide: Vec<u16> = OsStr::new(exe_path)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    unsafe {
        let mut shfi = SHFILEINFOW::default();
        let res = SHGetFileInfoW(
            PCWSTR(wide.as_ptr()),
            FILE_FLAGS_AND_ATTRIBUTES(0),
            Some(&mut shfi),
            std::mem::size_of::<SHFILEINFOW>() as u32,
            SHGFI_ICON | SHGFI_LARGEICON,
        );
        if res == 0 || shfi.hIcon.is_invalid() {
            return None;
        }
        let hicon = shfi.hIcon;

        let mut icon_info = ICONINFO::default();
        if GetIconInfo(hicon, &mut icon_info).is_err() {
            let _ = DestroyIcon(hicon);
            return None;
        }

        let mut bm = BITMAP::default();
        let hbm_color = icon_info.hbmColor;
        let hbm_mask = icon_info.hbmMask;

        let got_obj = !hbm_color.is_invalid()
            && GetObjectW(
                HGDIOBJ(hbm_color.0),
                std::mem::size_of::<BITMAP>() as i32,
                Some(&mut bm as *mut BITMAP as *mut _),
            ) > 0;

        let mut result_url = None;
        if got_obj && bm.bmWidth > 0 && bm.bmHeight > 0 {
            let width = bm.bmWidth as u32;
            let height = bm.bmHeight.unsigned_abs();
            let hdc = CreateCompatibleDC(None);
            if !hdc.is_invalid() {
                let mut bmi = BITMAPINFO {
                    bmiHeader: BITMAPINFOHEADER {
                        biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                        biWidth: width as i32,
                        biHeight: -(height as i32), // top-down DIB
                        biPlanes: 1,
                        biBitCount: 32,
                        biCompression: BI_RGB.0,
                        ..Default::default()
                    },
                    ..Default::default()
                };

                let mut bgra = vec![0u8; (width * height * 4) as usize];
                let lines = GetDIBits(
                    hdc,
                    hbm_color,
                    0,
                    height,
                    Some(bgra.as_mut_ptr() as *mut _),
                    &mut bmi,
                    DIB_RGB_COLORS,
                );
                let _ = DeleteDC(hdc);

                if lines > 0 {
                    let (bgra_pixels, _) = bgra.as_chunks::<4>();
                    let has_alpha = bgra_pixels.iter().any(|p| p[3] != 0);
                    let mut rgba = vec![0u8; bgra.len()];
                    let (rgba_pixels, _) = rgba.as_chunks_mut::<4>();
                    for (src, dst) in bgra_pixels.iter().zip(rgba_pixels.iter_mut()) {
                        dst[0] = src[2]; // R
                        dst[1] = src[1]; // G
                        dst[2] = src[0]; // B
                        dst[3] = if has_alpha { src[3] } else { 255 };
                    }

                    if let Some(img) = RgbaImage::from_raw(width, height, rgba) {
                        let mut png_bytes = Cursor::new(Vec::new());
                        if img.write_to(&mut png_bytes, ImageFormat::Png).is_ok() {
                            let b64 = base64::engine::general_purpose::STANDARD
                                .encode(png_bytes.into_inner());
                            result_url = Some(format!("data:image/png;base64,{b64}"));
                        }
                    }
                }
            }
        }

        if !hbm_color.is_invalid() {
            let _ = DeleteObject(HGDIOBJ(hbm_color.0));
        }
        if !hbm_mask.is_invalid() {
            let _ = DeleteObject(HGDIOBJ(hbm_mask.0));
        }
        let _ = DestroyIcon(hicon);

        result_url
    }
}
