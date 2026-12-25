use std::sync::{Arc, Mutex, RwLock};

use crate::models::{GlobalHotkeySettings, HotkeyStatus};

pub const MOD_FLAG_ALT: u32 = 0x0001;
pub const MOD_FLAG_CTRL: u32 = 0x0002;
pub const MOD_FLAG_SHIFT: u32 = 0x0004;
pub const MOD_FLAG_WIN: u32 = 0x0008;

/// Parses a human-readable shortcut string such as `"Alt+Shift+N"` or `"Ctrl+Space"`
/// into `(win32_modifiers, virtual_key_code)`.
/// Requires at least one modifier key so plain typing keys are never hijacked globally.
pub fn parse_hotkey_shortcut(raw: &str) -> Result<(u32, u32), String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Shortcut cannot be empty".into());
    }

    let mut mods: u32 = 0;
    let mut vk: Option<u32> = None;

    for part in trimmed.split('+') {
        let token = part.trim();
        if token.is_empty() {
            continue;
        }
        let upper = token.to_uppercase();
        match upper.as_str() {
            "CTRL" | "CONTROL" => mods |= MOD_FLAG_CTRL,
            "ALT" | "OPTION" => mods |= MOD_FLAG_ALT,
            "SHIFT" => mods |= MOD_FLAG_SHIFT,
            "WIN" | "SUPER" | "META" | "CMD" => mods |= MOD_FLAG_WIN,
            _ => {
                if vk.is_some() {
                    return Err(format!("Multiple keys in shortcut: '{trimmed}'"));
                }
                vk = Some(parse_virtual_key(&upper)?);
            }
        }
    }

    if mods == 0 {
        return Err("Include at least one modifier key (Ctrl, Alt, Shift, or Win)".into());
    }
    let key = vk.ok_or_else(|| "Choose a main key alongside the modifier".to_string())?;
    Ok((mods, key))
}

fn parse_virtual_key(upper: &str) -> Result<u32, String> {
    if upper.len() == 1 {
        let b = upper.as_bytes()[0];
        if b.is_ascii_uppercase() || b.is_ascii_digit() {
            return Ok(u32::from(b));
        }
    }

    if let Some(rest) = upper.strip_prefix('F') {
        if let Ok(num) = rest.parse::<u32>() {
            if (1..=24).contains(&num) {
                return Ok(0x70 + (num - 1));
            }
        }
    }

    let code = match upper {
        "SPACE" | "SPACEBAR" => 0x20,
        "TAB" => 0x09,
        "ENTER" | "RETURN" => 0x0D,
        "ESC" | "ESCAPE" => 0x1B,
        "BACKSPACE" => 0x08,
        "INSERT" | "INS" => 0x2D,
        "DELETE" | "DEL" => 0x2E,
        "HOME" => 0x24,
        "END" => 0x23,
        "PAGEUP" | "PGUP" => 0x21,
        "PAGEDOWN" | "PGDN" => 0x22,
        "UP" | "ARROWUP" => 0x26,
        "DOWN" | "ARROWDOWN" => 0x28,
        "LEFT" | "ARROWLEFT" => 0x25,
        "RIGHT" | "ARROWRIGHT" => 0x27,
        "BACKQUOTE" | "GRAVE" | "`" | "~" => 0xC0,
        "MINUS" | "-" => 0xBD,
        "EQUAL" | "=" => 0xBB,
        "BRACKETLEFT" | "[" => 0xDB,
        "BRACKETRIGHT" | "]" => 0xDD,
        "BACKSLASH" | "\\" => 0xDC,
        "SEMICOLON" | ";" => 0xBA,
        "QUOTE" | "'" => 0xDE,
        "COMMA" | "," => 0xBC,
        "PERIOD" | "." => 0xBE,
        "SLASH" | "/" => 0xBF,
        _ => return Err(format!("Unsupported shortcut key: '{upper}'")),
    };
    Ok(code)
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::sync::mpsc;
    use std::time::Duration;
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        RegisterHotKey, UnregisterHotKey, HOT_KEY_MODIFIERS, MOD_NOREPEAT,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetMessageW, PeekMessageW, PostThreadMessageW, MSG, PM_NOREMOVE, WM_APP, WM_HOTKEY,
    };

    const HOTKEY_ID: i32 = 0x4E49; // "NI"
    const WM_APP_RECONFIGURE: u32 = WM_APP + 1;

    struct PendingUpdate {
        config: GlobalHotkeySettings,
        reply: mpsc::Sender<HotkeyStatus>,
    }

    pub struct HotkeyManager {
        thread_id: u32,
        pending: Arc<Mutex<Option<PendingUpdate>>>,
        status: Arc<RwLock<HotkeyStatus>>,
    }

    impl HotkeyManager {
        pub fn start<F>(initial: GlobalHotkeySettings, on_trigger: F) -> Self
        where
            F: Fn() + Send + 'static,
        {
            let initial_status = HotkeyStatus {
                enabled: initial.enabled,
                shortcut: initial.shortcut.clone(),
                registered: false,
                error: None,
            };
            let status = Arc::new(RwLock::new(initial_status));
            let pending: Arc<Mutex<Option<PendingUpdate>>> = Arc::new(Mutex::new(None));

            let (ready_tx, ready_rx) = mpsc::channel::<(u32, HotkeyStatus)>();
            let status_bg = Arc::clone(&status);
            let pending_bg = Arc::clone(&pending);

            std::thread::spawn(move || unsafe {
                let tid = GetCurrentThreadId();
                // Force creation of the thread message queue before accepting PostThreadMessageW.
                let mut msg = MSG::default();
                let _ = PeekMessageW(&mut msg, HWND(std::ptr::null_mut()), 0, 0, PM_NOREMOVE);

                let mut is_registered = false;
                let first_status = apply_on_thread(&initial, &mut is_registered);
                if let Ok(mut guard) = status_bg.write() {
                    *guard = first_status.clone();
                }
                let _ = ready_tx.send((tid, first_status));

                while GetMessageW(&mut msg, HWND(std::ptr::null_mut()), 0, 0).as_bool() {
                    if msg.message == WM_HOTKEY && msg.wParam.0 as i32 == HOTKEY_ID {
                        on_trigger();
                    } else if msg.message == WM_APP_RECONFIGURE {
                        let req = pending_bg.lock().ok().and_then(|mut g| g.take());
                        if let Some(update) = req {
                            let next_status = apply_on_thread(&update.config, &mut is_registered);
                            if let Ok(mut guard) = status_bg.write() {
                                *guard = next_status.clone();
                            }
                            let _ = update.reply.send(next_status);
                        }
                    }
                }

                if is_registered {
                    let _ = UnregisterHotKey(HWND(std::ptr::null_mut()), HOTKEY_ID);
                }
            });

            let thread_id = ready_rx
                .recv_timeout(Duration::from_millis(800))
                .map(|(tid, _)| tid)
                .unwrap_or(0);

            Self {
                thread_id,
                pending,
                status,
            }
        }

        pub fn apply(&self, config: &GlobalHotkeySettings) -> HotkeyStatus {
            if self.thread_id == 0 {
                let fallback = HotkeyStatus {
                    enabled: config.enabled,
                    shortcut: config.shortcut.clone(),
                    registered: false,
                    error: Some("Hotkey thread unavailable".into()),
                };
                if let Ok(mut g) = self.status.write() {
                    *g = fallback.clone();
                }
                return fallback;
            }

            let (reply_tx, reply_rx) = mpsc::channel::<HotkeyStatus>();
            if let Ok(mut g) = self.pending.lock() {
                *g = Some(PendingUpdate {
                    config: config.clone(),
                    reply: reply_tx,
                });
            }

            unsafe {
                let _ = PostThreadMessageW(
                    self.thread_id,
                    WM_APP_RECONFIGURE,
                    WPARAM(0),
                    LPARAM(0),
                );
            }

            reply_rx
                .recv_timeout(Duration::from_millis(600))
                .unwrap_or_else(|_| self.status())
        }

        pub fn status(&self) -> HotkeyStatus {
            self.status.read().map(|g| g.clone()).unwrap_or_default()
        }
    }

    unsafe fn apply_on_thread(
        cfg: &GlobalHotkeySettings,
        is_registered: &mut bool,
    ) -> HotkeyStatus {
        if *is_registered {
            let _ = UnregisterHotKey(HWND(std::ptr::null_mut()), HOTKEY_ID);
            *is_registered = false;
        }

        if !cfg.enabled {
            return HotkeyStatus {
                enabled: false,
                shortcut: cfg.shortcut.clone(),
                registered: false,
                error: None,
            };
        }

        match parse_hotkey_shortcut(&cfg.shortcut) {
            Ok((mods, vk)) => {
                let flags = HOT_KEY_MODIFIERS(mods) | MOD_NOREPEAT;
                match RegisterHotKey(HWND(std::ptr::null_mut()), HOTKEY_ID, flags, vk) {
                    Ok(()) => {
                        *is_registered = true;
                        HotkeyStatus {
                            enabled: true,
                            shortcut: cfg.shortcut.clone(),
                            registered: true,
                            error: None,
                        }
                    }
                    Err(_) => HotkeyStatus {
                        enabled: true,
                        shortcut: cfg.shortcut.clone(),
                        registered: false,
                        error: Some(format!(
                            "{} is already in use by another app or Windows",
                            cfg.shortcut
                        )),
                    },
                }
            }
            Err(reason) => HotkeyStatus {
                enabled: true,
                shortcut: cfg.shortcut.clone(),
                registered: false,
                error: Some(reason),
            },
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;

    pub struct HotkeyManager {
        status: Arc<RwLock<HotkeyStatus>>,
    }

    impl HotkeyManager {
        pub fn start<F>(initial: GlobalHotkeySettings, _on_trigger: F) -> Self
        where
            F: Fn() + Send + 'static,
        {
            Self {
                status: Arc::new(RwLock::new(HotkeyStatus {
                    enabled: initial.enabled,
                    shortcut: initial.shortcut,
                    registered: false,
                    error: Some("Global hotkeys are only supported on Windows".into()),
                })),
            }
        }

        pub fn apply(&self, config: &GlobalHotkeySettings) -> HotkeyStatus {
            let next = HotkeyStatus {
                enabled: config.enabled,
                shortcut: config.shortcut.clone(),
                registered: false,
                error: if config.enabled {
                    Some("Global hotkeys are only supported on Windows".into())
                } else {
                    None
                },
            };
            if let Ok(mut g) = self.status.write() {
                *g = next.clone();
            }
            next
        }

        pub fn status(&self) -> HotkeyStatus {
            self.status.read().map(|g| g.clone()).unwrap_or_default()
        }
    }
}

pub use platform::HotkeyManager;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_default_and_common_shortcuts() {
        let (mods, vk) = parse_hotkey_shortcut("Alt+Shift+N").expect("valid default");
        assert_eq!(mods, MOD_FLAG_ALT | MOD_FLAG_SHIFT);
        assert_eq!(vk, u32::from(b'N'));

        let (mods2, vk2) = parse_hotkey_shortcut("ctrl + space").expect("case insensitive");
        assert_eq!(mods2, MOD_FLAG_CTRL);
        assert_eq!(vk2, 0x20);

        let (mods3, vk3) = parse_hotkey_shortcut("Win+F12").expect("function key");
        assert_eq!(mods3, MOD_FLAG_WIN);
        assert_eq!(vk3, 0x7B);
    }

    #[test]
    fn rejects_shortcuts_without_modifier_or_main_key() {
        assert!(parse_hotkey_shortcut("N").is_err());
        assert!(parse_hotkey_shortcut("Alt+Shift").is_err());
        assert!(parse_hotkey_shortcut("").is_err());
        assert!(parse_hotkey_shortcut("Ctrl+A+B").is_err());
    }
}
