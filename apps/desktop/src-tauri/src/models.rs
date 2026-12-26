use serde::{Deserialize, Serialize};

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorldClockCity {
    pub id: String,
    pub label: String,
    pub time_zone: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct FocusSettings {
    pub work_minutes: u32,
    pub short_break_minutes: u32,
    pub long_break_minutes: u32,
    pub work_sessions: u32,
    pub zen_minutes: u32,
    pub zen_noise: String,
    pub zen_dim_screen: bool,
    pub zen_dim_opacity: f64,
    pub zen_tint_color: String,
    pub timer_minutes: u32,
    pub chime_enabled: bool,
}

impl Default for FocusSettings {
    fn default() -> Self {
        Self {
            work_minutes: 25,
            short_break_minutes: 5,
            long_break_minutes: 15,
            work_sessions: 4,
            zen_minutes: 25,
            zen_noise: "off".to_string(),
            zen_dim_screen: true,
            zen_dim_opacity: 0.45,
            zen_tint_color: "#090b10".to_string(),
            timer_minutes: 5,
            chime_enabled: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct LiveHudSettings {
    pub power: bool,
    pub bluetooth: bool,
    pub lock_keys: bool,
    pub brightness: bool,
}

impl Default for LiveHudSettings {
    fn default() -> Self {
        Self {
            power: true,
            bluetooth: true,
            lock_keys: true,
            brightness: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct WeatherSettings {
    pub city: String,
    pub admin1: String,
    pub country: String,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub unit: String,
    pub show_in_closed_pill: bool,
}

impl Default for WeatherSettings {
    fn default() -> Self {
        Self {
            city: String::new(),
            admin1: String::new(),
            country: String::new(),
            latitude: None,
            longitude: None,
            unit: "c".to_string(),
            show_in_closed_pill: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct IdlePillSettings {
    pub enabled: bool,
    pub left_slot: String,
    pub right_slot: String,
    pub time_format: String,
}

impl Default for IdlePillSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            left_slot: "clock".to_string(),
            right_slot: "weather".to_string(),
            time_format: "auto".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct GlobalHotkeySettings {
    pub enabled: bool,
    pub shortcut: String,
}

impl Default for GlobalHotkeySettings {
    fn default() -> Self {
        Self {
            enabled: true,
            shortcut: "Alt+Shift+N".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyStatus {
    pub enabled: bool,
    pub shortcut: String,
    pub registered: bool,
    pub error: Option<String>,
}

pub const DEFAULT_WIDGET_IDS: &[&str] = &[
    "clock",
    "now-playing",
    "focus-timer",
    "notes",
    "inbox",
    "clipboard",
    "volume-mixer",
    "controls",
    "weather",
    "vitals",
    "coding-agents",
    "files",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct NaphIsleSettings {
    pub shape: String,
    pub edge: String,
    pub size: String,
    pub monitor_id: Option<String>,
    pub background_color: String,
    pub foreground_color: String,
    pub recent_colors: Vec<String>,
    pub enabled_widgets: Vec<String>,
    pub widget_order: Vec<String>,
    pub show_clock_when_closed: bool,
    pub hide_on_fullscreen: bool,
    pub hide_on_maximized: bool,
    pub hover_to_reveal: bool,
    pub peek_on_events_while_hidden: bool,
    pub auto_hide_delay_ms: u64,
    pub start_with_windows: bool,
    pub show_privacy_dots: bool,
    pub ignored_privacy_apps: Vec<String>,
    pub world_cities: Vec<WorldClockCity>,
    pub focus: FocusSettings,
    pub enable_claude_usage_check: bool,
    pub live_huds: LiveHudSettings,
    pub weather: WeatherSettings,
    pub idle_pill: IdlePillSettings,
    pub global_hotkey: GlobalHotkeySettings,
    #[serde(default = "default_true")]
    pub has_completed_first_launch: bool,
}

impl NaphIsleSettings {
    /// Ensures newly introduced widgets are discovered by existing settings files
    /// without re-enabling widgets the user already explicitly disabled.
    pub fn normalize_widget_lists(&mut self) {
        let mut newly_added = Vec::new();
        for &wid in DEFAULT_WIDGET_IDS {
            if !self.widget_order.iter().any(|existing| existing == wid) {
                self.widget_order.push(wid.to_string());
                newly_added.push(wid.to_string());
            }
        }
        for wid in newly_added {
            if !self.enabled_widgets.iter().any(|existing| existing == &wid) {
                self.enabled_widgets.push(wid);
            }
        }
    }

    /// Clamps numeric bounds and enforces valid enums so corrupted files or
    /// malformed patches can never leave the island invisible or widget-less.
    pub fn sanitize(&mut self) {
        if !matches!(self.shape.as_str(), "notch" | "floating") {
            self.shape = "notch".to_string();
        }
        if !matches!(self.edge.as_str(), "top" | "bottom" | "left" | "right") {
            self.edge = "top".to_string();
        }
        if !matches!(self.size.as_str(), "standard" | "wide" | "tall") {
            self.size = "standard".to_string();
        }
        self.auto_hide_delay_ms = self.auto_hide_delay_ms.clamp(300, 10_000);
        self.focus.zen_dim_opacity = self.focus.zen_dim_opacity.clamp(0.1, 0.9);
        if !matches!(self.weather.unit.as_str(), "c" | "f") {
            self.weather.unit = "c".to_string();
        }
        self.enabled_widgets
            .retain(|w| DEFAULT_WIDGET_IDS.contains(&w.as_str()));
        if self.enabled_widgets.is_empty() {
            self.enabled_widgets.push("clock".to_string());
        }
    }

    /// Deep-merges a partial JSON settings patch while preserving nested sibling
    /// keys and enforcing all public safety bounds.
    pub fn apply_patch(&self, patch: &serde_json::Value) -> Result<Self, serde_json::Error> {
        let mut current = serde_json::to_value(self)?;
        if let (Some(base), Some(updates)) = (current.as_object_mut(), patch.as_object()) {
            for (k, v) in updates {
                if matches!(
                    k.as_str(),
                    "focus" | "liveHuds" | "weather" | "idlePill" | "globalHotkey"
                ) {
                    if let (Some(fb), Some(fu)) = (
                        base.get_mut(k).and_then(|x| x.as_object_mut()),
                        v.as_object(),
                    ) {
                        for (fk, fv) in fu {
                            fb.insert(fk.clone(), fv.clone());
                        }
                        continue;
                    }
                }
                base.insert(k.clone(), v.clone());
            }
        }
        let mut next: Self = serde_json::from_value(current)?;
        next.normalize_widget_lists();
        next.sanitize();
        Ok(next)
    }

    /// Returns default settings for an explicit user reset, preserving first-launch completion
    /// so resetting preferences never re-triggers first-install onboarding.
    pub fn for_reset() -> Self {
        Self {
            has_completed_first_launch: true,
            ..Self::default()
        }
    }
}

impl Default for NaphIsleSettings {
    fn default() -> Self {
        let widgets = DEFAULT_WIDGET_IDS
            .iter()
            .map(|&s| String::from(s))
            .collect::<Vec<_>>();

        Self {
            shape: "notch".to_string(),
            edge: "top".to_string(),
            size: "standard".to_string(),
            monitor_id: None,
            background_color: "#0a0a0a".to_string(),
            foreground_color: "#f5f5f5".to_string(),
            recent_colors: vec![
                "#0a0a0a", "#121318", "#141923", "#18121e", "#111c17", "#1f1612", "#1c1c1e",
                "#050505",
            ]
            .into_iter()
            .map(String::from)
            .collect(),
            enabled_widgets: widgets.clone(),
            widget_order: widgets,
            show_clock_when_closed: false,
            hide_on_fullscreen: true,
            hide_on_maximized: true,
            hover_to_reveal: true,
            peek_on_events_while_hidden: true,
            auto_hide_delay_ms: 1400,
            start_with_windows: false,
            show_privacy_dots: true,
            ignored_privacy_apps: Vec::new(),
            world_cities: vec![
                WorldClockCity {
                    id: "local".into(),
                    label: "Local".into(),
                    time_zone: String::new(),
                },
                WorldClockCity {
                    id: "london".into(),
                    label: "London".into(),
                    time_zone: "Europe/London".into(),
                },
                WorldClockCity {
                    id: "new-york".into(),
                    label: "New York".into(),
                    time_zone: "America/New_York".into(),
                },
                WorldClockCity {
                    id: "tokyo".into(),
                    label: "Tokyo".into(),
                    time_zone: "Asia/Tokyo".into(),
                },
            ],
            focus: FocusSettings::default(),
            enable_claude_usage_check: false,
            live_huds: LiveHudSettings::default(),
            weather: WeatherSettings::default(),
            idle_pill: IdlePillSettings::default(),
            global_hotkey: GlobalHotkeySettings::default(),
            has_completed_first_launch: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LyricLine {
    pub time_ms: u64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MediaSessionSummary {
    pub id: String,
    pub source_key: String,
    pub source_label: String,
    pub source_icon_url: Option<String>,
    pub title: String,
    pub artist: String,
    pub is_playing: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    pub has_session: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub source_app: String,
    #[serde(default)]
    pub source_key: String,
    #[serde(default)]
    pub source_label: String,
    #[serde(default)]
    pub source_icon_url: Option<String>,
    #[serde(default)]
    pub active_session_id: String,
    #[serde(default)]
    pub sessions: Vec<MediaSessionSummary>,
    pub artwork_url: Option<String>,
    pub is_playing: bool,
    pub is_live: bool,
    pub position_sec: f64,
    pub duration_sec: f64,
    pub shuffle: bool,
    pub repeat: String,
    #[serde(default)]
    pub can_shuffle: bool,
    #[serde(default)]
    pub can_repeat: bool,
    #[serde(default = "default_true")]
    pub can_next: bool,
    #[serde(default = "default_true")]
    pub can_prev: bool,
    #[serde(default = "default_true")]
    pub can_seek: bool,
    pub app_volume: u8,
    pub app_muted: bool,
    pub lyrics: Vec<LyricLine>,
    pub lyrics_synced: bool,
    #[serde(default)]
    pub lyrics_offset_ms: i64,
    #[serde(default)]
    pub lyrics_status: String,
    #[serde(default)]
    pub lyrics_source: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AudioDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AudioAppSession {
    pub id: String,
    pub name: String,
    pub process_name: String,
    pub icon_key: String,
    pub icon_data_url: Option<String>,
    pub volume: u8,
    pub muted: bool,
    pub peak: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AudioState {
    pub master_volume: u8,
    pub master_muted: bool,
    pub input_volume: u8,
    pub input_muted: bool,
    pub active_device_id: String,
    pub devices: Vec<AudioDevice>,
    pub sessions: Vec<AudioAppSession>,
}

impl Default for AudioState {
    fn default() -> Self {
        Self {
            master_volume: 70,
            master_muted: false,
            input_volume: 85,
            input_muted: false,
            active_device_id: "default".into(),
            devices: vec![AudioDevice {
                id: "default".into(),
                name: "Speakers".into(),
                is_default: true,
                kind: "output".into(),
            }],
            sessions: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteItem {
    pub id: String,
    pub title: String,
    pub body: String,
    pub pinned: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteUpsert {
    pub id: Option<String>,
    pub title: String,
    pub body: String,
    pub pinned: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InboxNotification {
    pub id: String,
    pub app_name: String,
    pub app_key: String,
    pub title: String,
    pub body: String,
    pub timestamp: i64,
    pub read: bool,
    #[serde(default)]
    pub icon_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardItem {
    pub id: String,
    pub kind: String,
    pub text: String,
    pub preview_url: Option<String>,
    #[serde(default)]
    pub image_path: Option<String>,
    pub file_name: Option<String>,
    pub pinned: bool,
    pub timestamp: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum PreviewRequest {
    #[serde(rename_all = "camelCase")]
    ClipboardImage {
        item_id: String,
        title: String,
        #[serde(default)]
        image_url: Option<String>,
    },
    #[serde(rename_all = "camelCase")]
    ClipboardText {
        item_id: String,
        text: String,
    },
    #[serde(rename_all = "camelCase")]
    Note {
        note_id: String,
    },
    #[serde(rename_all = "camelCase")]
    FileImage {
        file_id: String,
        title: String,
        path: String,
        #[serde(default)]
        image_url: Option<String>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardListResponse {
    pub items: Vec<ClipboardItem>,
    pub paused: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PinnedFile {
    pub id: String,
    pub path: String,
    pub name: String,
    pub extension: String,
    pub size_bytes: u64,
    pub is_image: bool,
    pub thumbnail_url: Option<String>,
    pub added_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentPromptOption {
    pub id: String,
    pub label: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentPrompt {
    pub id: String,
    pub session_id: String,
    pub provider: String,
    pub provider_label: String,
    pub title: String,
    pub question: String,
    pub kind: String,
    pub options: Vec<AgentPromptOption>,
    pub allow_custom_answer: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentSession {
    pub id: String,
    pub provider: String,
    pub provider_label: String,
    pub workspace: String,
    pub branch: String,
    pub model: String,
    pub status: String,
    pub summary: String,
    pub started_at: i64,
    pub context_percent: u8,
    pub todos_done: u32,
    pub todos_total: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentUsageQuota {
    pub provider: String,
    pub label: String,
    pub used_percent: u8,
    pub reset_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CodingAgentsState {
    pub active_prompt: Option<AgentPrompt>,
    pub sessions: Vec<AgentSession>,
    pub usage: Vec<AgentUsageQuota>,
    pub bridge_port: Option<u16>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PrivacyDotsState {
    pub mic_active: bool,
    pub mic_apps: Vec<String>,
    pub cam_active: bool,
    pub cam_apps: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub id: String,
    pub name: String,
    pub width: i32,
    pub height: i32,
    pub is_primary: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VolumeHudEvent {
    pub volume: u8,
    pub muted: bool,
    pub timestamp: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum LiveHudEvent {
    #[serde(rename_all = "camelCase")]
    Volume {
        volume: u8,
        muted: bool,
        timestamp: i64,
    },
    #[serde(rename_all = "camelCase")]
    Brightness { level: u8, timestamp: i64 },
    #[serde(rename_all = "camelCase")]
    Power {
        percent: u8,
        charging: bool,
        plugged_in: bool,
        low_battery: bool,
        label: String,
        timestamp: i64,
    },
    #[serde(rename_all = "camelCase")]
    Bluetooth {
        device_name: String,
        connected: bool,
        battery_percent: Option<u8>,
        timestamp: i64,
    },
    #[serde(rename_all = "camelCase")]
    LockKey {
        key: String,
        enabled: bool,
        timestamp: i64,
    },
    #[serde(rename_all = "camelCase")]
    ColorPicked {
        hex: String,
        rgb: String,
        timestamp: i64,
    },
    #[serde(rename_all = "camelCase")]
    FocusComplete {
        label: String,
        detail: String,
        timestamp: i64,
    },
    #[serde(rename_all = "camelCase")]
    Privacy {
        device: String,
        app_name: String,
        timestamp: i64,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum AutoHideMode {
    #[default]
    Visible,
    Maximized,
    Fullscreen,
}

impl AutoHideMode {
    pub const fn as_u8(self) -> u8 {
        match self {
            Self::Visible => 0,
            Self::Maximized => 1,
            Self::Fullscreen => 2,
        }
    }

    pub const fn from_u8(value: u8) -> Self {
        match value {
            1 => Self::Maximized,
            2 => Self::Fullscreen,
            _ => Self::Visible,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AutoHideState {
    pub mode: AutoHideMode,
    pub focus_assist_quiet: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct QuickControlsState {
    pub keep_awake_active: bool,
    pub keep_awake_until_ms: Option<i64>,
    pub keep_awake_duration_min: Option<u32>,
    pub brightness_supported: bool,
    pub brightness: u8,
    pub wifi_supported: bool,
    pub wifi_enabled: bool,
    pub bluetooth_supported: bool,
    pub bluetooth_enabled: bool,
    pub mic_muted: bool,
    pub eyedropper_active: bool,
    pub eyedropper_hex: Option<String>,
    pub last_picked_hex: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WeatherHourPoint {
    pub time_label: String,
    pub temp_c: f64,
    pub weather_code: i32,
    pub is_day: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WeatherCityResult {
    pub name: String,
    pub admin1: String,
    pub country: String,
    pub latitude: f64,
    pub longitude: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WeatherState {
    pub status: String,
    pub city: String,
    pub region: String,
    pub temp_c: f64,
    pub feels_like_c: f64,
    pub high_c: f64,
    pub low_c: f64,
    pub humidity: u8,
    pub wind_kmh: f64,
    pub weather_code: i32,
    pub condition_label: String,
    pub is_day: bool,
    pub hourly: Vec<WeatherHourPoint>,
    pub updated_at: Option<i64>,
    pub error_message: Option<String>,
}

impl WeatherState {
    pub fn unconfigured() -> Self {
        Self {
            status: "unconfigured".into(),
            city: String::new(),
            region: String::new(),
            temp_c: 0.0,
            feels_like_c: 0.0,
            high_c: 0.0,
            low_c: 0.0,
            humidity: 0,
            wind_kmh: 0.0,
            weather_code: 0,
            condition_label: String::new(),
            is_day: true,
            hourly: Vec::new(),
            updated_at: None,
            error_message: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VitalsProcess {
    pub pid: u32,
    pub name: String,
    pub cpu_percent: f64,
    pub memory_mb: u64,
    pub icon_data_url: Option<String>,
    pub can_terminate: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SystemVitalsState {
    pub cpu_percent: u8,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub ram_percent: u8,
    pub net_down_kbps: f64,
    pub net_up_kbps: f64,
    pub battery_present: bool,
    pub battery_percent: Option<u8>,
    pub battery_charging: bool,
    pub cpu_history: Vec<u8>,
    pub ram_history: Vec<u8>,
    pub net_history: Vec<f64>,
    pub top_processes: Vec<VitalsProcess>,
    pub timestamp: i64,
}
