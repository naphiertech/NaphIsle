use std::path::Path;
use std::sync::atomic::{AtomicU32, Ordering};

use crate::error::{AppResult, NaphIsleError};

static LAST_SELF_WRITE_SEQ: AtomicU32 = AtomicU32::new(0);

#[derive(Debug, Clone)]
pub enum CapturedClipboard {
    Link(String),
    Text(String),
    Image {
        preview_url: String,
        image_path: String,
        label: String,
        content_hash: String,
    },
    File {
        path: String,
        file_name: String,
    },
}

pub fn was_self_written_sequence(seq: u32) -> bool {
    let last = LAST_SELF_WRITE_SEQ.load(Ordering::Relaxed);
    last != 0 && last == seq
}

#[cfg(windows)]
pub fn current_clipboard_sequence() -> u32 {
    use windows::Win32::System::DataExchange::GetClipboardSequenceNumber;
    unsafe { GetClipboardSequenceNumber() }
}

#[cfg(not(windows))]
pub fn current_clipboard_sequence() -> u32 {
    0
}

pub fn is_single_line_url(text: &str) -> bool {
    !text.contains(char::is_whitespace)
        && (text.starts_with("http://") || text.starts_with("https://"))
}

/// Read an image file from disk as a `data:<mime>;base64,...` URL (capped at 25 MB).
pub fn read_image_file_as_data_url(path_str: &str) -> AppResult<String> {
    use base64::Engine;

    let path = Path::new(path_str);
    let meta = std::fs::metadata(path)?;
    if meta.len() > 25 * 1024 * 1024 {
        return Err(NaphIsleError::InvalidInput(
            "Image exceeds 25 MB preview limit".into(),
        ));
    }
    let bytes = std::fs::read(path)?;
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        _ => "image/png",
    };
    Ok(format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

#[cfg(windows)]
pub fn read_windows_clipboard(images_dir: &Path) -> Vec<CapturedClipboard> {
    use std::io::Cursor;

    use base64::Engine;
    use image::imageops::FilterType;
    use image::{ImageFormat, RgbaImage};
    use sha2::{Digest, Sha256};
    use windows::Win32::Foundation::HGLOBAL;
    use windows::Win32::Graphics::Gdi::BITMAPINFOHEADER;
    use windows::Win32::System::DataExchange::{
        CloseClipboard, GetClipboardData, IsClipboardFormatAvailable, OpenClipboard,
    };
    use windows::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};
    use windows::Win32::System::Ole::{CF_DIB, CF_HDROP, CF_UNICODETEXT};
    use windows::Win32::UI::Shell::{DragQueryFileW, HDROP};

    let mut out = Vec::new();
    unsafe {
        if OpenClipboard(None).is_err() {
            return out;
        }

        if IsClipboardFormatAvailable(CF_HDROP.0 as u32).is_ok() {
            if let Ok(handle) = GetClipboardData(CF_HDROP.0 as u32) {
                let hdrop = HDROP(handle.0);
                let count = DragQueryFileW(hdrop, u32::MAX, None).min(20);
                for i in 0..count {
                    let needed = DragQueryFileW(hdrop, i, None) as usize;
                    if needed == 0 {
                        continue;
                    }
                    let mut buf = vec![0u16; needed + 1];
                    DragQueryFileW(hdrop, i, Some(&mut buf));
                    let path = String::from_utf16_lossy(&buf[..needed]);
                    let file_name = Path::new(&path)
                        .file_name()
                        .map(|f| f.to_string_lossy().to_string())
                        .unwrap_or_else(|| path.clone());
                    out.push(CapturedClipboard::File { path, file_name });
                }
            }
        } else if IsClipboardFormatAvailable(CF_UNICODETEXT.0 as u32).is_ok() {
            if let Ok(handle) = GetClipboardData(CF_UNICODETEXT.0 as u32) {
                let hglobal = HGLOBAL(handle.0);
                let ptr = GlobalLock(hglobal) as *const u16;
                if !ptr.is_null() {
                    let mut len = 0usize;
                    while *ptr.add(len) != 0 && len < 65_536 {
                        len += 1;
                    }
                    let slice = std::slice::from_raw_parts(ptr, len);
                    let text = String::from_utf16_lossy(slice).trim().to_string();
                    let _ = GlobalUnlock(hglobal);
                    if !text.is_empty() {
                        if is_single_line_url(&text) {
                            out.push(CapturedClipboard::Link(text));
                        } else {
                            out.push(CapturedClipboard::Text(text));
                        }
                    }
                }
            }
        } else if IsClipboardFormatAvailable(CF_DIB.0 as u32).is_ok() {
            if let Ok(handle) = GetClipboardData(CF_DIB.0 as u32) {
                let hglobal = HGLOBAL(handle.0);
                let total_bytes = GlobalSize(hglobal);
                let ptr = GlobalLock(hglobal) as *const u8;
                if !ptr.is_null() && total_bytes >= std::mem::size_of::<BITMAPINFOHEADER>() {
                    let hdr = *(ptr as *const BITMAPINFOHEADER);
                    let w = hdr.biWidth.unsigned_abs();
                    let h = hdr.biHeight.unsigned_abs();
                    let bpp = hdr.biBitCount;
                    let top_down = hdr.biHeight < 0;
                    if w > 0 && h > 0 && w <= 8192 && h <= 8192 && (bpp == 24 || bpp == 32) {
                        let header_size = hdr.biSize as usize;
                        let stride = (w as usize * bpp as usize).div_ceil(32) * 4;
                        if header_size + stride * h as usize <= total_bytes {
                            let pixels = ptr.add(header_size);
                            let byte_step = bpp as usize / 8;
                            let mut full_rgba = vec![0u8; (w as usize) * (h as usize) * 4];
                            for y in 0..h as usize {
                                let src_row = if top_down { y } else { h as usize - 1 - y };
                                let row_ptr = pixels.add(src_row * stride);
                                let dst_row = &mut full_rgba[y * (w as usize) * 4..(y + 1) * (w as usize) * 4];
                                for x in 0..w as usize {
                                    let src_off = x * byte_step;
                                    let dst_off = x * 4;
                                    dst_row[dst_off] = *row_ptr.add(src_off + 2);
                                    dst_row[dst_off + 1] = *row_ptr.add(src_off + 1);
                                    dst_row[dst_off + 2] = *row_ptr.add(src_off);
                                    dst_row[dst_off + 3] = 255;
                                }
                            }

                            if let Some(full_img) = RgbaImage::from_raw(w, h, full_rgba) {
                                let mut full_png = Cursor::new(Vec::new());
                                if full_img.write_to(&mut full_png, ImageFormat::Png).is_ok() {
                                    let png_bytes = full_png.into_inner();
                                    let mut hasher = Sha256::new();
                                    hasher.update(b"image:");
                                    hasher.update(&png_bytes);
                                    let content_hash = format!("{:x}", hasher.finalize());

                                    let _ = std::fs::create_dir_all(images_dir);
                                    let file_path = images_dir.join(format!("{}.png", &content_hash[..24]));
                                    let saved_ok = file_path.exists()
                                        || std::fs::write(&file_path, &png_bytes).is_ok();

                                    // Crisp downscaled thumbnail for the island card grid
                                    let scale = ((w.max(h) as f32) / 360.0).max(1.0);
                                    let tw = ((w as f32) / scale).round().max(1.0) as u32;
                                    let th = ((h as f32) / scale).round().max(1.0) as u32;
                                    let thumb_img = if scale > 1.01 {
                                        image::imageops::resize(
                                            &full_img,
                                            tw,
                                            th,
                                            FilterType::Triangle,
                                        )
                                    } else {
                                        full_img
                                    };
                                    let mut thumb_png = Cursor::new(Vec::new());
                                    if saved_ok
                                        && thumb_img.write_to(&mut thumb_png, ImageFormat::Png).is_ok()
                                    {
                                        let b64 = base64::engine::general_purpose::STANDARD
                                            .encode(thumb_png.into_inner());
                                        out.push(CapturedClipboard::Image {
                                            preview_url: format!("data:image/png;base64,{b64}"),
                                            image_path: file_path.to_string_lossy().to_string(),
                                            label: format!("Screenshot {w}×{h}"),
                                            content_hash,
                                        });
                                    }
                                }
                            }
                        }
                    }
                    let _ = GlobalUnlock(hglobal);
                }
            }
        }

        let _ = CloseClipboard();
    }
    out
}

#[cfg(not(windows))]
pub fn read_windows_clipboard(_images_dir: &Path) -> Vec<CapturedClipboard> {
    Vec::new()
}

#[cfg(windows)]
pub fn write_text_to_windows_clipboard(text: &str) -> AppResult<()> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::Win32::Foundation::{GlobalFree, HANDLE};
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardSequenceNumber, OpenClipboard, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    use windows::Win32::System::Ole::CF_UNICODETEXT;

    let wide: Vec<u16> = OsStr::new(text)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let byte_len = wide.len() * std::mem::size_of::<u16>();

    unsafe {
        OpenClipboard(None)
            .map_err(|e| NaphIsleError::Platform(format!("OpenClipboard failed: {e}")))?;
        let _ = EmptyClipboard();

        let hmem = GlobalAlloc(GMEM_MOVEABLE, byte_len).map_err(|e| {
            let _ = CloseClipboard();
            NaphIsleError::Platform(format!("GlobalAlloc failed: {e}"))
        })?;

        let dst = GlobalLock(hmem) as *mut u16;
        if dst.is_null() {
            let _ = GlobalFree(hmem);
            let _ = CloseClipboard();
            return Err(NaphIsleError::Platform("GlobalLock returned null".into()));
        }
        std::ptr::copy_nonoverlapping(wide.as_ptr(), dst, wide.len());
        let _ = GlobalUnlock(hmem);

        if SetClipboardData(CF_UNICODETEXT.0 as u32, HANDLE(hmem.0)).is_err() {
            let _ = GlobalFree(hmem);
            let _ = CloseClipboard();
            return Err(NaphIsleError::Platform("SetClipboardData failed".into()));
        }
        let _ = CloseClipboard();
        LAST_SELF_WRITE_SEQ.store(GetClipboardSequenceNumber(), Ordering::Relaxed);
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn write_text_to_windows_clipboard(_text: &str) -> AppResult<()> {
    Ok(())
}

/// Write a full-resolution PNG file back to the Windows clipboard as a standard 32-bit `CF_DIB`
/// so pasting into Discord, Slack, Paint, Photoshop, or browsers pastes the real image.
#[cfg(windows)]
pub fn write_image_file_to_windows_clipboard(png_path: &str) -> AppResult<()> {
    use image::ImageFormat;
    use windows::Win32::Foundation::{GlobalFree, HANDLE};
    use windows::Win32::Graphics::Gdi::{BITMAPINFOHEADER, BI_RGB};
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardSequenceNumber, OpenClipboard, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    use windows::Win32::System::Ole::CF_DIB;

    let bytes = std::fs::read(png_path)?;
    let img = image::load_from_memory_with_format(&bytes, ImageFormat::Png)
        .map_err(|e| NaphIsleError::Platform(format!("PNG decode failed: {e}")))?
        .to_rgba8();
    let (w, h) = img.dimensions();
    if w == 0 || h == 0 {
        return Err(NaphIsleError::InvalidInput("Empty image".into()));
    }

    let header_size = std::mem::size_of::<BITMAPINFOHEADER>();
    let pixel_bytes = (w as usize) * (h as usize) * 4;
    let total_bytes = header_size + pixel_bytes;

    let header = BITMAPINFOHEADER {
        biSize: header_size as u32,
        biWidth: w as i32,
        biHeight: h as i32, // bottom-up DIB for maximum app compatibility
        biPlanes: 1,
        biBitCount: 32,
        biCompression: BI_RGB.0,
        biSizeImage: pixel_bytes as u32,
        ..Default::default()
    };

    unsafe {
        OpenClipboard(None)
            .map_err(|e| NaphIsleError::Platform(format!("OpenClipboard failed: {e}")))?;
        let _ = EmptyClipboard();

        let hmem = GlobalAlloc(GMEM_MOVEABLE, total_bytes).map_err(|e| {
            let _ = CloseClipboard();
            NaphIsleError::Platform(format!("GlobalAlloc failed: {e}"))
        })?;

        let ptr = GlobalLock(hmem) as *mut u8;
        if ptr.is_null() {
            let _ = GlobalFree(hmem);
            let _ = CloseClipboard();
            return Err(NaphIsleError::Platform("GlobalLock returned null".into()));
        }

        std::ptr::write(ptr as *mut BITMAPINFOHEADER, header);
        let dst_pixels = std::slice::from_raw_parts_mut(ptr.add(header_size), pixel_bytes);
        let raw = img.as_raw();
        let row_bytes = (w as usize) * 4;
        for y in 0..h as usize {
            let src_row = &raw[(h as usize - 1 - y) * row_bytes..(h as usize - y) * row_bytes];
            let dst_row = &mut dst_pixels[y * row_bytes..(y + 1) * row_bytes];
            let (src_px, _) = src_row.as_chunks::<4>();
            let (dst_px, _) = dst_row.as_chunks_mut::<4>();
            for (s, d) in src_px.iter().zip(dst_px.iter_mut()) {
                d[0] = s[2]; // B
                d[1] = s[1]; // G
                d[2] = s[0]; // R
                d[3] = s[3]; // A
            }
        }
        let _ = GlobalUnlock(hmem);

        if SetClipboardData(CF_DIB.0 as u32, HANDLE(hmem.0)).is_err() {
            let _ = GlobalFree(hmem);
            let _ = CloseClipboard();
            return Err(NaphIsleError::Platform("SetClipboardData CF_DIB failed".into()));
        }
        let _ = CloseClipboard();
        LAST_SELF_WRITE_SEQ.store(GetClipboardSequenceNumber(), Ordering::Relaxed);
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn write_image_file_to_windows_clipboard(_png_path: &str) -> AppResult<()> {
    Ok(())
}

/// Native Windows Save As dialog for exporting a clipboard PNG screenshot.
#[cfg(windows)]
pub fn save_image_as_native(src_png_path: &str, default_name: &str) -> AppResult<Option<String>> {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::UI::Controls::Dialogs::{
        GetSaveFileNameW, OFN_NOCHANGEDIR, OFN_OVERWRITEPROMPT, OPENFILENAMEW,
    };

    let filter: Vec<u16> = "PNG Image (*.png)\0*.png\0All Files (*.*)\0*.*\0\0"
        .encode_utf16()
        .collect();
    let title: Vec<u16> = "Save Screenshot\0".encode_utf16().collect();
    let def_ext: Vec<u16> = "png\0".encode_utf16().collect();

    let safe_name: String = default_name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' || c == ' ' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let initial = if safe_name.to_lowercase().ends_with(".png") {
        safe_name
    } else {
        format!("{safe_name}.png")
    };

    let mut buffer = vec![0u16; 2048];
    for (dst, src) in buffer.iter_mut().zip(initial.encode_utf16()) {
        *dst = src;
    }

    let mut ofn = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        lpstrFilter: PCWSTR(filter.as_ptr()),
        lpstrFile: PWSTR(buffer.as_mut_ptr()),
        nMaxFile: buffer.len() as u32,
        lpstrTitle: PCWSTR(title.as_ptr()),
        lpstrDefExt: PCWSTR(def_ext.as_ptr()),
        Flags: OFN_OVERWRITEPROMPT | OFN_NOCHANGEDIR,
        ..Default::default()
    };

    let ok = unsafe { GetSaveFileNameW(&mut ofn).as_bool() };
    if !ok {
        return Ok(None);
    }

    let end = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());
    let dest = String::from_utf16_lossy(&buffer[..end]);
    if dest.is_empty() {
        return Ok(None);
    }
    std::fs::copy(src_png_path, &dest)?;
    Ok(Some(dest))
}

#[cfg(not(windows))]
pub fn save_image_as_native(_src_png_path: &str, _default_name: &str) -> AppResult<Option<String>> {
    Ok(None)
}

/// Write real Windows Explorer file-drop handles (`CF_HDROP`) to the clipboard so pasting
/// into Explorer, Discord, or Slack pastes the actual files rather than plain path text.
#[cfg(windows)]
pub fn write_files_to_windows_clipboard(paths: &[String]) -> AppResult<()> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::Win32::Foundation::{GlobalFree, HANDLE};
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardSequenceNumber, OpenClipboard, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    use windows::Win32::System::Ole::CF_HDROP;
    use windows::Win32::UI::Shell::DROPFILES;

    if paths.is_empty() {
        return Ok(());
    }

    let mut wide_list: Vec<u16> = Vec::new();
    for p in paths {
        wide_list.extend(OsStr::new(p).encode_wide());
        wide_list.push(0);
    }
    wide_list.push(0); // double null terminator

    let header_size = std::mem::size_of::<DROPFILES>();
    let total_bytes = header_size + wide_list.len() * std::mem::size_of::<u16>();

    unsafe {
        OpenClipboard(None)
            .map_err(|e| NaphIsleError::Platform(format!("OpenClipboard failed: {e}")))?;
        let _ = EmptyClipboard();

        let hmem = GlobalAlloc(GMEM_MOVEABLE, total_bytes).map_err(|e| {
            let _ = CloseClipboard();
            NaphIsleError::Platform(format!("GlobalAlloc failed: {e}"))
        })?;

        let ptr = GlobalLock(hmem) as *mut u8;
        if ptr.is_null() {
            let _ = GlobalFree(hmem);
            let _ = CloseClipboard();
            return Err(NaphIsleError::Platform("GlobalLock returned null".into()));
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
            wide_list.len() * 2,
        );
        let _ = GlobalUnlock(hmem);

        if SetClipboardData(CF_HDROP.0 as u32, HANDLE(hmem.0)).is_err() {
            let _ = GlobalFree(hmem);
            let _ = CloseClipboard();
            return Err(NaphIsleError::Platform("SetClipboardData CF_HDROP failed".into()));
        }
        let _ = CloseClipboard();
        LAST_SELF_WRITE_SEQ.store(GetClipboardSequenceNumber(), Ordering::Relaxed);
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn write_files_to_windows_clipboard(_paths: &[String]) -> AppResult<()> {
    Ok(())
}
