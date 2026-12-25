use crate::error::{AppResult, NaphIsleError};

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
        let cmd = format!("\"{}\"", exe.display());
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
