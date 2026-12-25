use crate::error::{AppResult, NaphIsleError};
use crate::icons::extract_exe_icon_data_url;
use crate::models::{AudioAppSession, AudioDevice, AudioState};

#[cfg(windows)]
struct ComGuard(bool);

#[cfg(windows)]
impl ComGuard {
    fn init() -> Self {
        use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
        let hr = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        Self(hr.is_ok())
    }
}

#[cfg(windows)]
impl Drop for ComGuard {
    fn drop(&mut self) {
        if self.0 {
            unsafe { windows::Win32::System::Com::CoUninitialize() };
        }
    }
}

/// Safely read a `CoTaskMemAlloc`-allocated `PWSTR` and free it via `CoTaskMemFree`
/// so WASAPI polling never leaks COM heap memory.
#[cfg(windows)]
unsafe fn take_pwstr_and_free(pwstr: windows::core::PWSTR) -> String {
    let text = pwstr.to_string().unwrap_or_default();
    if !pwstr.0.is_null() {
        windows::Win32::System::Com::CoTaskMemFree(Some(pwstr.0 as *const _));
    }
    text
}

/// Returns `(exe_filename, full_exe_path)` for a Windows PID.
#[cfg(windows)]
pub fn process_info_for_pid(pid: u32) -> (String, Option<String>) {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    if pid == 0 {
        return ("System".into(), None);
    }
    unsafe {
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return (format!("App {pid}"), None);
        };
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let info = if QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
        .is_ok()
        {
            let full = String::from_utf16_lossy(&buf[..len as usize]);
            let name = std::path::Path::new(&full)
                .file_name()
                .map(|f| f.to_string_lossy().to_string())
                .unwrap_or_else(|| full.clone());
            (name, Some(full))
        } else {
            (format!("App {pid}"), None)
        };
        let _ = CloseHandle(handle);
        info
    }
}

#[cfg(windows)]
fn icon_key_for_process(proc_name: &str) -> String {
    let lower = proc_name.to_lowercase();
    if lower == "system" {
        "system".into()
    } else if lower.contains("spotify") {
        "spotify".into()
    } else if lower.contains("brave") {
        "brave".into()
    } else if lower.contains("chrome") || lower.contains("msedge") || lower.contains("firefox") {
        "chrome".into()
    } else if lower.contains("discord") {
        "discord".into()
    } else if lower.contains("steam") {
        "steam".into()
    } else {
        "app".into()
    }
}

fn normalize_exe_stem(input: &str) -> String {
    let base = input
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(input)
        .split('!')
        .next()
        .unwrap_or(input)
        .to_lowercase();
    base.strip_suffix(".exe").unwrap_or(&base).to_string()
}

/// Meaningful audio state comparison ignoring noisy `peak: f32` fluctuations
/// so diff-gating actually suppresses unchanged IPC emissions.
pub fn audio_state_changed(prev: &AudioState, next: &AudioState) -> bool {
    if prev.master_volume != next.master_volume
        || prev.master_muted != next.master_muted
        || prev.input_volume != next.input_volume
        || prev.input_muted != next.input_muted
        || prev.active_device_id != next.active_device_id
        || prev.devices != next.devices
        || prev.sessions.len() != next.sessions.len()
    {
        return true;
    }
    prev.sessions.iter().zip(&next.sessions).any(|(a, b)| {
        a.id != b.id
            || a.name != b.name
            || a.volume != b.volume
            || a.muted != b.muted
            || a.icon_data_url != b.icon_data_url
    })
}

#[cfg(windows)]
pub fn read_wasapi_audio_state() -> AudioState {
    use windows::core::Interface;
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCapture, eConsole, eRender, AudioSessionStateActive, AudioSessionStateExpired,
        IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume,
        MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL, STGM_READ};
    use windows::Win32::UI::Shell::PropertiesSystem::{IPropertyStore, PROPERTYKEY};

    let _com = ComGuard::init();

    // PKEY_Device_FriendlyName = {a45c254e-df1c-4efd-8020-67d146a850e0}, 14
    const PKEY_FRIENDLY_NAME: PROPERTYKEY = PROPERTYKEY {
        fmtid: windows::core::GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0),
        pid: 14,
    };

    unsafe {
        let Ok(enumerator) =
            CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)
        else {
            return AudioState::default();
        };

        let Ok(default_dev) = enumerator.GetDefaultAudioEndpoint(eRender, eConsole) else {
            return AudioState::default();
        };

        let default_id = default_dev
            .GetId()
            .ok()
            .map(|p| take_pwstr_and_free(p))
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "default".into());

        let mut master_volume = 70u8;
        let mut master_muted = false;
        if let Ok(ep_vol) = default_dev.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None) {
            if let Ok(scalar) = ep_vol.GetMasterVolumeLevelScalar() {
                master_volume = (scalar * 100.0).round().clamp(0.0, 100.0) as u8;
            }
            if let Ok(m) = ep_vol.GetMute() {
                master_muted = m.as_bool();
            }
        }

        let mut input_volume = 85u8;
        let mut input_muted = false;
        if let Ok(cap_dev) = enumerator.GetDefaultAudioEndpoint(eCapture, eConsole) {
            if let Ok(cap_vol) = cap_dev.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None) {
                if let Ok(scalar) = cap_vol.GetMasterVolumeLevelScalar() {
                    input_volume = (scalar * 100.0).round().clamp(0.0, 100.0) as u8;
                }
                if let Ok(m) = cap_vol.GetMute() {
                    input_muted = m.as_bool();
                }
            }
        }

        // Enumerate active render devices (freeing every PWSTR from GetId!)
        let mut devices = Vec::new();
        if let Ok(collection) = enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) {
            if let Ok(count) = collection.GetCount() {
                for i in 0..count {
                    if let Ok(dev) = collection.Item(i) {
                        let id = dev
                            .GetId()
                            .ok()
                            .map(|p| take_pwstr_and_free(p))
                            .filter(|s| !s.is_empty())
                            .unwrap_or_else(|| format!("dev-{i}"));
                        let name = dev
                            .OpenPropertyStore(STGM_READ)
                            .ok()
                            .and_then(|store: IPropertyStore| {
                                store.GetValue(&PKEY_FRIENDLY_NAME).ok()
                            })
                            .map(|prop| prop.to_string())
                            .filter(|s| !s.is_empty())
                            .unwrap_or_else(|| format!("Output Device {}", i + 1));
                        devices.push(AudioDevice {
                            is_default: id == default_id,
                            id,
                            name,
                            kind: "output".into(),
                        });
                    }
                }
            }
        }
        if devices.is_empty() {
            devices.push(AudioDevice {
                id: default_id.clone(),
                name: "Speakers".into(),
                is_default: true,
                kind: "output".into(),
            });
        }

        // Enumerate per-app audio sessions with real extracted Windows .exe icons
        let mut sessions: Vec<(AudioAppSession, bool)> = Vec::new();
        if let Ok(mgr) = default_dev.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) {
            if let Ok(sess_enum) = mgr.GetSessionEnumerator() {
                if let Ok(count) = sess_enum.GetCount() {
                    for i in 0..count {
                        let Ok(ctrl) = sess_enum.GetSession(i) else {
                            continue;
                        };
                        let state = ctrl.GetState().ok();
                        if state == Some(AudioSessionStateExpired) {
                            continue;
                        }
                        let is_active = state == Some(AudioSessionStateActive);
                        let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                            continue;
                        };
                        let Ok(simple_vol) = ctrl.cast::<ISimpleAudioVolume>() else {
                            continue;
                        };

                        let is_system = ctrl2.IsSystemSoundsSession() == S_OK;
                        let pid = ctrl2.GetProcessId().unwrap_or(0);
                        let (proc_name, full_exe) = if is_system || pid == 0 {
                            ("System".into(), None)
                        } else {
                            process_info_for_pid(pid)
                        };

                        let stem = normalize_exe_stem(&proc_name);
                        let display = if is_system || pid == 0 {
                            "System sounds".into()
                        } else {
                            let mut chars = stem.chars();
                            match chars.next() {
                                Some(first) => first.to_uppercase().to_string() + chars.as_str(),
                                None => "App".into(),
                            }
                        };

                        let vol = simple_vol
                            .GetMasterVolume()
                            .map(|v| (v * 100.0).round().clamp(0.0, 100.0) as u8)
                            .unwrap_or(100);
                        let muted = simple_vol
                            .GetMute()
                            .map(|m| m.as_bool())
                            .unwrap_or(false);

                        let stable_id = format!("proc:{stem}");
                        if let Some((existing, was_active)) = sessions
                            .iter_mut()
                            .find(|(s, _)| s.id == stable_id)
                        {
                            // Prefer the actively playing session's volume/mute over idle sub-sessions
                            if is_active && !*was_active {
                                existing.volume = vol;
                                existing.muted = muted;
                                *was_active = true;
                            }
                            if existing.icon_data_url.is_none() {
                                if let Some(ref path) = full_exe {
                                    existing.icon_data_url = extract_exe_icon_data_url(path);
                                }
                            }
                        } else {
                            let icon_data_url = full_exe
                                .as_deref()
                                .and_then(extract_exe_icon_data_url);
                            sessions.push((
                                AudioAppSession {
                                    id: stable_id,
                                    icon_key: icon_key_for_process(&proc_name),
                                    name: display,
                                    process_name: proc_name,
                                    icon_data_url,
                                    volume: vol,
                                    muted,
                                    peak: 0.0,
                                },
                                is_active,
                            ));
                        }
                    }
                }
            }
        }

        let mut final_sessions: Vec<AudioAppSession> =
            sessions.into_iter().map(|(s, _)| s).collect();
        final_sessions.sort_by(|a, b| {
            let a_sys = a.process_name.eq_ignore_ascii_case("System");
            let b_sys = b.process_name.eq_ignore_ascii_case("System");
            b_sys.cmp(&a_sys).then_with(|| a.name.cmp(&b.name))
        });

        AudioState {
            master_volume,
            master_muted,
            input_volume,
            input_muted,
            active_device_id: default_id,
            devices,
            sessions: final_sessions,
        }
    }
}

#[cfg(not(windows))]
pub fn read_wasapi_audio_state() -> AudioState {
    AudioState::default()
}

/// Read the current WASAPI volume & mute state for the media source app
/// (handles hashed browser AUMIDs like `Brave.73JC4...` and UWP AUMIDs like `SpotifyAB...`).
#[cfg(windows)]
pub fn read_media_app_volume_by_source(source_app: &str) -> Option<(u8, bool)> {
    let hints = crate::window_mgr::parse_process_hints_from_aumid(source_app, "");
    if hints.is_empty() {
        return None;
    }
    let state = read_wasapi_audio_state();
    state
        .sessions
        .into_iter()
        .find(|s| {
            let stem = normalize_exe_stem(&s.process_name);
            hints.iter().any(|h| stem == *h || stem.contains(h))
        })
        .map(|s| (s.volume, s.muted))
}

#[cfg(not(windows))]
pub fn read_media_app_volume_by_source(_source_app: &str) -> Option<(u8, bool)> {
    None
}

#[cfg(windows)]
pub fn set_wasapi_master_volume(volume: u8, muted: Option<bool>) -> AppResult<()> {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};

    let _com = ComGuard::init();
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let dev = enumerator
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let ep_vol: IAudioEndpointVolume = dev
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;

        let scalar = (volume.min(100) as f32) / 100.0;
        ep_vol
            .SetMasterVolumeLevelScalar(scalar, std::ptr::null())
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        if let Some(m) = muted {
            ep_vol
                .SetMute(m, std::ptr::null())
                .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        }
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn set_wasapi_master_volume(_volume: u8, _muted: Option<bool>) -> AppResult<()> {
    Ok(())
}

#[cfg(windows)]
pub fn set_wasapi_input_volume(volume: u8, muted: Option<bool>) -> AppResult<()> {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCapture, eConsole, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};

    let _com = ComGuard::init();
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let dev = enumerator
            .GetDefaultAudioEndpoint(eCapture, eConsole)
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let ep_vol: IAudioEndpointVolume = dev
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;

        let scalar = (volume.min(100) as f32) / 100.0;
        ep_vol
            .SetMasterVolumeLevelScalar(scalar, std::ptr::null())
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        if let Some(m) = muted {
            ep_vol
                .SetMute(m, std::ptr::null())
                .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        }
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn set_wasapi_input_volume(_volume: u8, _muted: Option<bool>) -> AppResult<()> {
    Ok(())
}

#[cfg(windows)]
pub fn set_wasapi_app_volume(session_id: &str, volume: u8, muted: Option<bool>) -> AppResult<()> {
    use windows::core::Interface;
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
        ISimpleAudioVolume, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};

    let target_stem = normalize_exe_stem(session_id.strip_prefix("proc:").unwrap_or(session_id));
    if target_stem.is_empty() {
        return Ok(());
    }

    let _com = ComGuard::init();
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let dev = enumerator
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let mgr: IAudioSessionManager2 = dev
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let sess_enum = mgr
            .GetSessionEnumerator()
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let count = sess_enum
            .GetCount()
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;

        let scalar = (volume.min(100) as f32) / 100.0;
        for i in 0..count {
            let Ok(ctrl) = sess_enum.GetSession(i) else {
                continue;
            };
            let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                continue;
            };
            let is_system = ctrl2.IsSystemSoundsSession() == S_OK;
            let pid = ctrl2.GetProcessId().unwrap_or(0);
            let proc_stem = if is_system || pid == 0 {
                "system".to_string()
            } else {
                normalize_exe_stem(&process_info_for_pid(pid).0)
            };

            if proc_stem == target_stem {
                if let Ok(simple_vol) = ctrl.cast::<ISimpleAudioVolume>() {
                    let _ = simple_vol.SetMasterVolume(scalar, std::ptr::null());
                    if let Some(m) = muted {
                        let _ = simple_vol.SetMute(m, std::ptr::null());
                    }
                }
            }
        }
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn set_wasapi_app_volume(_session_id: &str, _volume: u8, _muted: Option<bool>) -> AppResult<()> {
    Ok(())
}

pub fn set_media_app_volume_by_source(
    source_app: &str,
    volume: u8,
    muted: Option<bool>,
) -> AppResult<()> {
    let hints = crate::window_mgr::parse_process_hints_from_aumid(source_app, "");
    let Some(primary) = hints.first() else {
        return set_wasapi_master_volume(volume, muted);
    };
    set_wasapi_app_volume(primary, volume, muted)
}

/// Switch the Windows default playback device (eConsole, eMultimedia, eCommunications)
/// using the standard Windows COM `IPolicyConfig::SetDefaultEndpoint` interface.
#[cfg(windows)]
pub fn set_wasapi_default_output_device(device_id: &str) -> AppResult<()> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::{GUID, HRESULT, IUnknown, PCWSTR};
    use windows::Win32::Media::Audio::{eCommunications, eConsole, eMultimedia, ERole};
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};

    const CLSID_POLICY_CONFIG: GUID = GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);
    const IID_POLICY_CONFIG: GUID = GUID::from_u128(0xf8679f50_850a_41cf_9c72_430f290290c8);

    #[repr(C)]
    struct IPolicyConfigVtbl {
        // IUnknown (0..2)
        query_interface: unsafe extern "system" fn(*mut std::ffi::c_void, *const GUID, *mut *mut std::ffi::c_void) -> HRESULT,
        add_ref: unsafe extern "system" fn(*mut std::ffi::c_void) -> u32,
        release: unsafe extern "system" fn(*mut std::ffi::c_void) -> u32,
        // Methods 3..12 (unused)
        _reserved: [*const std::ffi::c_void; 10],
        // Method 13: SetDefaultEndpoint(PCWSTR wszDeviceId, ERole eRole)
        set_default_endpoint: unsafe extern "system" fn(*mut std::ffi::c_void, PCWSTR, ERole) -> HRESULT,
    }

    let wide_id: Vec<u16> = OsStr::new(device_id)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let _com = ComGuard::init();
    unsafe {
        let unk: IUnknown = CoCreateInstance(&CLSID_POLICY_CONFIG, None, CLSCTX_ALL)
            .map_err(|e| NaphIsleError::Platform(format!("IPolicyConfig create failed: {e}")))?;
        let mut raw_policy: *mut std::ffi::c_void = std::ptr::null_mut();
        let hr = windows::core::Interface::query(&unk, &IID_POLICY_CONFIG, &mut raw_policy);
        if hr.is_err() || raw_policy.is_null() {
            return Err(NaphIsleError::Platform(
                "IPolicyConfig interface unavailable on this Windows build".into(),
            ));
        }

        let vtbl = *(raw_policy as *const *const IPolicyConfigVtbl);
        for role in [eConsole, eMultimedia, eCommunications] {
            let _ = ((*vtbl).set_default_endpoint)(raw_policy, PCWSTR(wide_id.as_ptr()), role);
        }
        ((*vtbl).release)(raw_policy);
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn set_wasapi_default_output_device(_device_id: &str) -> AppResult<()> {
    Ok(())
}
