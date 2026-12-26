import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AgentPromptResponse,
  AudioState,
  AutoHideState,
  ClipboardItem,
  CodingAgentsState,
  FileDragOverlayEvent,
  HotkeyStatus,
  InboxNotification,
  IslandBackendAdapter,
  IslandEvent,
  LiveHudEvent,
  MediaState,
  MonitorInfo,
  NaphIsleSettings,
  NoteItem,
  NoteUpsert,
  PinnedFile,
  PreviewRequest,
  PrivacyDotsState,
  QuickControlsState,
  SystemVitalsState,
  UpdateCheckResult,
  UpdateInstallProgress,
  VolumeHudEvent,
  WeatherCityResult,
  WeatherState,
} from "@naphisle/island-core";

export class TauriIslandAdapter implements IslandBackendAdapter {
  readonly mode = "desktop" as const;

  getSettings(): Promise<NaphIsleSettings> {
    return invoke<NaphIsleSettings>("get_settings");
  }

  updateSettings(patch: Partial<NaphIsleSettings>): Promise<NaphIsleSettings> {
    return invoke<NaphIsleSettings>("update_settings", { patch });
  }

  resetSettings(): Promise<NaphIsleSettings> {
    return invoke<NaphIsleSettings>("reset_settings");
  }

  getHotkeyStatus(): Promise<HotkeyStatus> {
    return invoke<HotkeyStatus>("get_hotkey_status");
  }

  getAppVersion(): Promise<string> {
    return invoke<string>("get_app_version");
  }

  checkForUpdates(): Promise<UpdateCheckResult> {
    return invoke<UpdateCheckResult>("check_for_updates");
  }

  installUpdate(): Promise<void> {
    return invoke("install_update");
  }

  openExternalUrl(url: string): Promise<void> {
    return invoke("open_external_url", { url });
  }

  listMonitors(): Promise<MonitorInfo[]> {
    return invoke<MonitorInfo[]>("list_monitors");
  }

  setIslandExpanded(
    expanded: boolean,
    bounds?: { width: number; height: number }
  ): Promise<void> {
    return invoke("set_island_bounds", {
      expanded,
      width: bounds?.width ?? 220,
      height: bounds?.height ?? 36,
    });
  }

  setEventPeekActive(active: boolean): Promise<void> {
    return invoke("set_event_peek_active", { active });
  }

  openSettingsWindow(): Promise<void> {
    return invoke("open_settings_window");
  }

  setZenOverlay(
    active: boolean,
    opacity = 0.45,
    tintColor = "#090b10"
  ): Promise<void> {
    return invoke("set_zen_overlay", { active, opacity, tintColor });
  }

  getMediaState(): Promise<MediaState> {
    return invoke<MediaState>("get_media_state");
  }

  mediaControl(
    action: "play" | "pause" | "toggle" | "next" | "prev" | "shuffle" | "repeat"
  ): Promise<void> {
    return invoke("media_control", { action });
  }

  mediaSeek(positionSec: number): Promise<void> {
    return invoke("media_seek", { positionSec });
  }

  setMediaAppVolume(volume: number, muted?: boolean): Promise<void> {
    return invoke("set_media_app_volume", { volume, muted: muted ?? null });
  }

  focusMediaApp(): Promise<void> {
    return invoke("focus_media_app");
  }

  selectMediaSession(sessionId: string): Promise<void> {
    return invoke("select_media_session", { sessionId });
  }

  setLyricsOffset(offsetMs: number): Promise<void> {
    return invoke("set_lyrics_offset", { offsetMs });
  }

  retryLyrics(): Promise<void> {
    return invoke("retry_lyrics");
  }

  getAudioState(): Promise<AudioState> {
    return invoke<AudioState>("get_audio_state");
  }

  setMasterVolume(volume: number, muted?: boolean): Promise<void> {
    return invoke("set_master_volume", { volume, muted: muted ?? null });
  }

  setInputVolume(volume: number, muted?: boolean): Promise<void> {
    return invoke("set_input_volume", { volume, muted: muted ?? null });
  }

  setAppVolume(
    sessionId: string,
    volume: number,
    muted?: boolean
  ): Promise<void> {
    return invoke("set_app_volume", {
      sessionId,
      volume,
      muted: muted ?? null,
    });
  }

  setOutputDevice(deviceId: string): Promise<void> {
    return invoke("set_output_device", { deviceId });
  }

  listNotes(): Promise<NoteItem[]> {
    return invoke<NoteItem[]>("list_notes");
  }

  upsertNote(note: NoteUpsert): Promise<NoteItem> {
    return invoke<NoteItem>("upsert_note", { note });
  }

  deleteNote(id: string): Promise<void> {
    return invoke("delete_note", { id });
  }

  listNotifications(): Promise<InboxNotification[]> {
    return invoke<InboxNotification[]>("list_notifications");
  }

  dismissNotification(id: string): Promise<void> {
    return invoke("dismiss_notification", { id });
  }

  clearNotifications(): Promise<void> {
    return invoke("clear_notifications");
  }

  openNotificationApp(id: string): Promise<void> {
    return invoke("open_notification_app", { id });
  }

  triggerTestNotification(
    notification?: Partial<InboxNotification>
  ): Promise<void> {
    return invoke("trigger_test_notification", {
      title: notification?.title ?? "NaphIsle",
      body: notification?.body ?? "Live notification test from NaphIsle",
      appName: notification?.appName ?? "NaphIsle",
    });
  }

  listClipboard(): Promise<{ items: ClipboardItem[]; paused: boolean }> {
    return invoke<{ items: ClipboardItem[]; paused: boolean }>("list_clipboard");
  }

  copyClipboardItem(id: string): Promise<void> {
    return invoke("copy_clipboard_item", { id });
  }

  updateClipboardItem(id: string, text: string): Promise<ClipboardItem> {
    return invoke<ClipboardItem>("update_clipboard_item", { id, text });
  }

  getClipboardFullImage(id: string): Promise<string | null> {
    return invoke<string | null>("get_clipboard_full_image", { id });
  }

  saveClipboardImageAs(id: string): Promise<string | null> {
    return invoke<string | null>("save_clipboard_image_as", { id });
  }

  togglePinClipboard(id: string): Promise<void> {
    return invoke("toggle_pin_clipboard", { id });
  }

  deleteClipboardItem(id: string): Promise<void> {
    return invoke("delete_clipboard_item", { id });
  }

  clearClipboard(keepPinned: boolean): Promise<void> {
    return invoke("clear_clipboard", { keepPinned });
  }

  setClipboardPaused(paused: boolean): Promise<void> {
    return invoke("set_clipboard_paused", { paused });
  }

  listPinnedFiles(): Promise<PinnedFile[]> {
    return invoke<PinnedFile[]>("list_pinned_files");
  }

  pickFiles(): Promise<PinnedFile[]> {
    return invoke<PinnedFile[]>("pick_files_dialog");
  }

  addPinnedFiles(paths: string[]): Promise<PinnedFile[]> {
    return invoke<PinnedFile[]>("add_pinned_files", { paths });
  }

  removePinnedFiles(ids: string[]): Promise<void> {
    return invoke("remove_pinned_files", { ids });
  }

  openPinnedFile(id: string): Promise<void> {
    return invoke("open_pinned_file", { id });
  }

  revealPinnedFile(id: string): Promise<void> {
    return invoke("reveal_pinned_file", { id });
  }

  getPinnedFileFullImage(id: string): Promise<string | null> {
    return invoke<string | null>("get_pinned_file_full_image", { id });
  }

  copyPinnedFiles(ids: string[]): Promise<void> {
    return invoke("copy_pinned_files", { ids });
  }

  clearPinnedFiles(): Promise<void> {
    return invoke("clear_pinned_files");
  }

  startNativeFileDrag(ids: string[]): Promise<void> {
    return invoke("start_native_file_drag", { ids });
  }

  openPreviewWindow(request: PreviewRequest): Promise<void> {
    return invoke("open_preview_window", { request });
  }

  getCodingAgentsState(): Promise<CodingAgentsState> {
    return invoke<CodingAgentsState>("get_coding_agents_state");
  }

  respondToAgentPrompt(
    promptId: string,
    answer: AgentPromptResponse
  ): Promise<void> {
    return invoke("respond_to_agent_prompt", {
      promptId,
      optionId: answer.optionId,
      customText: answer.customText ?? null,
    });
  }

  focusAgentWindow(sessionId: string): Promise<void> {
    return invoke("focus_agent_window", { sessionId });
  }

  getPrivacyDots(): Promise<PrivacyDotsState> {
    return invoke<PrivacyDotsState>("get_privacy_dots");
  }

  getQuickControlsState(): Promise<QuickControlsState> {
    return invoke<QuickControlsState>("get_quick_controls_state");
  }

  setKeepAwake(
    active: boolean,
    durationMinutes?: number | null
  ): Promise<QuickControlsState> {
    return invoke<QuickControlsState>("set_keep_awake", {
      active,
      durationMinutes: durationMinutes ?? null,
    });
  }

  setBrightness(level: number): Promise<QuickControlsState> {
    return invoke<QuickControlsState>("set_brightness", { level });
  }

  setRadioEnabled(
    kind: "wifi" | "bluetooth",
    enabled: boolean
  ): Promise<QuickControlsState> {
    return invoke<QuickControlsState>("set_radio_enabled", { kind, enabled });
  }

  runSystemAction(action: "lock" | "sleep" | "snip"): Promise<void> {
    return invoke("run_system_action", { action });
  }

  startColorEyedropper(): Promise<void> {
    return invoke("start_color_eyedropper");
  }

  cancelColorEyedropper(): Promise<void> {
    return invoke("cancel_color_eyedropper");
  }

  getWeatherState(forceRefresh?: boolean): Promise<WeatherState> {
    return invoke<WeatherState>("get_weather_state", {
      forceRefresh: forceRefresh ?? false,
    });
  }

  searchWeatherCities(query: string): Promise<WeatherCityResult[]> {
    return invoke<WeatherCityResult[]>("search_weather_cities", { query });
  }

  detectWeatherCity(): Promise<WeatherCityResult | null> {
    return invoke<WeatherCityResult | null>("detect_weather_city");
  }

  setWeatherLocation(city: WeatherCityResult): Promise<WeatherState> {
    return invoke<WeatherState>("set_weather_location", { city });
  }

  getSystemVitals(): Promise<SystemVitalsState> {
    return invoke<SystemVitalsState>("get_system_vitals");
  }

  setVitalsPolling(active: boolean): Promise<void> {
    return invoke("set_vitals_polling", { active });
  }

  terminateProcess(pid: number): Promise<void> {
    return invoke("terminate_process", { pid });
  }

  subscribe(listener: (event: IslandEvent) => void): () => void {
    const unsubs: Promise<UnlistenFn>[] = [
      listen<NaphIsleSettings>("naphisle:settings", (e) =>
        listener({ type: "settings", payload: e.payload })
      ),
      listen<MediaState>("naphisle:media", (e) =>
        listener({ type: "media", payload: e.payload })
      ),
      listen<AudioState>("naphisle:audio", (e) =>
        listener({ type: "audio", payload: e.payload })
      ),
      listen<NoteItem[]>("naphisle:notes", (e) =>
        listener({ type: "notes", payload: e.payload })
      ),
      listen<InboxNotification[]>("naphisle:notifications", (e) =>
        listener({ type: "notifications", payload: e.payload })
      ),
      listen<InboxNotification>("naphisle:notification-banner", (e) =>
        listener({ type: "notification-banner", payload: e.payload })
      ),
      listen<{ items: ClipboardItem[]; paused: boolean }>(
        "naphisle:clipboard",
        (e) => listener({ type: "clipboard", payload: e.payload })
      ),
      listen<PinnedFile[]>("naphisle:files", (e) =>
        listener({ type: "files", payload: e.payload })
      ),
      listen<CodingAgentsState>("naphisle:agents", (e) =>
        listener({ type: "agents", payload: e.payload })
      ),
      listen<PrivacyDotsState>("naphisle:privacy", (e) =>
        listener({ type: "privacy", payload: e.payload })
      ),
      listen<VolumeHudEvent>("naphisle:volume-hud", (e) =>
        listener({ type: "volume-hud", payload: e.payload })
      ),
      listen<LiveHudEvent>("naphisle:live-hud", (e) =>
        listener({ type: "live-hud", payload: e.payload })
      ),
      listen<QuickControlsState>("naphisle:quick-controls", (e) =>
        listener({ type: "quick-controls", payload: e.payload })
      ),
      listen<WeatherState>("naphisle:weather", (e) =>
        listener({ type: "weather", payload: e.payload })
      ),
      listen<SystemVitalsState>("naphisle:vitals", (e) =>
        listener({ type: "vitals", payload: e.payload })
      ),
      listen<AutoHideState>("naphisle:hide-state", (e) =>
        listener({ type: "hide-state", payload: e.payload })
      ),
      listen<FileDragOverlayEvent>("naphisle:file-drag", (e) =>
        listener({ type: "file-drag", payload: e.payload })
      ),
      listen<boolean>("naphisle:fullscreen-hidden", (e) =>
        listener({ type: "fullscreen-hidden", payload: e.payload })
      ),
      listen<void>("naphisle:toggle-expand-hotkey", () =>
        listener({ type: "toggle-expand-hotkey" })
      ),
      listen<HotkeyStatus>("naphisle:hotkey-status", (e) =>
        listener({ type: "hotkey-status", payload: e.payload })
      ),
      listen<UpdateInstallProgress>("naphisle:update-progress", (e) =>
        listener({ type: "update-progress", payload: e.payload })
      ),
      listen<string>("naphisle:settings-section", (e) =>
        listener({ type: "settings-section", payload: e.payload })
      ),
    ];

    return () => {
      for (const p of unsubs) {
        p.then((fn) => fn()).catch(() => {});
      }
    };
  }
}
