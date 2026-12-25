use std::io::Cursor;
use std::path::Path;

use base64::Engine;
use image::imageops::FilterType;
use image::ImageFormat;
use uuid::Uuid;

use crate::error::{AppResult, NaphIsleError};
use crate::models::PinnedFile;
use crate::storage::now_millis;

pub fn build_pinned_file(path_str: &str) -> PinnedFile {
    let path = Path::new(path_str);
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| path_str.to_string());

    let meta = std::fs::metadata(path).ok();
    let is_dir = meta.as_ref().map(|m| m.is_dir()).unwrap_or(false);
    let extension = if is_dir {
        "folder".to_string()
    } else {
        path.extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default()
    };
    let size_bytes = if is_dir {
        0
    } else {
        meta.map(|m| m.len()).unwrap_or(0)
    };
    let is_image = !is_dir
        && matches!(
            extension.as_str(),
            "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp"
        );

    let thumbnail_url = if is_image && size_bytes > 0 {
        if size_bytes <= 512_000 {
            std::fs::read(path).ok().map(|bytes| {
                let mime = match extension.as_str() {
                    "jpg" | "jpeg" => "image/jpeg",
                    "webp" => "image/webp",
                    "gif" => "image/gif",
                    "bmp" => "image/bmp",
                    _ => "image/png",
                };
                format!(
                    "data:{mime};base64,{}",
                    base64::engine::general_purpose::STANDARD.encode(bytes)
                )
            })
        } else if extension == "png" && size_bytes <= 15_000_000 {
            // Downscale large PNG files into crisp 240px thumbnails
            std::fs::read(path).ok().and_then(|bytes| {
                let img = image::load_from_memory_with_format(&bytes, ImageFormat::Png)
                    .ok()?
                    .to_rgba8();
                let (w, h) = img.dimensions();
                let scale = ((w.max(h) as f32) / 240.0).max(1.0);
                let tw = ((w as f32) / scale).round().max(1.0) as u32;
                let th = ((h as f32) / scale).round().max(1.0) as u32;
                let thumb = image::imageops::resize(&img, tw, th, FilterType::Triangle);
                let mut out = Cursor::new(Vec::new());
                thumb.write_to(&mut out, ImageFormat::Png).ok()?;
                Some(format!(
                    "data:image/png;base64,{}",
                    base64::engine::general_purpose::STANDARD.encode(out.into_inner())
                ))
            })
        } else {
            None
        }
    } else {
        None
    };

    PinnedFile {
        id: Uuid::new_v4().to_string(),
        path: path_str.to_string(),
        name,
        extension,
        size_bytes,
        is_image,
        thumbnail_url,
        added_at: now_millis(),
    }
}

/// Encodes file/folder paths as a double-null-terminated UTF-16 list for Win32 `DROPFILES`.
pub fn encode_dropfiles_wide_list(paths: &[String]) -> Vec<u16> {
    let mut wide: Vec<u16> = Vec::new();
    for p in paths {
        wide.extend(p.encode_utf16());
        wide.push(0);
    }
    wide.push(0);
    wide
}

/// Launches a real native Windows OLE drag-out operation (`CF_HDROP` via `DoDragDrop`)
/// on a dedicated STA thread so users can drag held files/folders from NaphIsle straight
/// into Discord, Chrome, Slack, or File Explorer.
#[cfg(windows)]
pub fn run_native_file_drag_blocking(paths: &[String]) -> AppResult<()> {
    use std::mem::ManuallyDrop;
    use windows::core::{implement, Error as WinError, HRESULT};
    use windows::Win32::Foundation::{
        BOOL, DRAGDROP_S_CANCEL, DRAGDROP_S_DROP, DRAGDROP_S_USEDEFAULTCURSORS, DV_E_FORMATETC,
        E_NOTIMPL, GlobalFree, HGLOBAL, OLE_E_ADVISENOTSUPPORTED, S_OK,
    };
    use windows::Win32::System::Com::{
        IAdviseSink, IDataObject, IDataObject_Impl, IEnumFORMATETC, IEnumSTATDATA, DATADIR_GET,
        DVASPECT_CONTENT, FORMATETC, STGMEDIUM, STGMEDIUM_0, TYMED_HGLOBAL,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GHND};
    use windows::Win32::System::Ole::{
        DoDragDrop, IDropSource, IDropSource_Impl, OleInitialize, OleUninitialize, CF_HDROP,
        DROPEFFECT, DROPEFFECT_COPY, DROPEFFECT_LINK,
    };
    use windows::Win32::System::SystemServices::{MK_LBUTTON, MODIFIERKEYS_FLAGS};
    use windows::Win32::UI::Shell::{SHCreateStdEnumFmtEtc, DROPFILES};

    let existing: Vec<String> = paths
        .iter()
        .filter(|p| !p.trim().is_empty() && Path::new(p).exists())
        .cloned()
        .collect();
    if existing.is_empty() {
        return Err(NaphIsleError::NotFound(
            "Selected files no longer exist on disk".into(),
        ));
    }

    fn alloc_hdrop_hglobal(paths: &[String]) -> windows::core::Result<HGLOBAL> {
        let wide_list = encode_dropfiles_wide_list(paths);
        let header_size = std::mem::size_of::<DROPFILES>();
        let total_bytes = header_size + wide_list.len() * std::mem::size_of::<u16>();

        unsafe {
            let hmem = GlobalAlloc(GHND, total_bytes)?;
            let ptr = GlobalLock(hmem) as *mut u8;
            if ptr.is_null() {
                let _ = GlobalFree(hmem);
                return Err(WinError::from_win32());
            }
            let header = DROPFILES {
                pFiles: header_size as u32,
                fWide: true.into(),
                ..Default::default()
            };
            std::ptr::write(ptr as *mut DROPFILES, header);
            std::ptr::copy_nonoverlapping(
                wide_list.as_ptr() as *const u8,
                ptr.add(header_size),
                wide_list.len() * std::mem::size_of::<u16>(),
            );
            let _ = GlobalUnlock(hmem);
            Ok(hmem)
        }
    }

    fn matches_hdrop(fmt: *const FORMATETC) -> bool {
        if fmt.is_null() {
            return false;
        }
        let f = unsafe { &*fmt };
        f.cfFormat == CF_HDROP.0
            && (f.tymed & (TYMED_HGLOBAL.0 as u32)) != 0
            && (f.dwAspect == DVASPECT_CONTENT.0 || f.dwAspect == 0)
            && f.lindex == -1
    }

    #[implement(IDropSource)]
    struct FileDropSource;

    impl IDropSource_Impl for FileDropSource_Impl {
        fn QueryContinueDrag(
            &self,
            fescapepressed: BOOL,
            grfkeystate: MODIFIERKEYS_FLAGS,
        ) -> HRESULT {
            if fescapepressed.as_bool() {
                return DRAGDROP_S_CANCEL;
            }
            if (grfkeystate.0 & MK_LBUTTON.0) == 0 {
                return DRAGDROP_S_DROP;
            }
            S_OK
        }

        fn GiveFeedback(&self, _dweffect: DROPEFFECT) -> HRESULT {
            DRAGDROP_S_USEDEFAULTCURSORS
        }
    }

    #[implement(IDataObject)]
    struct FileDropDataObject {
        paths: Vec<String>,
    }

    impl IDataObject_Impl for FileDropDataObject_Impl {
        fn GetData(&self, pformatetcin: *const FORMATETC) -> windows::core::Result<STGMEDIUM> {
            if !matches_hdrop(pformatetcin) {
                return Err(WinError::from(DV_E_FORMATETC));
            }
            let hmem = alloc_hdrop_hglobal(&self.paths)?;
            Ok(STGMEDIUM {
                tymed: TYMED_HGLOBAL.0 as u32,
                u: STGMEDIUM_0 { hGlobal: hmem },
                pUnkForRelease: ManuallyDrop::new(None),
            })
        }

        fn GetDataHere(
            &self,
            _pformatetc: *const FORMATETC,
            _pmedium: *mut STGMEDIUM,
        ) -> windows::core::Result<()> {
            Err(WinError::from(E_NOTIMPL))
        }

        fn QueryGetData(&self, pformatetc: *const FORMATETC) -> HRESULT {
            if matches_hdrop(pformatetc) {
                S_OK
            } else {
                DV_E_FORMATETC
            }
        }

        fn GetCanonicalFormatEtc(
            &self,
            _pformatectin: *const FORMATETC,
            pformatetcout: *mut FORMATETC,
        ) -> HRESULT {
            if !pformatetcout.is_null() {
                unsafe {
                    (*pformatetcout).ptd = std::ptr::null_mut();
                }
            }
            E_NOTIMPL
        }

        fn SetData(
            &self,
            _pformatetc: *const FORMATETC,
            _pmedium: *const STGMEDIUM,
            _frelease: BOOL,
        ) -> windows::core::Result<()> {
            Err(WinError::from(E_NOTIMPL))
        }

        fn EnumFormatEtc(&self, dwdirection: u32) -> windows::core::Result<IEnumFORMATETC> {
            if dwdirection != DATADIR_GET.0 as u32 {
                return Err(WinError::from(E_NOTIMPL));
            }
            let formats = [FORMATETC {
                cfFormat: CF_HDROP.0,
                ptd: std::ptr::null_mut(),
                dwAspect: DVASPECT_CONTENT.0,
                lindex: -1,
                tymed: TYMED_HGLOBAL.0 as u32,
            }];
            unsafe { SHCreateStdEnumFmtEtc(&formats) }
        }

        fn DAdvise(
            &self,
            _pformatetc: *const FORMATETC,
            _advf: u32,
            _padvsink: Option<&IAdviseSink>,
        ) -> windows::core::Result<u32> {
            Err(WinError::from(OLE_E_ADVISENOTSUPPORTED))
        }

        fn DUnadvise(&self, _dwconnection: u32) -> windows::core::Result<()> {
            Err(WinError::from(OLE_E_ADVISENOTSUPPORTED))
        }

        fn EnumDAdvise(&self) -> windows::core::Result<IEnumSTATDATA> {
            Err(WinError::from(OLE_E_ADVISENOTSUPPORTED))
        }
    }

    struct OleGuard(bool);
    impl Drop for OleGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { OleUninitialize() };
            }
        }
    }

    unsafe {
        let ole_ok = OleInitialize(None).is_ok();
        let _ole = OleGuard(ole_ok);
        let data_object: IDataObject = FileDropDataObject { paths: existing }.into();
        let drop_source: IDropSource = FileDropSource.into();
        let mut effect = DROPEFFECT::default();
        let _hr = DoDragDrop(
            &data_object,
            &drop_source,
            DROPEFFECT_COPY | DROPEFFECT_LINK,
            &mut effect,
        );
    }

    Ok(())
}

#[cfg(not(windows))]
pub fn run_native_file_drag_blocking(_paths: &[String]) -> AppResult<()> {
    Ok(())
}

/// Open a real native Windows multi-file Open dialog (`GetOpenFileNameW`) so the
/// Files `+` button pins real files selected by the user instead of a hardcoded stub.
#[cfg(windows)]
pub fn pick_files_native() -> Vec<String> {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::UI::Controls::Dialogs::{
        GetOpenFileNameW, OFN_ALLOWMULTISELECT, OFN_EXPLORER, OFN_FILEMUSTEXIST,
        OFN_NOCHANGEDIR, OPENFILENAMEW,
    };

    let filter: Vec<u16> = "All Files (*.*)\0*.*\0\0".encode_utf16().collect();
    let title: Vec<u16> = "Pin files to NaphIsle\0".encode_utf16().collect();
    let mut buffer = vec![0u16; 32_768];

    let mut ofn = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        lpstrFilter: PCWSTR(filter.as_ptr()),
        lpstrFile: PWSTR(buffer.as_mut_ptr()),
        nMaxFile: buffer.len() as u32,
        lpstrTitle: PCWSTR(title.as_ptr()),
        Flags: OFN_ALLOWMULTISELECT | OFN_EXPLORER | OFN_FILEMUSTEXIST | OFN_NOCHANGEDIR,
        ..Default::default()
    };

    let ok = unsafe { GetOpenFileNameW(&mut ofn).as_bool() };
    if !ok {
        return Vec::new();
    }

    let mut parts = Vec::new();
    let mut start = 0usize;
    while start < buffer.len() {
        let Some(rel_end) = buffer[start..].iter().position(|&c| c == 0) else {
            break;
        };
        if rel_end == 0 {
            break;
        }
        parts.push(String::from_utf16_lossy(&buffer[start..start + rel_end]));
        start += rel_end + 1;
    }

    if parts.len() <= 1 {
        parts
    } else {
        let dir = &parts[0];
        parts[1..]
            .iter()
            .map(|name| Path::new(dir).join(name).to_string_lossy().to_string())
            .collect()
    }
}

#[cfg(not(windows))]
pub fn pick_files_native() -> Vec<String> {
    Vec::new()
}

#[cfg(windows)]
pub fn open_path_with_shell(path: &str) -> AppResult<()> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let op: Vec<u16> = OsStr::new("open")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let target: Vec<u16> = OsStr::new(path)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let res = unsafe {
        ShellExecuteW(
            None,
            PCWSTR(op.as_ptr()),
            PCWSTR(target.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };

    if (res.0 as isize) <= 32 {
        return Err(NaphIsleError::Platform(format!(
            "ShellExecuteW failed for {path}"
        )));
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn open_path_with_shell(_path: &str) -> AppResult<()> {
    Ok(())
}

/// Reveal and select a file directly inside Windows Explorer (`explorer.exe /select,"<path>"`).
#[cfg(windows)]
pub fn reveal_in_explorer(path: &str) -> AppResult<()> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let op: Vec<u16> = OsStr::new("open")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let exe: Vec<u16> = OsStr::new("explorer.exe")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let args_str = format!("/select,\"{}\"", path.replace('"', ""));
    let args: Vec<u16> = OsStr::new(&args_str)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let res = unsafe {
        ShellExecuteW(
            None,
            PCWSTR(op.as_ptr()),
            PCWSTR(exe.as_ptr()),
            PCWSTR(args.as_ptr()),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };

    if (res.0 as isize) <= 32 {
        return Err(NaphIsleError::Platform(format!(
            "Explorer reveal failed for {path}"
        )));
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn reveal_in_explorer(_path: &str) -> AppResult<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encode_dropfiles_wide_list_terminates_with_double_null() {
        let paths = vec![r"C:\a.txt".to_string(), r"D:\folder".to_string()];
        let encoded = encode_dropfiles_wide_list(&paths);
        assert!(encoded.ends_with(&[0, 0]));
        let decoded: Vec<String> = encoded[..encoded.len() - 2]
            .split(|&c| c == 0)
            .map(String::from_utf16_lossy)
            .collect();
        assert_eq!(decoded, paths);
    }

    #[test]
    fn build_pinned_file_detects_directories_as_folder_entries() {
        let temp_dir = std::env::temp_dir();
        let entry = build_pinned_file(&temp_dir.to_string_lossy());
        assert_eq!(entry.extension, "folder");
        assert_eq!(entry.size_bytes, 0);
        assert!(!entry.is_image);
    }
}
