use std::path::Path;

use crate::error::{AppResult, NaphIsleError};

pub fn format_run_command(exe: &Path) -> String {
    format!("\"{}\"", exe.display())
}

pub fn needs_path_repair(current_reg_value: Option<&str>, current_exe: &Path) -> bool {
    let expected = format_run_command(current_exe);
    match current_reg_value {
        Some(existing) => !existing.trim().eq_ignore_ascii_case(expected.trim()),
        None => true,
    }
}

#[cfg(windows)]
fn read_current_run_value() -> Option<String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_CURRENT_USER, KEY_QUERY_VALUE,
        REG_SZ, REG_VALUE_TYPE,
    };

    let subkey: Vec<u16> = OsStr::new("Software\\Microsoft\\Windows\\CurrentVersion\\Run")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let value_name: Vec<u16> = OsStr::new("NaphIsle")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let mut hkey = HKEY::default();
    if unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_QUERY_VALUE,
            &mut hkey,
        )
    }
    .is_err()
    {
        return None;
    }

    let mut reg_type = REG_VALUE_TYPE::default();
    let mut byte_len: u32 = 0;
    let size_res = unsafe {
        RegQueryValueExW(
            hkey,
            PCWSTR(value_name.as_ptr()),
            None,
            Some(&mut reg_type),
            None,
            Some(&mut byte_len),
        )
    };

    let value = if size_res.is_ok() && reg_type == REG_SZ && byte_len >= 2 {
        let mut buf = vec![0u8; byte_len as usize];
        if unsafe {
            RegQueryValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                None,
                Some(&mut reg_type),
                Some(buf.as_mut_ptr()),
                Some(&mut byte_len),
            )
        }
        .is_ok()
        {
            let wide: Vec<u16> = buf
                .as_chunks::<2>()
                .0
                .iter()
                .map(|&c| u16::from_le_bytes(c))
                .take_while(|&ch| ch != 0)
                .collect();
            Some(String::from_utf16_lossy(&wide))
        } else {
            None
        }
    } else {
        None
    };

    let _ = unsafe { RegCloseKey(hkey) };
    value
}

#[cfg(windows)]
pub fn sync_autostart_on_boot(enabled: bool) {
    if !enabled {
        return;
    }
    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let existing = read_current_run_value();
    if needs_path_repair(existing.as_deref(), &exe) {
        let _ = set_start_with_windows(true);
    }
}

#[cfg(not(windows))]
pub fn sync_autostart_on_boot(_enabled: bool) {}

#[cfg(windows)]
pub fn set_start_with_windows(enabled: bool) -> AppResult<()> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_SZ,
    };

    let subkey: Vec<u16> = OsStr::new("Software\\Microsoft\\Windows\\CurrentVersion\\Run")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let value_name: Vec<u16> = OsStr::new("NaphIsle")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let mut hkey = HKEY::default();
    let open_status = unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_SET_VALUE,
            &mut hkey,
        )
    };
    if open_status.is_err() {
        return Err(NaphIsleError::Platform(format!(
            "failed to open HKCU Run key: {:?}",
            open_status
        )));
    }

    let result = if enabled {
        let exe = std::env::current_exe()?;
        let cmd = format_run_command(&exe);
        let wide_val: Vec<u16> = OsStr::new(&cmd)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let bytes = unsafe {
            std::slice::from_raw_parts(wide_val.as_ptr() as *const u8, wide_val.len() * 2)
        };
        let status = unsafe {
            RegSetValueExW(hkey, PCWSTR(value_name.as_ptr()), 0, REG_SZ, Some(bytes))
        };
        if status.is_err() {
            Err(NaphIsleError::Platform(format!(
                "RegSetValueExW failed: {:?}",
                status
            )))
        } else {
            Ok(())
        }
    } else {
        let _ = unsafe { RegDeleteValueW(hkey, PCWSTR(value_name.as_ptr())) };
        Ok(())
    };

    let _ = unsafe { RegCloseKey(hkey) };
    result
}

#[cfg(not(windows))]
pub fn set_start_with_windows(_enabled: bool) -> AppResult<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_quoted_command_and_detects_stale_autostart_paths() {
        let exe = Path::new(r"C:\Users\Alice\AppData\Local\Programs\NaphIsle\naphisle.exe");
        let expected = format_run_command(exe);
        assert_eq!(
            expected,
            r#""C:\Users\Alice\AppData\Local\Programs\NaphIsle\naphisle.exe""#
        );

        assert!(
            needs_path_repair(None, exe),
            "missing registry entry must trigger repair"
        );
        assert!(
            needs_path_repair(Some(r#""C:\OldFolder\naphisle.exe""#), exe),
            "stale exe path must trigger repair"
        );
        assert!(
            !needs_path_repair(
                Some(r#""c:\users\alice\appdata\local\programs\naphisle\NaphIsle.exe""#),
                exe
            ),
            "case-insensitive matching path needs no redundant write"
        );
    }
}
