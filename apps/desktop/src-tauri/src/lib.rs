mod agents;
mod audio;
mod autostart;
mod clipboard;
mod controls;
mod error;
mod files_shelf;
mod hotkey;
mod icons;
mod live_huds;
mod lyrics;
mod media;
mod models;
mod notifications;
mod privacy_dots;
mod single_instance;
mod storage;
mod updater;
mod vitals;
mod weather;
mod window_mgr;

use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::{Duration, Instant};

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_updater::UpdaterExt;

use crate::agents::{
    scan_running_coding_agents, start_hook_bridge, AgentDecision, AgentsManager,
};
use crate::clipboard::{
    current_clipboard_sequence, read_image_file_as_data_url, read_windows_clipboard,
    save_image_as_native, was_self_written_sequence, write_files_to_windows_clipboard,
    write_image_file_to_windows_clipboard, write_text_to_windows_clipboard, CapturedClipboard,
};
use crate::controls::KeepAwakeManager;
use crate::error::{AppResult, NaphIsleError};
use crate::files_shelf::{
    build_pinned_file, open_path_with_shell, pick_files_native, reveal_in_explorer,
    run_native_file_drag_blocking,
};
use crate::live_huds::LiveHudTracker;
use crate::lyrics::{fetch_lyrics_for_track, make_track_key, LyricsCache};
use crate::models::{
    AudioState, AutoHideMode, AutoHideState, ClipboardItem, ClipboardListResponse,
    CodingAgentsState, HotkeyStatus, InboxNotification, LiveHudEvent, MediaState, MonitorInfo,
    NaphIsleSettings, NoteItem, NoteUpsert, PinnedFile, PreviewRequest, PrivacyDotsState,
    QuickControlsState, SystemVitalsState, VolumeHudEvent, WeatherCityResult, WeatherState,
};
use crate::storage::{default_data_dir, now_millis, LocalStore};
use crate::vitals::VitalsSampler;
use crate::window_mgr::ActiveIslandBounds;

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDragOverlayEvent {
    pub active: bool,
    pub count: usize,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ZenOverlayState {
    pub active: bool,
    pub opacity: f64,
    pub tint_color: String,
}

impl Default for ZenOverlayState {
    fn default() -> Self {
        Self {
            active: false,
            opacity: 0.45,
            tint_color: "#090b10".into(),
        }
    }
}

#[derive(Clone)]
pub struct TrayMenuHandles {
    pub keep_awake: CheckMenuItem<tauri::Wry>,
    pub pause_clipboard: CheckMenuItem<tauri::Wry>,
    pub start_with_windows: CheckMenuItem<tauri::Wry>,
    pub shape_notch: CheckMenuItem<tauri::Wry>,
    pub shape_floating: CheckMenuItem<tauri::Wry>,
    pub edge_top: CheckMenuItem<tauri::Wry>,
    pub edge_bottom: CheckMenuItem<tauri::Wry>,
    pub edge_left: CheckMenuItem<tauri::Wry>,
    pub edge_right: CheckMenuItem<tauri::Wry>,
}

pub struct AppState {
    pub store: Arc<LocalStore>,
    pub settings: RwLock<NaphIsleSettings>,
    pub clipboard_paused: AtomicBool,
    pub agents: Arc<AgentsManager>,
    pub active_bounds: RwLock<ActiveIslandBounds>,
    pub cached_monitor: RwLock<Option<window_mgr::MonitorRect>>,
    pub context_menu_open: AtomicBool,
    pub hide_mode: AtomicU8,
    pub edge_revealed: AtomicBool,
    pub event_peek_active: AtomicBool,
    pub os_file_drag_over: AtomicBool,
    pub native_drag_out_active: AtomicBool,
    pub lyrics_cache: Arc<LyricsCache>,
    pub lyrics_inflight: RwLock<HashSet<String>>,
    pub zen_state: RwLock<ZenOverlayState>,
    pub preview_request: RwLock<Option<PreviewRequest>>,
    pub keep_awake: Arc<KeepAwakeManager>,
    pub live_hud_tracker: Arc<Mutex<LiveHudTracker>>,
    pub controls_cache: RwLock<QuickControlsState>,
    pub eyedropper_cancel: Arc<AtomicBool>,
    pub weather_cache: RwLock<WeatherState>,
    pub vitals_sampler: Arc<Mutex<VitalsSampler>>,
    pub vitals_polling: AtomicBool,
    pub hotkey_manager: RwLock<Option<Arc<hotkey::HotkeyManager>>>,
    pub tray_handles: RwLock<Option<TrayMenuHandles>>,
}

impl AppState {
    fn read_settings(&self) -> NaphIsleSettings {
        self.settings.read().map(|s| s.clone()).unwrap_or_default()
    }

    fn read_bounds(&self) -> ActiveIslandBounds {
        self.active_bounds.read().map(|b| *b).unwrap_or_default()
    }

    fn read_cached_monitor(&self) -> Option<window_mgr::MonitorRect> {
        self.cached_monitor.read().ok().and_then(|m| *m)
    }

    fn set_cached_monitor(&self, mon: Option<window_mgr::MonitorRect>) {
        if let Ok(mut guard) = self.cached_monitor.write() {
            *guard = mon;
        }
    }

    fn read_hide_mode(&self) -> AutoHideMode {
        AutoHideMode::from_u8(self.hide_mode.load(Ordering::Relaxed))
    }

    fn set_hide_mode(&self, mode: AutoHideMode) {
        self.hide_mode.store(mode.as_u8(), Ordering::Relaxed);
    }

    fn sync_tray_menu(&self) {
        let handles = self.tray_handles.read().ok().and_then(|g| g.clone());
        let Some(h) = handles else {
            return;
        };
        let s = self.read_settings();
        let ka_active = self.keep_awake.snapshot().active;
        let clip_paused = self.clipboard_paused.load(Ordering::Relaxed);
        let _ = h.keep_awake.set_checked(ka_active);
        let _ = h.pause_clipboard.set_checked(clip_paused);
        let _ = h.start_with_windows.set_checked(s.start_with_windows);
        let _ = h.shape_notch.set_checked(s.shape == "notch");
        let _ = h.shape_floating.set_checked(s.shape == "floating");
        let _ = h.edge_top.set_checked(s.edge == "top");
        let _ = h.edge_bottom.set_checked(s.edge == "bottom");
        let _ = h.edge_left.set_checked(s.edge == "left");
        let _ = h.edge_right.set_checked(s.edge == "right");
    }
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> NaphIsleSettings {
    state.read_settings()
}

#[tauri::command]
fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    patch: serde_json::Value,
) -> AppResult<NaphIsleSettings> {
    let prev = state.read_settings();
    let next = prev.apply_patch(&patch)?;

    // Only write Registry or reposition HWND when those specific fields actually changed!
    if next.start_with_windows != prev.start_with_windows {
        let _ = autostart::set_start_with_windows(next.start_with_windows);
    }
    state.store.save_settings(&next)?;
    if let Ok(mut guard) = state.settings.write() {
        *guard = next.clone();
    }
    if next.edge != prev.edge || next.monitor_id != prev.monitor_id || next.shape != prev.shape {
        state.set_cached_monitor(window_mgr::resolve_target_monitor(&next));
        if let Some(win) = app.get_webview_window("island") {
            window_mgr::anchor_island_canvas(&win, &next);
        }
    }
    if next.global_hotkey != prev.global_hotkey {
        if let Ok(guard) = state.hotkey_manager.read() {
            if let Some(mgr) = guard.as_ref() {
                let status = mgr.apply(&next.global_hotkey);
                let _ = app.emit("naphisle:hotkey-status", &status);
            }
        }
    }
    state.sync_tray_menu();
    let _ = app.emit("naphisle:settings", &next);
    Ok(next)
}

#[tauri::command]
fn reset_settings(app: AppHandle, state: State<'_, AppState>) -> AppResult<NaphIsleSettings> {
    let prev = state.read_settings();
    let defaults = NaphIsleSettings::for_reset();
    if defaults.start_with_windows != prev.start_with_windows {
        let _ = autostart::set_start_with_windows(defaults.start_with_windows);
    }
    state.store.save_settings(&defaults)?;
    if let Ok(mut guard) = state.settings.write() {
        *guard = defaults.clone();
    }
    state.set_cached_monitor(window_mgr::resolve_target_monitor(&defaults));
    if let Some(win) = app.get_webview_window("island") {
        window_mgr::anchor_island_canvas(&win, &defaults);
    }
    if let Ok(guard) = state.hotkey_manager.read() {
        if let Some(mgr) = guard.as_ref() {
            let status = mgr.apply(&defaults.global_hotkey);
            let _ = app.emit("naphisle:hotkey-status", &status);
        }
    }
    state.sync_tray_menu();
    let _ = app.emit("naphisle:settings", &defaults);
    Ok(defaults)
}

#[tauri::command]
fn get_hotkey_status(state: State<'_, AppState>) -> HotkeyStatus {
    state
        .hotkey_manager
        .read()
        .ok()
        .and_then(|g| g.as_ref().map(|m| m.status()))
        .unwrap_or_default()
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
async fn check_for_updates() -> updater::UpdateCheckResult {
    let current = env!("CARGO_PKG_VERSION").to_string();
    tokio::task::spawn_blocking(move || updater::check_for_updates_blocking(&current))
        .await
        .unwrap_or_else(|_| {
            updater::UpdateCheckResult::error(
                env!("CARGO_PKG_VERSION"),
                "Update check task interrupted.",
            )
        })
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateInstallProgress {
    stage: String,
    downloaded: u64,
    total: Option<u64>,
    percent: Option<u8>,
    message: Option<String>,
}

#[tauri::command]
async fn install_update(app: AppHandle) -> AppResult<()> {
    let emit_progress = |stage: &str, downloaded: u64, total: Option<u64>, message: Option<String>| {
        let percent = total
            .filter(|&t| t > 0)
            .map(|t| ((downloaded.saturating_mul(100)) / t).min(100) as u8);
        let _ = app.emit(
            "naphisle:update-progress",
            &UpdateInstallProgress {
                stage: stage.to_string(),
                downloaded,
                total,
                percent,
                message,
            },
        );
    };

    emit_progress("checking", 0, None, Some("Verifying signed update package...".into()));

    let updater = app
        .updater()
        .map_err(|e| NaphIsleError::Platform(format!("Updater unavailable: {e}")))?;

    let update = updater.check().await.map_err(|e| {
        let msg = format!(
            "Signed in-app update metadata is not available yet ({e}). Use Download installer manually below."
        );
        emit_progress("error", 0, None, Some(msg.clone()));
        NaphIsleError::Platform(msg)
    })?;

    let Some(update) = update else {
        let msg = "No signed in-app update package was found for this version — use Download installer manually below.".to_string();
        emit_progress("error", 0, None, Some(msg.clone()));
        return Err(NaphIsleError::Platform(msg));
    };

    let downloaded_bytes = Arc::new(std::sync::atomic::AtomicU64::new(0));
    let dl_counter = Arc::clone(&downloaded_bytes);
    let app_for_chunk = app.clone();
    let app_for_finish = app.clone();

    update
        .download_and_install(
            move |chunk_len, content_len| {
                let total_so_far = dl_counter
                    .fetch_add(chunk_len as u64, Ordering::Relaxed)
                    .saturating_add(chunk_len as u64);
                let percent = content_len
                    .filter(|&t| t > 0)
                    .map(|t| ((total_so_far.saturating_mul(100)) / t).min(100) as u8);
                let _ = app_for_chunk.emit(
                    "naphisle:update-progress",
                    &UpdateInstallProgress {
                        stage: "downloading".into(),
                        downloaded: total_so_far,
                        total: content_len,
                        percent,
                        message: None,
                    },
                );
            },
            move || {
                let _ = app_for_finish.emit(
                    "naphisle:update-progress",
                    &UpdateInstallProgress {
                        stage: "installing".into(),
                        downloaded: 0,
                        total: None,
                        percent: Some(100),
                        message: Some("Installing update and restarting NaphIsle...".into()),
                    },
                );
            },
        )
        .await
        .map_err(|e| {
            let msg = format!("Could not install update: {e}");
            emit_progress("error", 0, None, Some(msg.clone()));
            NaphIsleError::Platform(msg)
        })?;

    app.restart();
}

#[tauri::command]
fn list_monitors() -> Vec<MonitorInfo> {
    window_mgr::list_monitors()
}

#[tauri::command]
fn set_island_bounds(
    app: AppHandle,
    state: State<'_, AppState>,
    expanded: bool,
    width: f64,
    height: f64,
) {
    let prev_expanded = state.read_bounds().expanded;
    if let Ok(mut b) = state.active_bounds.write() {
        *b = ActiveIslandBounds {
            expanded,
            width,
            height,
        };
    }
    if let Some(win) = app.get_webview_window("island") {
        let _ = win.set_focusable(expanded);
        if expanded && !prev_expanded {
            let _ = win.set_focus();
        }
    }
}

#[tauri::command]
fn set_context_menu_open(state: State<'_, AppState>, open: bool) {
    state.context_menu_open.store(open, Ordering::Relaxed);
}

#[tauri::command]
fn set_event_peek_active(state: State<'_, AppState>, active: bool) {
    state.event_peek_active.store(active, Ordering::Relaxed);
}

async fn open_settings_window_at_section(
    app: AppHandle,
    section: Option<&str>,
) -> AppResult<()> {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        if let Some(sec) = section {
            let _ = app.emit("naphisle:settings-section", sec);
        }
        return Ok(());
    }
    let url = match section {
        Some(sec) if !sec.is_empty() => format!("settings.html#{sec}"),
        _ => "settings.html".to_string(),
    };
    WebviewWindowBuilder::new(&app, "settings", WebviewUrl::App(url.into()))
        .title("NaphIsle Settings")
        .inner_size(760.0, 560.0)
        .min_inner_size(640.0, 480.0)
        .background_color(tauri::window::Color(14, 14, 16, 255))
        .center()
        .build()
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
    Ok(())
}

#[tauri::command]
async fn open_settings_window(app: AppHandle) -> AppResult<()> {
    open_settings_window_at_section(app, None).await
}

#[tauri::command]
fn get_preview_state(state: State<'_, AppState>) -> Option<PreviewRequest> {
    state.preview_request.read().ok().and_then(|g| g.clone())
}

#[tauri::command]
async fn open_preview_window(
    app: AppHandle,
    state: State<'_, AppState>,
    request: PreviewRequest,
) -> AppResult<()> {
    if let Ok(mut guard) = state.preview_request.write() {
        *guard = Some(request.clone());
    }

    let (title, width, height) = match &request {
        PreviewRequest::ClipboardImage { title, .. } => {
            (format!("{title} — NaphIsle Preview"), 780.0, 560.0)
        }
        PreviewRequest::FileImage { title, .. } => {
            (format!("{title} — NaphIsle Preview"), 780.0, 560.0)
        }
        PreviewRequest::ClipboardText { .. } => ("Edit Clipboard Item — NaphIsle".into(), 620.0, 460.0),
        PreviewRequest::Note { .. } => ("Note Editor — NaphIsle".into(), 660.0, 520.0),
    };

    if let Some(win) = app.get_webview_window("preview") {
        let _ = win.set_title(&title);
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        let _ = app.emit("naphisle:preview", &request);
        return Ok(());
    }

    WebviewWindowBuilder::new(&app, "preview", WebviewUrl::App("preview.html".into()))
        .title(&title)
        .inner_size(width, height)
        .min_inner_size(460.0, 340.0)
        .background_color(tauri::window::Color(11, 11, 13, 255))
        .center()
        .build()
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
    let _ = app.emit("naphisle:preview", &request);
    Ok(())
}

#[tauri::command]
fn close_preview_window(app: AppHandle) {
    if let Some(win) = app.get_webview_window("preview") {
        let _ = win.close();
    }
}

#[tauri::command]
fn open_external_url(url: String) -> AppResult<()> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
        return Err(NaphIsleError::InvalidInput(
            "Only http:// and https:// URLs can be opened".into(),
        ));
    }
    open_path_with_shell(trimmed)
}

#[tauri::command]
fn get_zen_overlay_state(state: State<'_, AppState>) -> ZenOverlayState {
    state.zen_state.read().map(|z| z.clone()).unwrap_or_default()
}

#[tauri::command]
async fn set_zen_overlay(
    app: AppHandle,
    state: State<'_, AppState>,
    active: bool,
    opacity: f64,
    tint_color: String,
) -> AppResult<()> {
    let payload = ZenOverlayState {
        active,
        opacity,
        tint_color,
    };
    if let Ok(mut z) = state.zen_state.write() {
        *z = payload.clone();
    }

    let win = if let Some(existing) = app.get_webview_window("zen-overlay") {
        existing
    } else {
        let created = WebviewWindowBuilder::new(
            &app,
            "zen-overlay",
            WebviewUrl::App("zen-overlay.html".into()),
        )
        .title("NaphIsle Zen")
        .decorations(false)
        .transparent(true)
        .always_on_top(false)
        .skip_taskbar(true)
        .fullscreen(true)
        .build()
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        let _ = created.set_ignore_cursor_events(true);
        created
    };

    if active {
        let _ = win.show();
    } else {
        let _ = win.hide();
    }
    let _ = app.emit("naphisle:zen-overlay", &payload);
    Ok(())
}

#[tauri::command]
fn hide_island_temporarily(app: AppHandle) {
    if let Some(win) = app.get_webview_window("island") {
        let _ = win.hide();
    }
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn open_data_dir(state: State<'_, AppState>) -> AppResult<()> {
    open_path_with_shell(&state.store.data_dir().to_string_lossy())
}

// ── Media (SMTC + Synced Lyrics) ───────────────────────────────────────────
fn attach_cached_lyrics(state: &AppState, media: &mut MediaState) {
    if !media.has_session || media.title.is_empty() {
        media.lyrics_status = "idle".into();
        media.lyrics_source = None;
        return;
    }
    let key = make_track_key(&media.artist, &media.title);
    if let Some(cached) = state.lyrics_cache.get(&key) {
        media.lyrics = cached.lines;
        media.lyrics_synced = cached.synced;
        media.lyrics_status = cached.status;
        media.lyrics_source = cached.source;
    } else if let Some(persisted) = state.store.get_cached_lyrics(&key) {
        media.lyrics = persisted.lines.clone();
        media.lyrics_synced = persisted.synced;
        media.lyrics_status = persisted.status.clone();
        media.lyrics_source = persisted.source.clone();
        state.lyrics_cache.insert(key.clone(), persisted);
    } else {
        let in_flight = state
            .lyrics_inflight
            .read()
            .map(|set| set.contains(&key))
            .unwrap_or(false);
        media.lyrics_status = if in_flight {
            "loading".into()
        } else {
            "idle".into()
        };
        media.lyrics_source = None;
    }
    media.lyrics_offset_ms = state.store.get_lyrics_offset_ms(&key);
}

fn ensure_lyrics_fetch_spawned(app: &AppHandle, state: &AppState, media: &MediaState) {
    if !media.has_session || media.title.is_empty() {
        return;
    }
    let key = make_track_key(&media.artist, &media.title);
    if state.lyrics_cache.get(&key).is_some() {
        return;
    }
    if let Some(persisted) = state.store.get_cached_lyrics(&key) {
        state.lyrics_cache.insert(key, persisted);
        return;
    }
    {
        let Ok(mut inflight) = state.lyrics_inflight.write() else {
            return;
        };
        if !inflight.insert(key.clone()) {
            return;
        }
    }

    let artist = media.artist.clone();
    let title = media.title.clone();
    let album = media.album.clone();
    let duration = media.duration_sec;
    let source_key = media.source_key.clone();
    let cache = Arc::clone(&state.lyrics_cache);
    let store = Arc::clone(&state.store);
    let app_handle = app.clone();

    tauri::async_runtime::spawn(async move {
        let fetched = tokio::task::spawn_blocking(move || {
            fetch_lyrics_for_track(&artist, &title, &album, duration, &source_key)
        })
        .await;

        let entry = match fetched {
            Ok(Ok(definitive)) => {
                if !definitive.lines.is_empty() {
                    let _ = store.save_cached_lyrics(&key, &definitive);
                }
                definitive
            }
            _ => lyrics::CachedLyrics::error(),
        };
        cache.insert(key.clone(), entry);

        let st = app_handle.state::<AppState>();
        if let Ok(mut inflight) = st.lyrics_inflight.write() {
            inflight.remove(&key);
        }
        if let Ok(mut latest) = tokio::task::spawn_blocking(media::read_smtc_media_state).await {
            attach_cached_lyrics(&st, &mut latest);
            let _ = app_handle.emit("naphisle:media", &latest);
        }
    });
}

#[tauri::command]
async fn get_media_state(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<MediaState, NaphIsleError> {
    let mut m = tokio::task::spawn_blocking(media::read_smtc_media_state)
        .await
        .unwrap_or_default();
    ensure_lyrics_fetch_spawned(&app, &state, &m);
    attach_cached_lyrics(&state, &mut m);
    Ok(m)
}

#[tauri::command]
async fn select_media_session(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
) -> Result<MediaState, NaphIsleError> {
    media::select_media_session(&session_id);
    let mut next = tokio::task::spawn_blocking(media::read_smtc_media_state)
        .await
        .unwrap_or_default();
    ensure_lyrics_fetch_spawned(&app, &state, &next);
    attach_cached_lyrics(&state, &mut next);
    let _ = app.emit("naphisle:media", &next);
    Ok(next)
}

#[tauri::command]
async fn media_control(app: AppHandle, state: State<'_, AppState>, action: String) -> AppResult<()> {
    tokio::task::spawn_blocking(move || media::send_smtc_command(&action))
        .await
        .map_err(|e| NaphIsleError::Platform(e.to_string()))??;
    let mut next = tokio::task::spawn_blocking(media::read_smtc_media_state)
        .await
        .unwrap_or_default();
    attach_cached_lyrics(&state, &mut next);
    let _ = app.emit("naphisle:media", &next);
    Ok(())
}

#[tauri::command]
async fn media_seek(app: AppHandle, state: State<'_, AppState>, position_sec: f64) -> AppResult<()> {
    tokio::task::spawn_blocking(move || media::seek_smtc(position_sec))
        .await
        .map_err(|e| NaphIsleError::Platform(e.to_string()))??;
    let mut next = tokio::task::spawn_blocking(media::read_smtc_media_state)
        .await
        .unwrap_or_default();
    attach_cached_lyrics(&state, &mut next);
    let _ = app.emit("naphisle:media", &next);
    Ok(())
}

#[tauri::command]
async fn set_media_app_volume(
    app: AppHandle,
    state: State<'_, AppState>,
    volume: u8,
    muted: Option<bool>,
) -> AppResult<()> {
    let source = media::last_known_media_source_app();
    tokio::task::spawn_blocking(move || {
        audio::set_media_app_volume_by_source(&source, volume, muted)
    })
    .await
    .map_err(|e| NaphIsleError::Platform(e.to_string()))??;

    // Immediately emit refreshed MediaState & AudioState so sliders stay in sync!
    if let Ok(mut next_media) = tokio::task::spawn_blocking(media::read_smtc_media_state).await {
        attach_cached_lyrics(&state, &mut next_media);
        let _ = app.emit("naphisle:media", &next_media);
    }
    if let Ok(next_audio) = tokio::task::spawn_blocking(audio::read_wasapi_audio_state).await {
        let _ = app.emit("naphisle:audio", &next_audio);
    }
    Ok(())
}

#[tauri::command]
fn focus_media_app() {
    let target = media::last_known_media_target();
    if !target.source_app.is_empty() || !target.source_key.is_empty() {
        let _ = window_mgr::focus_media_target(
            &target.source_app,
            &target.source_key,
            &target.source_label,
            &target.track_title,
        );
    }
}

#[tauri::command]
async fn set_lyrics_offset(
    app: AppHandle,
    state: State<'_, AppState>,
    offset_ms: i64,
) -> AppResult<()> {
    let key = media::last_known_track_key();
    if !key.is_empty() {
        state.store.set_lyrics_offset_ms(&key, offset_ms)?;
    }
    if let Ok(mut next) = tokio::task::spawn_blocking(media::read_smtc_media_state).await {
        attach_cached_lyrics(&state, &mut next);
        let _ = app.emit("naphisle:media", &next);
    }
    Ok(())
}

#[tauri::command]
async fn retry_lyrics(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    let mut current = tokio::task::spawn_blocking(media::read_smtc_media_state)
        .await
        .unwrap_or_default();
    if current.has_session && !current.title.is_empty() {
        let key = make_track_key(&current.artist, &current.title);
        state.lyrics_cache.remove(&key);
        let _ = state.store.delete_cached_lyrics(&key);
        ensure_lyrics_fetch_spawned(&app, &state, &current);
        attach_cached_lyrics(&state, &mut current);
        let _ = app.emit("naphisle:media", &current);
    }
    Ok(())
}

// ── Audio (WASAPI) ─────────────────────────────────────────────────────────
#[tauri::command]
async fn get_audio_state() -> AudioState {
    tokio::task::spawn_blocking(audio::read_wasapi_audio_state)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn set_master_volume(app: AppHandle, volume: u8, muted: Option<bool>) -> AppResult<()> {
    tokio::task::spawn_blocking(move || audio::set_wasapi_master_volume(volume, muted))
        .await
        .map_err(|e| NaphIsleError::Platform(e.to_string()))??;
    let next = tokio::task::spawn_blocking(audio::read_wasapi_audio_state)
        .await
        .unwrap_or_default();
    let _ = app.emit("naphisle:audio", &next);
    Ok(())
}

#[tauri::command]
async fn set_input_volume(app: AppHandle, volume: u8, muted: Option<bool>) -> AppResult<()> {
    tokio::task::spawn_blocking(move || audio::set_wasapi_input_volume(volume, muted))
        .await
        .map_err(|e| NaphIsleError::Platform(e.to_string()))??;
    let next = tokio::task::spawn_blocking(audio::read_wasapi_audio_state)
        .await
        .unwrap_or_default();
    let _ = app.emit("naphisle:audio", &next);
    Ok(())
}

#[tauri::command]
async fn set_app_volume(
    app: AppHandle,
    session_id: String,
    volume: u8,
    muted: Option<bool>,
) -> AppResult<()> {
    tokio::task::spawn_blocking(move || audio::set_wasapi_app_volume(&session_id, volume, muted))
        .await
        .map_err(|e| NaphIsleError::Platform(e.to_string()))??;
    let next = tokio::task::spawn_blocking(audio::read_wasapi_audio_state)
        .await
        .unwrap_or_default();
    let _ = app.emit("naphisle:audio", &next);
    Ok(())
}

#[tauri::command]
async fn set_output_device(app: AppHandle, device_id: String) -> AppResult<()> {
    tokio::task::spawn_blocking(move || audio::set_wasapi_default_output_device(&device_id))
        .await
        .map_err(|e| NaphIsleError::Platform(e.to_string()))??;
    let next = tokio::task::spawn_blocking(audio::read_wasapi_audio_state)
        .await
        .unwrap_or_default();
    let _ = app.emit("naphisle:audio", &next);
    Ok(())
}

// ── Notes ──────────────────────────────────────────────────────────────────
#[tauri::command]
fn list_notes(state: State<'_, AppState>) -> AppResult<Vec<NoteItem>> {
    state.store.list_notes()
}

#[tauri::command]
fn upsert_note(
    app: AppHandle,
    state: State<'_, AppState>,
    note: NoteUpsert,
) -> AppResult<NoteItem> {
    let saved = state.store.upsert_note(note)?;
    if let Ok(all) = state.store.list_notes() {
        let _ = app.emit("naphisle:notes", &all);
    }
    Ok(saved)
}

#[tauri::command]
fn delete_note(app: AppHandle, state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.store.delete_note(&id)?;
    if let Ok(all) = state.store.list_notes() {
        let _ = app.emit("naphisle:notes", &all);
    }
    Ok(())
}

// ── Inbox Notifications ────────────────────────────────────────────────────
#[tauri::command]
fn list_notifications(state: State<'_, AppState>) -> AppResult<Vec<InboxNotification>> {
    let mut items = state.store.list_notifications()?;
    for item in &mut items {
        if item.icon_data_url.is_none() {
            item.icon_data_url = icons::resolve_app_icon_data_url(&item.app_name);
        }
    }
    Ok(items)
}

#[tauri::command]
fn dismiss_notification(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> AppResult<()> {
    state.store.dismiss_notification(&id)?;
    if let Ok(all) = state.store.list_notifications() {
        let _ = app.emit("naphisle:notifications", &all);
    }
    Ok(())
}

#[tauri::command]
fn clear_notifications(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    state.store.clear_notifications()?;
    let _ = app.emit("naphisle:notifications", Vec::<InboxNotification>::new());
    Ok(())
}

#[tauri::command]
fn open_notification_app(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> AppResult<()> {
    let app_name = state
        .store
        .list_notifications()?
        .into_iter()
        .find(|n| n.id == id)
        .map(|n| n.app_name);
    state.store.mark_notification_read(&id)?;
    if let Ok(all) = state.store.list_notifications() {
        let _ = app.emit("naphisle:notifications", &all);
    }
    if let Some(name) = app_name {
        let _ = window_mgr::focus_window_by_process_hint(&name);
    }
    Ok(())
}

#[tauri::command]
fn trigger_test_notification(
    app: AppHandle,
    state: State<'_, AppState>,
    title: String,
    body: String,
    app_name: String,
) -> AppResult<()> {
    let item = notifications::record_incoming_notification(&state.store, &app_name, &title, &body)?;
    if let Ok(all) = state.store.list_notifications() {
        let _ = app.emit("naphisle:notifications", &all);
    }
    if !notifications::is_focus_assist_quiet() {
        let _ = app.emit("naphisle:notification-banner", &item);
    }
    Ok(())
}

// ── Clipboard ──────────────────────────────────────────────────────────────
#[tauri::command]
fn list_clipboard(state: State<'_, AppState>) -> AppResult<ClipboardListResponse> {
    Ok(ClipboardListResponse {
        items: state.store.list_clipboard()?,
        paused: state.clipboard_paused.load(Ordering::Relaxed),
    })
}

#[tauri::command]
fn copy_clipboard_item(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let item = state.store.get_clipboard_item(&id)?;
    if item.kind == "file" {
        write_files_to_windows_clipboard(&[item.text])
    } else if item.kind == "image" {
        if let Some(ref path) = item.image_path {
            write_image_file_to_windows_clipboard(path)
        } else {
            write_text_to_windows_clipboard(&item.text)
        }
    } else {
        write_text_to_windows_clipboard(&item.text)
    }
}

#[tauri::command]
fn update_clipboard_item(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    text: String,
) -> AppResult<ClipboardItem> {
    let updated = state.store.update_clipboard_item_text(&id, &text)?;
    emit_clipboard(&app, &state);
    Ok(updated)
}

#[tauri::command]
async fn get_clipboard_full_image(
    state: State<'_, AppState>,
    id: String,
) -> Result<Option<String>, NaphIsleError> {
    let item = state.store.get_clipboard_item(&id)?;
    if let Some(path) = item.image_path {
        let loaded = tokio::task::spawn_blocking(move || read_image_file_as_data_url(&path))
            .await
            .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
        if let Ok(url) = loaded {
            return Ok(Some(url));
        }
    }
    Ok(item.preview_url)
}

#[tauri::command]
async fn save_clipboard_image_as(
    state: State<'_, AppState>,
    id: String,
) -> Result<Option<String>, NaphIsleError> {
    let item = state.store.get_clipboard_item(&id)?;
    let Some(path) = item.image_path else {
        return Ok(None);
    };
    let name = item.file_name.unwrap_or(item.text);
    tokio::task::spawn_blocking(move || save_image_as_native(&path, &name))
        .await
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?
}

#[tauri::command]
fn toggle_pin_clipboard(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> AppResult<()> {
    state.store.toggle_pin_clipboard(&id)?;
    emit_clipboard(&app, &state);
    Ok(())
}

#[tauri::command]
fn delete_clipboard_item(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> AppResult<()> {
    state.store.delete_clipboard_item(&id)?;
    emit_clipboard(&app, &state);
    Ok(())
}

#[tauri::command]
fn clear_clipboard(
    app: AppHandle,
    state: State<'_, AppState>,
    keep_pinned: bool,
) -> AppResult<()> {
    state.store.clear_clipboard(keep_pinned)?;
    emit_clipboard(&app, &state);
    Ok(())
}

#[tauri::command]
fn set_clipboard_paused(app: AppHandle, state: State<'_, AppState>, paused: bool) {
    state.clipboard_paused.store(paused, Ordering::Relaxed);
    state.sync_tray_menu();
    emit_clipboard(&app, &state);
}

fn emit_clipboard(app: &AppHandle, state: &AppState) {
    if let Ok(items) = state.store.list_clipboard() {
        let _ = app.emit(
            "naphisle:clipboard",
            ClipboardListResponse {
                items,
                paused: state.clipboard_paused.load(Ordering::Relaxed),
            },
        );
    }
}

// ── Pinned Files ───────────────────────────────────────────────────────────
#[tauri::command]
fn list_pinned_files(state: State<'_, AppState>) -> AppResult<Vec<PinnedFile>> {
    state.store.list_pinned_files()
}

#[tauri::command]
async fn pick_files_dialog(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<PinnedFile>, NaphIsleError> {
    let chosen = tokio::task::spawn_blocking(pick_files_native)
        .await
        .unwrap_or_default();
    if chosen.is_empty() {
        return state.store.list_pinned_files();
    }
    let store = Arc::clone(&state.store);
    let all = tokio::task::spawn_blocking(move || -> AppResult<Vec<PinnedFile>> {
        for p in chosen {
            let pf = build_pinned_file(&p);
            store.add_pinned_file(pf)?;
        }
        store.list_pinned_files()
    })
    .await
    .map_err(|e| NaphIsleError::Platform(e.to_string()))??;
    let _ = app.emit("naphisle:files", &all);
    Ok(all)
}

#[tauri::command]
fn add_pinned_files(
    app: AppHandle,
    state: State<'_, AppState>,
    paths: Vec<String>,
) -> AppResult<Vec<PinnedFile>> {
    for p in paths {
        let pf = build_pinned_file(&p);
        state.store.add_pinned_file(pf)?;
    }
    let all = state.store.list_pinned_files()?;
    let _ = app.emit("naphisle:files", &all);
    Ok(all)
}

#[tauri::command]
fn remove_pinned_files(
    app: AppHandle,
    state: State<'_, AppState>,
    ids: Vec<String>,
) -> AppResult<()> {
    state.store.remove_pinned_files(&ids)?;
    if let Ok(all) = state.store.list_pinned_files() {
        let _ = app.emit("naphisle:files", &all);
    }
    Ok(())
}

#[tauri::command]
fn open_pinned_file(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let all = state.store.list_pinned_files()?;
    let file = all
        .into_iter()
        .find(|f| f.id == id)
        .ok_or_else(|| NaphIsleError::NotFound(format!("pinned file {id}")))?;
    open_path_with_shell(&file.path)
}

#[tauri::command]
fn reveal_pinned_file(state: State<'_, AppState>, id: String) -> AppResult<()> {
    let all = state.store.list_pinned_files()?;
    let file = all
        .into_iter()
        .find(|f| f.id == id)
        .ok_or_else(|| NaphIsleError::NotFound(format!("pinned file {id}")))?;
    reveal_in_explorer(&file.path)
}

#[tauri::command]
async fn get_pinned_file_full_image(
    state: State<'_, AppState>,
    id: String,
) -> Result<Option<String>, NaphIsleError> {
    let all = state.store.list_pinned_files()?;
    let file = all
        .into_iter()
        .find(|f| f.id == id)
        .ok_or_else(|| NaphIsleError::NotFound(format!("pinned file {id}")))?;
    let path = file.path.clone();
    let loaded = tokio::task::spawn_blocking(move || read_image_file_as_data_url(&path))
        .await
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
    if let Ok(url) = loaded {
        return Ok(Some(url));
    }
    Ok(file.thumbnail_url)
}

#[tauri::command]
fn copy_pinned_files(state: State<'_, AppState>, ids: Vec<String>) -> AppResult<()> {
    let all = state.store.list_pinned_files()?;
    let paths: Vec<String> = all
        .into_iter()
        .filter(|f| ids.contains(&f.id))
        .map(|f| f.path)
        .collect();
    if !paths.is_empty() {
        write_files_to_windows_clipboard(&paths)?;
    }
    Ok(())
}

#[tauri::command]
fn clear_pinned_files(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    state.store.clear_pinned_files()?;
    let empty: Vec<PinnedFile> = Vec::new();
    let _ = app.emit("naphisle:files", &empty);
    Ok(())
}

#[tauri::command]
async fn start_native_file_drag(app: AppHandle, ids: Vec<String>) -> AppResult<()> {
    let paths: Vec<String> = {
        let state = app.state::<AppState>();
        let all = state.store.list_pinned_files()?;
        all.into_iter()
            .filter(|f| ids.contains(&f.id))
            .map(|f| f.path)
            .collect()
    };
    if paths.is_empty() {
        return Ok(());
    }

    let app_clone = app.clone();
    let (tx, rx) = tokio::sync::oneshot::channel::<AppResult<()>>();
    std::thread::spawn(move || {
        struct DragOutGuard(AppHandle);
        impl Drop for DragOutGuard {
            fn drop(&mut self) {
                let st = self.0.state::<AppState>();
                st.native_drag_out_active.store(false, Ordering::Relaxed);
            }
        }

        {
            let st = app_clone.state::<AppState>();
            st.native_drag_out_active.store(true, Ordering::Relaxed);
            st.os_file_drag_over.store(false, Ordering::Relaxed);
        }
        let _guard = DragOutGuard(app_clone.clone());
        let res = run_native_file_drag_blocking(&paths);
        let _ = tx.send(res);
    });

    rx.await
        .map_err(|e| NaphIsleError::Platform(format!("native drag thread cancelled: {e}")))?
}

// ── Coding Agents ──────────────────────────────────────────────────────────
#[tauri::command]
async fn get_coding_agents_state(
    state: State<'_, AppState>,
) -> Result<CodingAgentsState, NaphIsleError> {
    Ok(state.agents.snapshot().await)
}

#[tauri::command]
async fn respond_to_agent_prompt(
    app: AppHandle,
    state: State<'_, AppState>,
    prompt_id: String,
    option_id: String,
    custom_text: Option<String>,
) -> AppResult<()> {
    let updated = state
        .agents
        .respond_to_prompt(
            &prompt_id,
            AgentDecision {
                option_id,
                custom_text,
            },
        )
        .await?;
    let _ = app.emit("naphisle:agents", &updated);
    Ok(())
}

#[tauri::command]
async fn focus_agent_window(state: State<'_, AppState>, session_id: String) -> AppResult<()> {
    let provider = state
        .agents
        .provider_for_session(&session_id)
        .await
        .unwrap_or_default();
    let hint = match provider.as_str() {
        "cursor" => "Cursor",
        "windsurf" => "Windsurf",
        "antigravity" => "Antigravity",
        "copilot" => "Code",
        _ => "WindowsTerminal",
    };
    if !window_mgr::focus_window_by_process_hint(hint) {
        let _ = window_mgr::focus_window_by_process_hint("Code");
    }
    Ok(())
}

// ── Privacy Dots ───────────────────────────────────────────────────────────
#[tauri::command]
async fn get_privacy_dots(state: State<'_, AppState>) -> Result<PrivacyDotsState, NaphIsleError> {
    let ignored = state.read_settings().ignored_privacy_apps;
    Ok(
        tokio::task::spawn_blocking(move || privacy_dots::poll_privacy_dots(&ignored))
            .await
            .unwrap_or_default(),
    )
}

// ── Quick Controls, Keep-Awake, Brightness, Radios, Eyedropper ─────────────
fn build_quick_controls_snapshot(state: &AppState) -> QuickControlsState {
    let ka = state.keep_awake.snapshot();
    let brightness = controls::read_display_brightness();
    let radios = controls::read_radio_snapshot();
    let audio_state = audio::read_wasapi_audio_state();
    let prev = state
        .controls_cache
        .read()
        .map(|g| g.clone())
        .unwrap_or_default();

    let next = QuickControlsState {
        keep_awake_active: ka.active,
        keep_awake_until_ms: ka.until_ms,
        keep_awake_duration_min: ka.duration_min,
        brightness_supported: brightness.is_some(),
        brightness: brightness.unwrap_or(prev.brightness),
        wifi_supported: radios.wifi_supported,
        wifi_enabled: radios.wifi_enabled,
        bluetooth_supported: radios.bluetooth_supported,
        bluetooth_enabled: radios.bluetooth_enabled,
        mic_muted: audio_state.input_muted,
        eyedropper_active: prev.eyedropper_active,
        eyedropper_hex: prev.eyedropper_hex,
        last_picked_hex: prev.last_picked_hex,
    };
    if let Ok(mut guard) = state.controls_cache.write() {
        *guard = next.clone();
    }
    next
}

#[tauri::command]
async fn get_quick_controls_state(app: AppHandle) -> QuickControlsState {
    let app_clone = app.clone();
    tokio::task::spawn_blocking(move || {
        let state = app_clone.state::<AppState>();
        build_quick_controls_snapshot(&state)
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
fn set_keep_awake(
    app: AppHandle,
    state: State<'_, AppState>,
    active: bool,
    duration_minutes: Option<u32>,
) -> QuickControlsState {
    let ka = state.keep_awake.set(active, duration_minutes, now_millis());
    let next = if let Ok(mut guard) = state.controls_cache.write() {
        guard.keep_awake_active = ka.active;
        guard.keep_awake_until_ms = ka.until_ms;
        guard.keep_awake_duration_min = ka.duration_min;
        guard.clone()
    } else {
        QuickControlsState::default()
    };
    state.sync_tray_menu();
    let _ = app.emit("naphisle:quick-controls", &next);
    next
}

#[tauri::command]
async fn set_brightness(app: AppHandle, level: u8) -> AppResult<QuickControlsState> {
    let app_clone = app.clone();
    let res = tokio::task::spawn_blocking(move || {
        let state = app_clone.state::<AppState>();
        let applied = controls::set_display_brightness(level);
        if let Some(val) = applied {
            if let Ok(mut tracker) = state.live_hud_tracker.lock() {
                tracker.record_brightness(val);
            }
            let next = if let Ok(mut guard) = state.controls_cache.write() {
                guard.brightness_supported = true;
                guard.brightness = val;
                guard.clone()
            } else {
                QuickControlsState::default()
            };
            let _ = app_clone.emit("naphisle:quick-controls", &next);
            if state.read_settings().live_huds.brightness {
                let _ = app_clone.emit(
                    "naphisle:live-hud",
                    LiveHudEvent::Brightness {
                        level: val,
                        timestamp: now_millis(),
                    },
                );
            }
            Ok(next)
        } else {
            let next = if let Ok(mut guard) = state.controls_cache.write() {
                guard.brightness_supported = false;
                guard.clone()
            } else {
                QuickControlsState::default()
            };
            let _ = app_clone.emit("naphisle:quick-controls", &next);
            Ok(next)
        }
    })
    .await
    .map_err(|e| NaphIsleError::Platform(e.to_string()))?;
    res
}

#[tauri::command]
async fn set_radio_enabled(
    app: AppHandle,
    kind: String,
    enabled: bool,
) -> AppResult<QuickControlsState> {
    let app_clone = app.clone();
    tokio::task::spawn_blocking(move || {
        controls::set_radio_enabled(&kind, enabled)?;
        let state = app_clone.state::<AppState>();
        let next = build_quick_controls_snapshot(&state);
        let _ = app_clone.emit("naphisle:quick-controls", &next);
        Ok(next)
    })
    .await
    .map_err(|e| NaphIsleError::Platform(e.to_string()))?
}

#[tauri::command]
async fn run_system_action(action: String) -> AppResult<()> {
    tokio::task::spawn_blocking(move || controls::run_system_action(&action))
        .await
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?
}

#[tauri::command]
async fn start_color_eyedropper(app: AppHandle) -> AppResult<()> {
    let state = app.state::<AppState>();
    let already_active = state
        .controls_cache
        .read()
        .map(|g| g.eyedropper_active)
        .unwrap_or(false);
    if already_active {
        return Ok(());
    }

    state.eyedropper_cancel.store(false, Ordering::Relaxed);
    let cancel = Arc::clone(&state.eyedropper_cancel);
    if let Ok(mut guard) = state.controls_cache.write() {
        guard.eyedropper_active = true;
        guard.eyedropper_hex = None;
        let _ = app.emit("naphisle:quick-controls", &*guard);
    }

    let app_clone = app.clone();
    std::thread::spawn(move || {
        // Brief pause so the island finishes collapsing before virtual-screen snapshot
        std::thread::sleep(Duration::from_millis(180));
        let hover_app = app_clone.clone();
        let picked = controls::run_color_eyedropper(cancel, move |hex| {
            let st = hover_app.state::<AppState>();
            if let Ok(mut guard) = st.controls_cache.write() {
                guard.eyedropper_active = true;
                guard.eyedropper_hex = Some(hex.to_string());
                let _ = hover_app.emit("naphisle:quick-controls", &*guard);
            };
        });

        let st = app_clone.state::<AppState>();
        if let Some((hex, rgb)) = picked {
            let _ = write_text_to_windows_clipboard(&hex);
            let _ = st
                .store
                .record_clipboard_item("text", &hex, None, None, None, None);
            emit_clipboard(&app_clone, &st);

            if let Ok(mut guard) = st.controls_cache.write() {
                guard.eyedropper_active = false;
                guard.eyedropper_hex = None;
                guard.last_picked_hex = Some(hex.clone());
                let _ = app_clone.emit("naphisle:quick-controls", &*guard);
            }
            let _ = app_clone.emit(
                "naphisle:live-hud",
                LiveHudEvent::ColorPicked {
                    hex,
                    rgb,
                    timestamp: now_millis(),
                },
            );
        } else if let Ok(mut guard) = st.controls_cache.write() {
            guard.eyedropper_active = false;
            guard.eyedropper_hex = None;
            let _ = app_clone.emit("naphisle:quick-controls", &*guard);
        }
    });

    Ok(())
}

#[tauri::command]
fn cancel_color_eyedropper(app: AppHandle, state: State<'_, AppState>) {
    state.eyedropper_cancel.store(true, Ordering::Relaxed);
    if let Ok(mut guard) = state.controls_cache.write() {
        guard.eyedropper_active = false;
        guard.eyedropper_hex = None;
        let _ = app.emit("naphisle:quick-controls", &*guard);
    }
}

// ── Weather (Keyless Open-Meteo + SQLite 15-min Cache) ─────────────────────
fn resolve_weather_blocking(state: &AppState, force_refresh: bool) -> WeatherState {
    let settings = state.read_settings();
    let w = &settings.weather;
    let (Some(lat), Some(lon)) = (w.latitude, w.longitude) else {
        let unconf = WeatherState::unconfigured();
        if let Ok(mut guard) = state.weather_cache.write() {
            *guard = unconf.clone();
        }
        return unconf;
    };

    let now = now_millis();
    let cache_key = weather::location_cache_key(lat, lon);
    if !force_refresh {
        if let Some(cached) =
            state
                .store
                .get_cached_weather(&cache_key, weather::WEATHER_CACHE_TTL_MS, now)
        {
            if let Ok(mut guard) = state.weather_cache.write() {
                *guard = cached.clone();
            }
            return cached;
        }
    }

    let region = [w.admin1.as_str(), w.country.as_str()]
        .into_iter()
        .filter(|s| !s.trim().is_empty())
        .collect::<Vec<_>>()
        .join(", ");

    let next = match weather::fetch_forecast_for_coords(&w.city, &region, lat, lon, now) {
        Ok(fresh) => {
            let _ = state.store.save_cached_weather(&cache_key, &fresh, now);
            fresh
        }
        Err(err) => {
            // Fall back to stale cache if offline rather than showing empty screen
            if let Some(stale) = state.store.get_cached_weather(&cache_key, i64::MAX, now) {
                stale
            } else {
                WeatherState {
                    status: "error".into(),
                    city: w.city.clone(),
                    region,
                    error_message: Some(err),
                    ..WeatherState::unconfigured()
                }
            }
        }
    };

    if let Ok(mut guard) = state.weather_cache.write() {
        *guard = next.clone();
    }
    next
}

#[tauri::command]
async fn get_weather_state(app: AppHandle, force_refresh: Option<bool>) -> WeatherState {
    let force = force_refresh.unwrap_or(false);
    let app_clone = app.clone();
    tokio::task::spawn_blocking(move || {
        let state = app_clone.state::<AppState>();
        let next = resolve_weather_blocking(&state, force);
        let _ = app_clone.emit("naphisle:weather", &next);
        next
    })
    .await
    .unwrap_or_else(|_| WeatherState::unconfigured())
}

#[tauri::command]
async fn search_weather_cities(query: String) -> Vec<WeatherCityResult> {
    tokio::task::spawn_blocking(move || weather::search_cities(&query))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn detect_weather_city() -> Option<WeatherCityResult> {
    tokio::task::spawn_blocking(weather::detect_city_by_ip)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn set_weather_location(
    app: AppHandle,
    city: WeatherCityResult,
) -> AppResult<WeatherState> {
    let app_clone = app.clone();
    tokio::task::spawn_blocking(move || {
        let state = app_clone.state::<AppState>();
        let mut settings = state.read_settings();
        settings.weather.city = city.name;
        settings.weather.admin1 = city.admin1;
        settings.weather.country = city.country;
        settings.weather.latitude = Some(city.latitude);
        settings.weather.longitude = Some(city.longitude);
        state.store.save_settings(&settings)?;
        if let Ok(mut guard) = state.settings.write() {
            *guard = settings.clone();
        }
        let _ = app_clone.emit("naphisle:settings", &settings);
        let next = resolve_weather_blocking(&state, true);
        let _ = app_clone.emit("naphisle:weather", &next);
        Ok(next)
    })
    .await
    .map_err(|e| NaphIsleError::Platform(e.to_string()))?
}

// ── System Vitals (On-demand 2s polling, safe 2-step End Task) ─────────────
#[tauri::command]
async fn get_system_vitals(app: AppHandle) -> SystemVitalsState {
    let app_clone = app.clone();
    tokio::task::spawn_blocking(move || {
        let state = app_clone.state::<AppState>();
        let mut sampler = match state.vitals_sampler.lock() {
            Ok(g) => g,
            Err(_) => return SystemVitalsState::default(),
        };
        sampler.sample()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
fn set_vitals_polling(state: State<'_, AppState>, active: bool) {
    state.vitals_polling.store(active, Ordering::Relaxed);
}

#[tauri::command]
async fn terminate_process(app: AppHandle, pid: u32) -> AppResult<()> {
    let app_clone = app.clone();
    tokio::task::spawn_blocking(move || {
        vitals::terminate_process_safe(pid)?;
        let state = app_clone.state::<AppState>();
        if let Ok(mut sampler) = state.vitals_sampler.lock() {
            let next = sampler.sample();
            let _ = app_clone.emit("naphisle:vitals", &next);
        }
        Ok(())
    })
    .await
    .map_err(|e| NaphIsleError::Platform(e.to_string()))?
}

fn spawn_background_services(app: AppHandle) {
    // 1. Local loopback HTTP bridge (Coding agent hooks + /notify local inbox delivery)
    {
        let app_clone = app.clone();
        tauri::async_runtime::spawn(async move {
            let state = app_clone.state::<AppState>();
            let mgr = Arc::clone(&state.agents);
            let data_dir = state.store.data_dir().to_path_buf();
            let emitter_agents = app_clone.clone();
            let emitter_notify = app_clone.clone();
            let _ = start_hook_bridge(
                mgr,
                data_dir,
                move |snapshot| {
                    let _ = emitter_agents.emit("naphisle:agents", &snapshot);
                },
                move |notif| {
                    let st = emitter_notify.state::<AppState>();
                    let app_name = notif.app_name.unwrap_or_else(|| "System".into());
                    if let Ok(item) = notifications::record_incoming_notification(
                        &st.store,
                        &app_name,
                        &notif.title,
                        &notif.body,
                    ) {
                        if let Ok(all) = st.store.list_notifications() {
                            let _ = emitter_notify.emit("naphisle:notifications", &all);
                        }
                        if !notifications::is_focus_assist_quiet() {
                            let _ = emitter_notify.emit("naphisle:notification-banner", &item);
                        }
                    }
                },
            )
            .await;
        });
    }

    // 2. Precision 30ms Win32 Cursor Hit-Test & Click-Through + Floating/Notch Edge-Dwell Loop
    {
        let app_clone = app.clone();
        tauri::async_runtime::spawn(async move {
            let mut last_ignore: Option<bool> = None;
            let mut edge_dwell_start: Option<Instant> = None;
            let mut edge_leave_start: Option<Instant> = None;
            let mut drag_wake_tracker = window_mgr::DragWakeTracker::default();
            let mut ticker = tokio::time::interval(Duration::from_millis(30));

            loop {
                ticker.tick().await;
                let Some(win) = app_clone.get_webview_window("island") else {
                    continue;
                };
                let state = app_clone.state::<AppState>();
                let settings = state.read_settings();
                let bounds = state.read_bounds();

                // While right-click context menu is open, keep window clickable!
                if state.context_menu_open.load(Ordering::Relaxed) {
                    if last_ignore != Some(false) {
                        last_ignore = Some(false);
                        let _ = win.set_ignore_cursor_events(false);
                    }
                    continue;
                }

                let hide_mode = state.read_hide_mode();
                let is_fullscreen =
                    hide_mode == AutoHideMode::Fullscreen && settings.hide_on_fullscreen;
                let is_auto_hidden = match hide_mode {
                    AutoHideMode::Visible => false,
                    AutoHideMode::Maximized => settings.hide_on_maximized,
                    AutoHideMode::Fullscreen => settings.hide_on_fullscreen,
                };
                let is_event_peeking = state.event_peek_active.load(Ordering::Relaxed);
                let is_native_drag_out = state.native_drag_out_active.load(Ordering::Relaxed);
                let left_down = window_mgr::is_left_mouse_button_down();
                let mut is_os_drag_over = state.os_file_drag_over.load(Ordering::Relaxed);

                // Safety reset if Windows skipped a DragLeave after mouse release
                if is_os_drag_over && !left_down {
                    is_os_drag_over = false;
                    state.os_file_drag_over.store(false, Ordering::Relaxed);
                    let _ = app_clone.emit(
                        "naphisle:file-drag",
                        FileDragOverlayEvent {
                            active: false,
                            count: 0,
                        },
                    );
                }

                let Some(mon) = state
                    .read_cached_monitor()
                    .or_else(|| {
                        let resolved = window_mgr::resolve_target_monitor(&settings);
                        state.set_cached_monitor(resolved);
                        resolved
                    })
                else {
                    continue;
                };
                let Some(cursor) = window_mgr::get_cursor_physical_pos() else {
                    continue;
                };

                let in_edge_band =
                    window_mgr::is_cursor_in_docked_edge_band(cursor, mon, &settings.edge);
                let in_wake_zone =
                    window_mgr::is_cursor_in_drag_wake_zone(cursor, mon, &settings.edge);
                let drag_wake = drag_wake_tracker.update(
                    left_down,
                    in_edge_band,
                    in_wake_zone,
                    !is_fullscreen && !is_native_drag_out,
                );

                let was_revealed = state.edge_revealed.load(Ordering::Relaxed);
                let (l, t, r, b) = window_mgr::compute_active_pill_physical_rect(
                    mon,
                    &settings,
                    bounds,
                    was_revealed || is_event_peeking || is_os_drag_over,
                );
                let inside_pill = cursor.0 >= l && cursor.0 <= r && cursor.1 >= t && cursor.1 <= b;

                let should_ignore = if is_os_drag_over || drag_wake {
                    edge_dwell_start = None;
                    edge_leave_start = None;
                    false
                } else if is_auto_hidden && !bounds.expanded && !is_event_peeking {
                    if was_revealed {
                        if inside_pill {
                            edge_leave_start = None;
                            false
                        } else {
                            let delay_ms = settings.auto_hide_delay_ms.clamp(150, 5000);
                            let left_at = edge_leave_start.get_or_insert_with(Instant::now);
                            if left_at.elapsed() >= Duration::from_millis(delay_ms) {
                                edge_leave_start = None;
                                state.edge_revealed.store(false, Ordering::Relaxed);
                                let _ = app_clone.emit("naphisle:edge-revealed", false);
                            }
                            true
                        }
                    } else if settings.hover_to_reveal
                        && window_mgr::is_cursor_in_edge_reveal_strip(cursor, mon, &settings.edge)
                    {
                        edge_leave_start = None;
                        let started = edge_dwell_start.get_or_insert_with(Instant::now);
                        if started.elapsed() >= Duration::from_millis(180) {
                            state.edge_revealed.store(true, Ordering::Relaxed);
                            let _ = app_clone.emit("naphisle:edge-revealed", true);
                            false
                        } else {
                            true
                        }
                    } else {
                        edge_dwell_start = None;
                        edge_leave_start = None;
                        true
                    }
                } else {
                    edge_dwell_start = None;
                    edge_leave_start = None;
                    !inside_pill
                };

                if last_ignore != Some(should_ignore) {
                    last_ignore = Some(should_ignore);
                    let _ = win.set_ignore_cursor_events(should_ignore);
                }
            }
        });
    }

    // 3. Win32 Clipboard sequence watcher (all SQLite writes run via spawn_blocking!)
    {
        let app_clone = app.clone();
        tauri::async_runtime::spawn(async move {
            let mut last_seq = current_clipboard_sequence();
            let mut ticker = tokio::time::interval(Duration::from_millis(500));
            loop {
                ticker.tick().await;
                let state = app_clone.state::<AppState>();
                if state.clipboard_paused.load(Ordering::Relaxed) {
                    continue;
                }
                let seq = current_clipboard_sequence();
                if seq != last_seq {
                    last_seq = seq;
                    if was_self_written_sequence(seq) {
                        continue;
                    }
                    let store = Arc::clone(&state.store);
                    let images_dir = store.clipboard_images_dir();
                    let recorded = tokio::task::spawn_blocking(move || {
                        let captured = read_windows_clipboard(&images_dir);
                        let mut any = false;
                        for item in captured {
                            let res = match item {
                                CapturedClipboard::Link(url) => {
                                    store.record_clipboard_item("link", &url, None, None, None, None)
                                }
                                CapturedClipboard::Text(txt) => {
                                    store.record_clipboard_item("text", &txt, None, None, None, None)
                                }
                                CapturedClipboard::Image {
                                    preview_url,
                                    image_path,
                                    label,
                                    content_hash,
                                } => store.record_clipboard_item(
                                    "image",
                                    &label,
                                    Some(&preview_url),
                                    Some(&image_path),
                                    Some(&label),
                                    Some(&content_hash),
                                ),
                                CapturedClipboard::File { path, file_name } => store
                                    .record_clipboard_item(
                                        "file",
                                        &path,
                                        None,
                                        None,
                                        Some(&file_name),
                                        None,
                                    ),
                            };
                            if res.is_ok() {
                                any = true;
                            }
                        }
                        any
                    })
                    .await
                    .unwrap_or(false);

                    if recorded {
                        emit_clipboard(&app_clone, &state);
                    }
                }
            }
        });
    }

    // 4. Diff-gated SMTC Media + WASAPI Audio + Live Coding Agents + Privacy Dots + Fullscreen
    {
        let app_clone = app.clone();
        tauri::async_runtime::spawn(async move {
            #[derive(PartialEq, Eq)]
            struct MediaSig {
                has_session: bool,
                title: String,
                artist: String,
                source_key: String,
                active_session_id: String,
                sessions_sig: Vec<(String, String, bool)>,
                is_playing: bool,
                is_live: bool,
                pos_sec: u64,
                dur_sec: u64,
                shuffle: bool,
                repeat: String,
                can_shuffle: bool,
                can_repeat: bool,
                can_next: bool,
                can_prev: bool,
                can_seek: bool,
                app_volume: u8,
                app_muted: bool,
                has_art: bool,
                lyrics_len: usize,
                lyrics_synced: bool,
                lyrics_status: String,
                lyrics_offset_ms: i64,
            }

            let mut last_vol: Option<(u8, bool)> = None;
            let mut last_audio: Option<AudioState> = None;
            let mut last_privacy: Option<PrivacyDotsState> = None;
            let mut last_media_sig: Option<MediaSig> = None;
            let mut last_hide_state: Option<AutoHideState> = None;
            let mut last_mon_sig: Option<window_mgr::MonitorGeometrySig> = None;
            let mut last_idle_battery: Option<(bool, u8, bool)> = None;
            let mut seen_winrt_notifs: HashSet<u32> = HashSet::new();
            let mut tick_count: u64 = 0;

            let mut ticker = tokio::time::interval(Duration::from_millis(500));
            loop {
                ticker.tick().await;
                tick_count = tick_count.wrapping_add(1);
                let state = app_clone.state::<AppState>();
                let settings = state.read_settings();

                // Monitor-scoped Fullscreen / Maximized + Focus Assist + live DPI/Resolution check (every 500ms)
                let own_hwnd = window_mgr::get_island_hwnd(&app_clone);
                if let Some(target_mon) = window_mgr::resolve_target_monitor(&settings) {
                    state.set_cached_monitor(Some(target_mon));
                    let mon_sig = target_mon.geometry_sig();
                    if let Some(prev_sig) = last_mon_sig {
                        if prev_sig != mon_sig {
                            last_mon_sig = Some(mon_sig);
                            if let Some(win) = app_clone.get_webview_window("island") {
                                window_mgr::configure_island_native_window(&win);
                                window_mgr::anchor_island_canvas(&win, &settings);
                            }
                        }
                    } else {
                        last_mon_sig = Some(mon_sig);
                    }

                    let edge = settings.edge.clone();
                    let hide_fs = settings.hide_on_fullscreen;
                    let hide_max = settings.hide_on_maximized;
                    if let Ok(next_hide) = tokio::task::spawn_blocking(move || {
                        let mode = window_mgr::detect_auto_hide_mode(
                            own_hwnd, target_mon, &edge, hide_fs, hide_max,
                        );
                        let focus_assist_quiet = notifications::is_focus_assist_quiet();
                        AutoHideState {
                            mode,
                            focus_assist_quiet,
                        }
                    })
                    .await
                    {
                        if last_hide_state != Some(next_hide) {
                            last_hide_state = Some(next_hide);
                            state.set_hide_mode(next_hide.mode);
                            if next_hide.mode == AutoHideMode::Visible {
                                state.edge_revealed.store(false, Ordering::Relaxed);
                            }
                            let _ = app_clone.emit("naphisle:hide-state", &next_hide);
                            let _ = app_clone.emit(
                                "naphisle:fullscreen-hidden",
                                next_hide.mode != AutoHideMode::Visible,
                            );
                        }
                    }
                }

                // SMTC Media + Lyrics (every 1000ms)
                if tick_count.is_multiple_of(2) {
                    if let Ok(mut m) =
                        tokio::task::spawn_blocking(media::read_smtc_media_state).await
                    {
                        ensure_lyrics_fetch_spawned(&app_clone, &state, &m);
                        attach_cached_lyrics(&state, &mut m);

                        let sig = MediaSig {
                            has_session: m.has_session,
                            title: m.title.clone(),
                            artist: m.artist.clone(),
                            source_key: m.source_key.clone(),
                            active_session_id: m.active_session_id.clone(),
                            sessions_sig: m
                                .sessions
                                .iter()
                                .map(|s| (s.id.clone(), s.title.clone(), s.is_playing))
                                .collect(),
                            is_playing: m.is_playing,
                            is_live: m.is_live,
                            pos_sec: m.position_sec.floor() as u64,
                            dur_sec: m.duration_sec.floor() as u64,
                            shuffle: m.shuffle,
                            repeat: m.repeat.clone(),
                            can_shuffle: m.can_shuffle,
                            can_repeat: m.can_repeat,
                            can_next: m.can_next,
                            can_prev: m.can_prev,
                            can_seek: m.can_seek,
                            app_volume: m.app_volume,
                            app_muted: m.app_muted,
                            has_art: m.artwork_url.is_some(),
                            lyrics_len: m.lyrics.len(),
                            lyrics_synced: m.lyrics_synced,
                            lyrics_status: m.lyrics_status.clone(),
                            lyrics_offset_ms: m.lyrics_offset_ms,
                        };
                        if last_media_sig.as_ref() != Some(&sig) {
                            last_media_sig = Some(sig);
                            let _ = app_clone.emit("naphisle:media", &m);
                        }
                    }
                }

                // WASAPI Audio + Volume HUD (every 1500ms, meaningful diff excluding peak)
                if tick_count.is_multiple_of(3) {
                    if let Ok(a) =
                        tokio::task::spawn_blocking(audio::read_wasapi_audio_state).await
                    {
                        let cur = (a.master_volume, a.master_muted);
                        if let Some(prev) = last_vol {
                            if prev != cur {
                                let _ = app_clone.emit(
                                    "naphisle:volume-hud",
                                    VolumeHudEvent {
                                        volume: a.master_volume,
                                        muted: a.master_muted,
                                        timestamp: now_millis(),
                                    },
                                );
                            }
                        }
                        last_vol = Some(cur);
                        let changed = match &last_audio {
                            Some(prev) => audio::audio_state_changed(prev, &a),
                            None => true,
                        };
                        if changed {
                            last_audio = Some(a.clone());
                            let _ = app_clone.emit("naphisle:audio", &a);
                        }
                    }
                }

                // Privacy dots + optional WinRT Action Center toasts (every 2000ms)
                if tick_count.is_multiple_of(4) {
                    if settings.show_privacy_dots {
                        let ignored = settings.ignored_privacy_apps.clone();
                        if let Ok(dots) = tokio::task::spawn_blocking(move || {
                            privacy_dots::poll_privacy_dots(&ignored)
                        })
                        .await
                        {
                            if last_privacy.as_ref() != Some(&dots) {
                                last_privacy = Some(dots.clone());
                                let _ = app_clone.emit("naphisle:privacy", &dots);
                            }
                        }
                    }

                    // Poll WinRT UserNotificationListener (auto-disables on first call if unpackaged)
                    let mut seen_snapshot = seen_winrt_notifs.clone();
                    if let Ok((fresh, updated_seen)) = tokio::task::spawn_blocking(move || {
                        let items = notifications::poll_windows_action_center(&mut seen_snapshot);
                        (items, seen_snapshot)
                    })
                    .await
                    {
                        seen_winrt_notifs = updated_seen;
                        if !fresh.is_empty() {
                            let store = Arc::clone(&state.store);
                            let quiet = notifications::is_focus_assist_quiet();
                            let recorded = tokio::task::spawn_blocking(move || {
                                let mut added = Vec::new();
                                for toast in fresh {
                                    if let Ok(item) = notifications::record_incoming_notification(
                                        &store,
                                        &toast.app_name,
                                        &toast.title,
                                        &toast.body,
                                    ) {
                                        added.push(item);
                                    }
                                }
                                let all = store.list_notifications().ok();
                                (added, all)
                            })
                            .await;
                            if let Ok((added, all)) = recorded {
                                if let Some(list) = all {
                                    let _ = app_clone.emit("naphisle:notifications", &list);
                                }
                                if !quiet {
                                    if let Some(latest) = added.last() {
                                        let _ = app_clone.emit("naphisle:notification-banner", latest);
                                    }
                                }
                            }
                        }
                    }
                }

                // Live running coding agent process scan (every 3000ms)
                if tick_count.is_multiple_of(6) {
                    if let Ok(running) =
                        tokio::task::spawn_blocking(scan_running_coding_agents).await
                    {
                        if let Some(updated) = state.agents.refresh_live_processes(running).await {
                            let _ = app_clone.emit("naphisle:agents", &updated);
                        }
                    }
                }

                // Keep-Awake timed expiry check (every 1000ms)
                if tick_count.is_multiple_of(2) {
                    if let Some(expired) = state.keep_awake.check_expired(now_millis()) {
                        if let Ok(mut guard) = state.controls_cache.write() {
                            guard.keep_awake_active = expired.active;
                            guard.keep_awake_until_ms = expired.until_ms;
                            guard.keep_awake_duration_min = expired.duration_min;
                            let _ = app_clone.emit("naphisle:quick-controls", &*guard);
                        }
                        state.sync_tray_menu();
                    }
                }

                // Windows Live HUDs: Lock Keys (every 500ms) + Power & Brightness (every 2000ms) + Bluetooth (every 4000ms)
                {
                    let hud_cfg = settings.live_huds.clone();
                    let locks = live_huds::read_lock_keys_snapshot();
                    if let Ok(mut tracker) = state.live_hud_tracker.lock() {
                        for evt in tracker.diff_lock_keys(locks, &hud_cfg, now_millis()) {
                            let _ = app_clone.emit("naphisle:live-hud", &evt);
                        }
                    }

                    if tick_count.is_multiple_of(4) {
                        let tracker = Arc::clone(&state.live_hud_tracker);
                        let hud_cfg_p = hud_cfg.clone();
                        let app_p = app_clone.clone();
                        let want_idle_battery = settings.idle_pill.enabled
                            && !state.vitals_polling.load(Ordering::Relaxed)
                            && (settings.idle_pill.left_slot == "battery"
                                || settings.idle_pill.right_slot == "battery");
                        if let Ok(power_sig) = tokio::task::spawn_blocking(move || {
                            let power = live_huds::read_power_snapshot();
                            let br = if hud_cfg_p.brightness {
                                controls::read_display_brightness()
                            } else {
                                None
                            };
                            let now = now_millis();
                            if let Ok(mut t) = tracker.lock() {
                                if let Some(evt) = t.diff_power(power, &hud_cfg_p, now) {
                                    let _ = app_p.emit("naphisle:live-hud", &evt);
                                }
                                if let Some(evt) = t.diff_brightness(br, &hud_cfg_p, now) {
                                    let _ = app_p.emit("naphisle:live-hud", &evt);
                                }
                            }
                            (power.has_battery, power.percent, power.charging)
                        })
                        .await
                        {
                            if want_idle_battery && last_idle_battery != Some(power_sig) {
                                last_idle_battery = Some(power_sig);
                                let snap = SystemVitalsState {
                                    battery_present: power_sig.0,
                                    battery_percent: if power_sig.0 {
                                        Some(power_sig.1)
                                    } else {
                                        None
                                    },
                                    battery_charging: power_sig.2,
                                    timestamp: now_millis(),
                                    ..SystemVitalsState::default()
                                };
                                let _ = app_clone.emit("naphisle:vitals", &snap);
                            } else if !want_idle_battery {
                                last_idle_battery = None;
                            }
                        }
                    }

                    if tick_count.is_multiple_of(8) && hud_cfg.bluetooth {
                        let tracker = Arc::clone(&state.live_hud_tracker);
                        let hud_cfg_bt = hud_cfg.clone();
                        let app_bt = app_clone.clone();
                        let _ = tokio::task::spawn_blocking(move || {
                            let bt_devs = live_huds::read_connected_bluetooth_devices();
                            let now = now_millis();
                            if let Ok(mut t) = tracker.lock() {
                                for evt in t.diff_bluetooth(bt_devs, &hud_cfg_bt, now) {
                                    let _ = app_bt.emit("naphisle:live-hud", &evt);
                                }
                            }
                        })
                        .await;
                    }
                }

                // On-demand System Vitals sampler (2s full poll while Vitals widget is open;
                // 2.5s lightweight CPU/RAM-only poll ONLY when user selects CPU/RAM as an idle slot)
                let want_idle_vitals = settings.idle_pill.enabled
                    && (settings.idle_pill.left_slot == "vitals"
                        || settings.idle_pill.right_slot == "vitals");
                if tick_count.is_multiple_of(4) && state.vitals_polling.load(Ordering::Relaxed) {
                    let sampler = Arc::clone(&state.vitals_sampler);
                    let app_v = app_clone.clone();
                    let _ = tokio::task::spawn_blocking(move || {
                        if let Ok(mut s) = sampler.lock() {
                            let snap = s.sample();
                            let _ = app_v.emit("naphisle:vitals", &snap);
                        }
                    })
                    .await;
                } else if tick_count.is_multiple_of(5)
                    && want_idle_vitals
                    && !state.vitals_polling.load(Ordering::Relaxed)
                {
                    let sampler = Arc::clone(&state.vitals_sampler);
                    let app_v = app_clone.clone();
                    let _ = tokio::task::spawn_blocking(move || {
                        if let Ok(mut s) = sampler.lock() {
                            let snap = s.sample_compact();
                            let _ = app_v.emit("naphisle:vitals", &snap);
                        }
                    })
                    .await;
                }

                // Weather auto-refresh every 15 minutes (1800 ticks * 500ms) when configured
                if (tick_count == 4 || tick_count.is_multiple_of(1800))
                    && settings.weather.latitude.is_some()
                    && settings.weather.longitude.is_some()
                {
                    let app_w = app_clone.clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = tokio::task::spawn_blocking(move || {
                            let st = app_w.state::<AppState>();
                            let next = resolve_weather_blocking(&st, false);
                            let _ = app_w.emit("naphisle:weather", &next);
                        })
                        .await;
                    });
                }
            }
        });
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _ = tracing_subscriber::fmt::try_init();

    let Some(_instance_guard) =
        single_instance::InstanceGuard::try_acquire(single_instance::APP_INSTANCE_LOCK_NAME)
    else {
        return;
    };

    let store = match LocalStore::open(default_data_dir()) {
        Ok(s) => Arc::new(s),
        Err(_) => match LocalStore::open_in_memory() {
            Ok(s) => Arc::new(s),
            Err(_) => return,
        },
    };
    let initial_settings = store.load_settings().unwrap_or_default();
    autostart::sync_autostart_on_boot(initial_settings.start_with_windows);
    let initial_monitor = window_mgr::resolve_target_monitor(&initial_settings);
    let app_state = AppState {
        store,
        settings: RwLock::new(initial_settings.clone()),
        clipboard_paused: AtomicBool::new(false),
        agents: AgentsManager::new(),
        active_bounds: RwLock::new(ActiveIslandBounds::default()),
        cached_monitor: RwLock::new(initial_monitor),
        context_menu_open: AtomicBool::new(false),
        hide_mode: AtomicU8::new(AutoHideMode::Visible.as_u8()),
        edge_revealed: AtomicBool::new(false),
        event_peek_active: AtomicBool::new(false),
        os_file_drag_over: AtomicBool::new(false),
        native_drag_out_active: AtomicBool::new(false),
        lyrics_cache: Arc::new(LyricsCache::new()),
        lyrics_inflight: RwLock::new(HashSet::new()),
        zen_state: RwLock::new(ZenOverlayState::default()),
        preview_request: RwLock::new(None),
        keep_awake: Arc::new(KeepAwakeManager::new()),
        live_hud_tracker: Arc::new(Mutex::new(LiveHudTracker::new())),
        controls_cache: RwLock::new(QuickControlsState::default()),
        eyedropper_cancel: Arc::new(AtomicBool::new(false)),
        weather_cache: RwLock::new(WeatherState::unconfigured()),
        vitals_sampler: Arc::new(Mutex::new(VitalsSampler::new())),
        vitals_polling: AtomicBool::new(false),
        hotkey_manager: RwLock::new(None),
        tray_handles: RwLock::new(None),
    };

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(app_state)
        .setup(move |app| {
            if let Some(win) = app.get_webview_window("island") {
                window_mgr::configure_island_native_window(&win);
                window_mgr::anchor_island_canvas(&win, &initial_settings);
                let _ = win.set_ignore_cursor_events(true);

                let drag_app = app.handle().clone();
                win.on_window_event(move |event| match event {
                    tauri::WindowEvent::DragDrop(drop_evt) => {
                        let st = drag_app.state::<AppState>();
                        match drop_evt {
                            tauri::DragDropEvent::Enter { paths, .. } => {
                                if !st.native_drag_out_active.load(Ordering::Relaxed) {
                                    st.os_file_drag_over.store(true, Ordering::Relaxed);
                                    let _ = drag_app.emit(
                                        "naphisle:file-drag",
                                        FileDragOverlayEvent {
                                            active: true,
                                            count: paths.len(),
                                        },
                                    );
                                }
                            }
                            tauri::DragDropEvent::Over { .. } => {}
                            tauri::DragDropEvent::Leave | tauri::DragDropEvent::Drop { .. } => {
                                st.os_file_drag_over.store(false, Ordering::Relaxed);
                                let _ = drag_app.emit(
                                    "naphisle:file-drag",
                                    FileDragOverlayEvent {
                                        active: false,
                                        count: 0,
                                    },
                                );
                            }
                            _ => {}
                        }
                    }
                    tauri::WindowEvent::ScaleFactorChanged { .. } => {
                        let recal = drag_app.clone();
                        tauri::async_runtime::spawn(async move {
                            tokio::time::sleep(Duration::from_millis(60)).await;
                            if let Some(w) = recal.get_webview_window("island") {
                                let st = recal.state::<AppState>();
                                let s = st.read_settings();
                                st.set_cached_monitor(window_mgr::resolve_target_monitor(&s));
                                window_mgr::configure_island_native_window(&w);
                                window_mgr::anchor_island_canvas(&w, &s);
                            }
                        });
                    }
                    _ => {}
                });

                // Re-calibrate once after WebView2 controller finishes attaching so
                // Windows DWM/DPI cannot shift the client origin away from bezel pixel 0.
                let recal_handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(350)).await;
                    if let Some(w) = recal_handle.get_webview_window("island") {
                        let st = recal_handle.state::<AppState>();
                        let s = st.read_settings();
                        window_mgr::configure_island_native_window(&w);
                        window_mgr::anchor_island_canvas(&w, &s);
                    }
                });
            }

            let expand_item = MenuItem::with_id(
                app,
                "expand-toggle",
                "Expand / Collapse Island",
                true,
                None::<&str>,
            )?;
            let show_item =
                MenuItem::with_id(app, "toggle", "Show / Hide Island", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;

            let keep_awake_item =
                CheckMenuItem::with_id(app, "keep-awake", "Keep Awake", true, false, None::<&str>)?;
            let pause_clip_item = CheckMenuItem::with_id(
                app,
                "pause-clipboard",
                "Pause Clipboard History",
                true,
                false,
                None::<&str>,
            )?;
            let autostart_item = CheckMenuItem::with_id(
                app,
                "start-with-windows",
                "Start with Windows",
                true,
                initial_settings.start_with_windows,
                None::<&str>,
            )?;

            let shape_notch = CheckMenuItem::with_id(
                app,
                "shape-notch",
                "Notch",
                true,
                initial_settings.shape == "notch",
                None::<&str>,
            )?;
            let shape_floating = CheckMenuItem::with_id(
                app,
                "shape-floating",
                "Floating Pill",
                true,
                initial_settings.shape == "floating",
                None::<&str>,
            )?;
            let pos_sep = PredefinedMenuItem::separator(app)?;
            let edge_top = CheckMenuItem::with_id(
                app,
                "edge-top",
                "Top Edge",
                true,
                initial_settings.edge == "top",
                None::<&str>,
            )?;
            let edge_bottom = CheckMenuItem::with_id(
                app,
                "edge-bottom",
                "Bottom Edge",
                true,
                initial_settings.edge == "bottom",
                None::<&str>,
            )?;
            let edge_left = CheckMenuItem::with_id(
                app,
                "edge-left",
                "Left Edge",
                true,
                initial_settings.edge == "left",
                None::<&str>,
            )?;
            let edge_right = CheckMenuItem::with_id(
                app,
                "edge-right",
                "Right Edge",
                true,
                initial_settings.edge == "right",
                None::<&str>,
            )?;
            let position_submenu = Submenu::with_id_and_items(
                app,
                "position-shape",
                "Position & Shape",
                true,
                &[
                    &shape_notch,
                    &shape_floating,
                    &pos_sep,
                    &edge_top,
                    &edge_bottom,
                    &edge_left,
                    &edge_right,
                ],
            )?;

            let sep2 = PredefinedMenuItem::separator(app)?;
            let reanchor_item =
                MenuItem::with_id(app, "reanchor", "Re-anchor Island", true, None::<&str>)?;
            let data_dir_item =
                MenuItem::with_id(app, "data-dir", "Open Data Folder", true, None::<&str>)?;
            let update_item = MenuItem::with_id(
                app,
                "check-updates",
                "Check for Updates...",
                true,
                None::<&str>,
            )?;
            let settings_item =
                MenuItem::with_id(app, "settings", "Settings...", true, None::<&str>)?;
            let sep3 = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit NaphIsle", true, None::<&str>)?;

            if let Ok(mut guard) = app.state::<AppState>().tray_handles.write() {
                *guard = Some(TrayMenuHandles {
                    keep_awake: keep_awake_item.clone(),
                    pause_clipboard: pause_clip_item.clone(),
                    start_with_windows: autostart_item.clone(),
                    shape_notch: shape_notch.clone(),
                    shape_floating: shape_floating.clone(),
                    edge_top: edge_top.clone(),
                    edge_bottom: edge_bottom.clone(),
                    edge_left: edge_left.clone(),
                    edge_right: edge_right.clone(),
                });
            }

            let menu = Menu::with_items(
                app,
                &[
                    &expand_item,
                    &show_item,
                    &sep1,
                    &keep_awake_item,
                    &pause_clip_item,
                    &autostart_item,
                    &position_submenu,
                    &sep2,
                    &reanchor_item,
                    &data_dir_item,
                    &update_item,
                    &settings_item,
                    &sep3,
                    &quit_item,
                ],
            )?;

            if let Some(icon) = app.default_window_icon().cloned() {
                let _ = TrayIconBuilder::new()
                    .icon(icon)
                    .tooltip("NaphIsle — Liquid Island for Windows")
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            let app = tray.app_handle();
                            if let Some(win) = app.get_webview_window("island") {
                                if !win.is_visible().unwrap_or(true) {
                                    let _ = win.show();
                                }
                            }
                            let _ = app.emit("naphisle:toggle-expand-hotkey", ());
                        }
                    })
                    .on_menu_event(|app, event| {
                        let st = app.state::<AppState>();
                        let apply_quick_patch = |patch: serde_json::Value| {
                            let _ = update_settings(app.clone(), app.state::<AppState>(), patch);
                        };
                        match event.id.as_ref() {
                            "expand-toggle" => {
                                if let Some(win) = app.get_webview_window("island") {
                                    if !win.is_visible().unwrap_or(true) {
                                        let _ = win.show();
                                    }
                                }
                                let _ = app.emit("naphisle:toggle-expand-hotkey", ());
                            }
                            "toggle" => {
                                if let Some(win) = app.get_webview_window("island") {
                                    if win.is_visible().unwrap_or(true) {
                                        let _ = win.hide();
                                    } else {
                                        let _ = win.show();
                                        let s = st.read_settings();
                                        window_mgr::configure_island_native_window(&win);
                                        window_mgr::anchor_island_canvas(&win, &s);
                                    }
                                }
                            }
                            "keep-awake" => {
                                let next_active = !st.keep_awake.snapshot().active;
                                let ka = st.keep_awake.set(next_active, None, now_millis());
                                if let Ok(mut guard) = st.controls_cache.write() {
                                    guard.keep_awake_active = ka.active;
                                    guard.keep_awake_until_ms = ka.until_ms;
                                    guard.keep_awake_duration_min = ka.duration_min;
                                    let _ = app.emit("naphisle:quick-controls", &*guard);
                                }
                                st.sync_tray_menu();
                            }
                            "pause-clipboard" => {
                                let next_paused = !st.clipboard_paused.load(Ordering::Relaxed);
                                st.clipboard_paused.store(next_paused, Ordering::Relaxed);
                                st.sync_tray_menu();
                                emit_clipboard(app, &st);
                            }
                            "start-with-windows" => {
                                let next_val = !st.read_settings().start_with_windows;
                                apply_quick_patch(serde_json::json!({
                                    "startWithWindows": next_val
                                }));
                            }
                            "shape-notch" => {
                                apply_quick_patch(serde_json::json!({ "shape": "notch" }));
                            }
                            "shape-floating" => {
                                apply_quick_patch(serde_json::json!({ "shape": "floating" }));
                            }
                            "edge-top" => {
                                apply_quick_patch(serde_json::json!({ "edge": "top" }));
                            }
                            "edge-bottom" => {
                                apply_quick_patch(serde_json::json!({ "edge": "bottom" }));
                            }
                            "edge-left" => {
                                apply_quick_patch(serde_json::json!({ "edge": "left" }));
                            }
                            "edge-right" => {
                                apply_quick_patch(serde_json::json!({ "edge": "right" }));
                            }
                            "reanchor" => {
                                let s = st.read_settings();
                                st.set_cached_monitor(window_mgr::resolve_target_monitor(&s));
                                if let Some(win) = app.get_webview_window("island") {
                                    let _ = win.show();
                                    window_mgr::configure_island_native_window(&win);
                                    window_mgr::anchor_island_canvas(&win, &s);
                                }
                            }
                            "data-dir" => {
                                let _ = open_path_with_shell(&st.store.data_dir().to_string_lossy());
                            }
                            "check-updates" => {
                                let app_u = app.clone();
                                tauri::async_runtime::spawn(async move {
                                    let res = check_for_updates().await;
                                    let (title, body) = match res.status.as_str() {
                                        "update-available" => {
                                            let _ = open_settings_window_at_section(
                                                app_u.clone(),
                                                Some("privacy"),
                                            )
                                            .await;
                                            (
                                                "Update available".to_string(),
                                                format!(
                                                    "NaphIsle v{} is ready — confirm install in Settings.",
                                                    res.latest_version.as_deref().unwrap_or("latest")
                                                ),
                                            )
                                        }
                                        "up-to-date" => (
                                            "NaphIsle is up to date".to_string(),
                                            format!("You are running v{}.", res.current_version),
                                        ),
                                        _ => (
                                            "Update check unavailable".to_string(),
                                            res.error.unwrap_or_else(|| {
                                                "Could not reach GitHub Releases.".into()
                                            }),
                                        ),
                                    };
                                    let banner = InboxNotification {
                                        id: format!("update-check-{}", now_millis()),
                                        app_name: "NaphIsle".into(),
                                        app_key: "naphisle".into(),
                                        title,
                                        body,
                                        timestamp: now_millis(),
                                        read: true,
                                        icon_data_url: None,
                                    };
                                    let _ = app_u.emit("naphisle:notification-banner", &banner);
                                });
                            }
                            "settings" => {
                                let app_handle = app.clone();
                                tauri::async_runtime::spawn(async move {
                                    let _ = open_settings_window(app_handle).await;
                                });
                            }
                            "quit" => app.exit(0),
                            _ => {}
                        }
                    })
                    .build(app);
            }

            let hotkey_app = app.handle().clone();
            let hk_mgr = Arc::new(hotkey::HotkeyManager::start(
                initial_settings.global_hotkey.clone(),
                move || {
                    if let Some(win) = hotkey_app.get_webview_window("island") {
                        if !win.is_visible().unwrap_or(true) {
                            let _ = win.show();
                        }
                    }
                    let _ = hotkey_app.emit("naphisle:toggle-expand-hotkey", ());
                },
            ));
            let initial_hk_status = hk_mgr.status();
            if let Ok(mut guard) = app.state::<AppState>().hotkey_manager.write() {
                *guard = Some(hk_mgr);
            }
            let _ = app.emit("naphisle:hotkey-status", &initial_hk_status);

            spawn_background_services(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            update_settings,
            reset_settings,
            get_hotkey_status,
            get_app_version,
            check_for_updates,
            install_update,
            list_monitors,
            set_island_bounds,
            set_context_menu_open,
            set_event_peek_active,
            open_settings_window,
            get_preview_state,
            open_preview_window,
            close_preview_window,
            open_external_url,
            get_zen_overlay_state,
            set_zen_overlay,
            hide_island_temporarily,
            quit_app,
            open_data_dir,
            get_media_state,
            select_media_session,
            media_control,
            media_seek,
            set_media_app_volume,
            focus_media_app,
            set_lyrics_offset,
            retry_lyrics,
            get_audio_state,
            set_master_volume,
            set_input_volume,
            set_app_volume,
            set_output_device,
            list_notes,
            upsert_note,
            delete_note,
            list_notifications,
            dismiss_notification,
            clear_notifications,
            open_notification_app,
            trigger_test_notification,
            list_clipboard,
            copy_clipboard_item,
            update_clipboard_item,
            get_clipboard_full_image,
            save_clipboard_image_as,
            toggle_pin_clipboard,
            delete_clipboard_item,
            clear_clipboard,
            set_clipboard_paused,
            list_pinned_files,
            pick_files_dialog,
            add_pinned_files,
            remove_pinned_files,
            open_pinned_file,
            reveal_pinned_file,
            get_pinned_file_full_image,
            copy_pinned_files,
            clear_pinned_files,
            start_native_file_drag,
            get_coding_agents_state,
            respond_to_agent_prompt,
            focus_agent_window,
            get_privacy_dots,
            get_quick_controls_state,
            set_keep_awake,
            set_brightness,
            set_radio_enabled,
            run_system_action,
            start_color_eyedropper,
            cancel_color_eyedropper,
            get_weather_state,
            search_weather_cities,
            detect_weather_city,
            set_weather_location,
            get_system_vitals,
            set_vitals_polling,
            terminate_process,
        ]);

    let _ = builder.run(tauri::generate_context!());
}
