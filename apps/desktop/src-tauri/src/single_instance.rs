#[cfg(windows)]
pub struct InstanceGuard {
    handle: isize,
}

#[cfg(not(windows))]
pub struct InstanceGuard;

pub const APP_INSTANCE_LOCK_NAME: &str = "Local\\NaphIsle.SingleInstance";

impl InstanceGuard {
    #[cfg(windows)]
    pub fn try_acquire(lock_name: &str) -> Option<Self> {
        use std::ffi::OsStr;
        use std::os::windows::ffi::OsStrExt;
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS};
        use windows::Win32::System::Threading::CreateMutexW;

        let wide: Vec<u16> = OsStr::new(lock_name)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();

        let handle = unsafe { CreateMutexW(None, false, PCWSTR(wide.as_ptr())).ok()? };
        let already_exists = unsafe { GetLastError() == ERROR_ALREADY_EXISTS };
        if already_exists {
            unsafe {
                let _ = CloseHandle(handle);
            }
            return None;
        }
        Some(Self {
            handle: handle.0 as isize,
        })
    }

    #[cfg(not(windows))]
    pub fn try_acquire(_lock_name: &str) -> Option<Self> {
        Some(Self)
    }
}

#[cfg(windows)]
impl Drop for InstanceGuard {
    fn drop(&mut self) {
        use windows::Win32::Foundation::{CloseHandle, HANDLE};
        unsafe {
            let _ = CloseHandle(HANDLE(self.handle as *mut core::ffi::c_void));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    #[test]
    fn acquires_once_blocks_duplicate_and_releases_on_drop() {
        let name = format!("Local\\NaphIsle.Test.{}", Uuid::new_v4());

        let first = InstanceGuard::try_acquire(&name);
        assert!(first.is_some(), "first instance must acquire lock");

        let duplicate = InstanceGuard::try_acquire(&name);
        assert!(
            duplicate.is_none(),
            "second concurrent instance must be blocked"
        );

        drop(first);

        let after_exit = InstanceGuard::try_acquire(&name);
        assert!(
            after_exit.is_some(),
            "lock must be acquirable again after previous instance drops"
        );
    }
}
