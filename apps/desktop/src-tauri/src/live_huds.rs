use std::collections::HashMap;

use crate::models::{LiveHudEvent, LiveHudSettings};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PowerSnapshot {
    pub has_battery: bool,
    pub plugged_in: bool,
    pub charging: bool,
    pub percent: u8,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BluetoothDeviceSnapshot {
    pub id: String,
    pub name: String,
    pub battery_percent: Option<u8>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LockKeysSnapshot {
    pub caps_lock: bool,
    pub num_lock: bool,
}

#[derive(Debug, Default)]
pub struct LiveHudTracker {
    last_power: Option<PowerSnapshot>,
    low_battery_warned: bool,
    last_bt: Option<HashMap<String, BluetoothDeviceSnapshot>>,
    last_locks: Option<LockKeysSnapshot>,
    last_brightness: Option<u8>,
}

impl LiveHudTracker {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn diff_power(
        &mut self,
        snap: PowerSnapshot,
        settings: &LiveHudSettings,
        now_ms: i64,
    ) -> Option<LiveHudEvent> {
        let prev = self.last_power;
        self.last_power = Some(snap);
        if !snap.has_battery {
            self.low_battery_warned = false;
            return None;
        }

        if snap.plugged_in || snap.percent > 22 {
            self.low_battery_warned = false;
        }

        let prev = prev?;
        if !settings.power {
            return None;
        }

        if prev.plugged_in != snap.plugged_in {
            let label = if snap.plugged_in {
                if snap.percent >= 99 {
                    "Fully charged".into()
                } else {
                    "Charging".into()
                }
            } else {
                "On battery".into()
            };
            return Some(LiveHudEvent::Power {
                percent: snap.percent,
                charging: snap.charging,
                plugged_in: snap.plugged_in,
                low_battery: !snap.plugged_in && snap.percent <= 20,
                label,
                timestamp: now_ms,
            });
        }

        if !snap.plugged_in && snap.percent <= 20 && !self.low_battery_warned {
            self.low_battery_warned = true;
            return Some(LiveHudEvent::Power {
                percent: snap.percent,
                charging: false,
                plugged_in: false,
                low_battery: true,
                label: "Low battery".into(),
                timestamp: now_ms,
            });
        }

        None
    }

    pub fn diff_bluetooth(
        &mut self,
        devices: Vec<BluetoothDeviceSnapshot>,
        settings: &LiveHudSettings,
        now_ms: i64,
    ) -> Vec<LiveHudEvent> {
        let next_map: HashMap<String, BluetoothDeviceSnapshot> = devices
            .into_iter()
            .map(|d| (d.id.clone(), d))
            .collect();

        let Some(prev_map) = self.last_bt.replace(next_map.clone()) else {
            return Vec::new();
        };
        if !settings.bluetooth {
            return Vec::new();
        }

        let mut events = Vec::new();
        for (id, dev) in &next_map {
            if !prev_map.contains_key(id) {
                events.push(LiveHudEvent::Bluetooth {
                    device_name: dev.name.clone(),
                    connected: true,
                    battery_percent: dev.battery_percent,
                    timestamp: now_ms,
                });
            }
        }
        for (id, dev) in &prev_map {
            if !next_map.contains_key(id) {
                events.push(LiveHudEvent::Bluetooth {
                    device_name: dev.name.clone(),
                    connected: false,
                    battery_percent: None,
                    timestamp: now_ms,
                });
            }
        }
        events
    }

    pub fn diff_lock_keys(
        &mut self,
        snap: LockKeysSnapshot,
        settings: &LiveHudSettings,
        now_ms: i64,
    ) -> Vec<LiveHudEvent> {
        let prev = self.last_locks;
        self.last_locks = Some(snap);
        let Some(prev) = prev else {
            return Vec::new();
        };
        if !settings.lock_keys {
            return Vec::new();
        }
        let mut events = Vec::new();
        if prev.caps_lock != snap.caps_lock {
            events.push(LiveHudEvent::LockKey {
                key: "caps".into(),
                enabled: snap.caps_lock,
                timestamp: now_ms,
            });
        }
        if prev.num_lock != snap.num_lock {
            events.push(LiveHudEvent::LockKey {
                key: "num".into(),
                enabled: snap.num_lock,
                timestamp: now_ms,
            });
        }
        events
    }

    pub fn diff_brightness(
        &mut self,
        level: Option<u8>,
        settings: &LiveHudSettings,
        now_ms: i64,
    ) -> Option<LiveHudEvent> {
        let level = level?;
        let prev = self.last_brightness;
        self.last_brightness = Some(level);
        let prev = prev?;
        if !settings.brightness || prev == level {
            return None;
        }
        Some(LiveHudEvent::Brightness {
            level,
            timestamp: now_ms,
        })
    }

    /// Record a brightness value set by Quick Controls so the external poller does not double-fire.
    pub fn record_brightness(&mut self, level: u8) {
        self.last_brightness = Some(level);
    }
}

#[cfg(windows)]
pub fn read_power_snapshot() -> PowerSnapshot {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

    unsafe {
        let mut status = SYSTEM_POWER_STATUS::default();
        if GetSystemPowerStatus(&mut status).is_err() {
            return PowerSnapshot {
                has_battery: false,
                plugged_in: true,
                charging: false,
                percent: 100,
            };
        }
        let has_battery = status.BatteryFlag != 128 && status.BatteryFlag != 255;
        let plugged_in = status.ACLineStatus == 1;
        let charging = (status.BatteryFlag & 8) != 0 || (plugged_in && status.BatteryLifePercent < 100);
        let percent = if status.BatteryLifePercent <= 100 {
            status.BatteryLifePercent
        } else {
            100
        };
        PowerSnapshot {
            has_battery,
            plugged_in,
            charging,
            percent,
        }
    }
}

#[cfg(not(windows))]
pub fn read_power_snapshot() -> PowerSnapshot {
    PowerSnapshot {
        has_battery: false,
        plugged_in: true,
        charging: false,
        percent: 100,
    }
}

#[cfg(windows)]
pub fn read_lock_keys_snapshot() -> LockKeysSnapshot {
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_CAPITAL, VK_NUMLOCK};

    unsafe {
        let caps = (GetKeyState(i32::from(VK_CAPITAL.0)) & 1) != 0;
        let num = (GetKeyState(i32::from(VK_NUMLOCK.0)) & 1) != 0;
        LockKeysSnapshot {
            caps_lock: caps,
            num_lock: num,
        }
    }
}

#[cfg(not(windows))]
pub fn read_lock_keys_snapshot() -> LockKeysSnapshot {
    LockKeysSnapshot {
        caps_lock: false,
        num_lock: false,
    }
}

#[cfg(windows)]
pub fn read_connected_bluetooth_devices() -> Vec<BluetoothDeviceSnapshot> {
    use windows::core::{HSTRING, Interface};
    use windows::Devices::Bluetooth::{BluetoothConnectionStatus, BluetoothDevice};
    use windows::Devices::Enumeration::DeviceInformation;
    use windows::Foundation::IReference;

    let Ok(selector) =
        BluetoothDevice::GetDeviceSelectorFromConnectionStatus(BluetoothConnectionStatus::Connected)
    else {
        return Vec::new();
    };

    // Query connected Bluetooth devices directly
    let battery_prop = HSTRING::from("{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2");
    let Ok(op) = DeviceInformation::FindAllAsyncAqsFilter(&selector) else {
        return Vec::new();
    };
    let Ok(collection) = op.get() else {
        return Vec::new();
    };
    let count = collection.Size().unwrap_or(0);
    let mut out = Vec::new();
    for i in 0..count {
        let Ok(info) = collection.GetAt(i) else {
            continue;
        };
        let id = info.Id().map(|s| s.to_string()).unwrap_or_default();
        let name = info.Name().map(|s| s.to_string()).unwrap_or_default();
        if id.is_empty() || name.trim().is_empty() {
            continue;
        }
        let battery_percent = info.Properties().ok().and_then(|props| {
            let val = props.Lookup(&battery_prop).ok()?;
            if let Ok(r) = val.cast::<IReference<u8>>() {
                let pct = r.Value().ok()?;
                return if pct <= 100 { Some(pct) } else { None };
            }
            if let Ok(r) = val.cast::<IReference<i32>>() {
                let pct = r.Value().ok()?;
                return if (0..=100).contains(&pct) {
                    Some(pct as u8)
                } else {
                    None
                };
            }
            None
        });
        out.push(BluetoothDeviceSnapshot {
            id,
            name,
            battery_percent,
        });
    }
    out
}

#[cfg(not(windows))]
pub fn read_connected_bluetooth_devices() -> Vec<BluetoothDeviceSnapshot> {
    Vec::new()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn power_hud_emits_on_plug_unplug_and_single_low_battery_alert() {
        let mut tracker = LiveHudTracker::new();
        let settings = LiveHudSettings::default();

        // First poll seeds baseline (no spurious HUD on startup)
        assert!(tracker
            .diff_power(
                PowerSnapshot {
                    has_battery: true,
                    plugged_in: true,
                    charging: true,
                    percent: 82,
                },
                &settings,
                1000
            )
            .is_none());

        // Unplug emits On battery
        let evt = tracker
            .diff_power(
                PowerSnapshot {
                    has_battery: true,
                    plugged_in: false,
                    charging: false,
                    percent: 82,
                },
                &settings,
                2000,
            )
            .expect("unplug event");
        assert!(matches!(
            evt,
            LiveHudEvent::Power {
                plugged_in: false,
                low_battery: false,
                ..
            }
        ));

        // Low battery fires once
        let low = tracker
            .diff_power(
                PowerSnapshot {
                    has_battery: true,
                    plugged_in: false,
                    charging: false,
                    percent: 19,
                },
                &settings,
                3000,
            )
            .expect("low battery");
        assert!(matches!(
            low,
            LiveHudEvent::Power {
                low_battery: true,
                percent: 19,
                ..
            }
        ));

        // Second poll still at 18% must NOT spam
        assert!(tracker
            .diff_power(
                PowerSnapshot {
                    has_battery: true,
                    plugged_in: false,
                    charging: false,
                    percent: 18,
                },
                &settings,
                4000
            )
            .is_none());
    }

    #[test]
    fn bluetooth_lock_keys_and_brightness_respect_settings_and_diff_cleanly() {
        let mut tracker = LiveHudTracker::new();
        let settings = LiveHudSettings::default();

        // Seed
        assert!(tracker.diff_bluetooth(Vec::new(), &settings, 100).is_empty());
        assert!(tracker
            .diff_lock_keys(
                LockKeysSnapshot {
                    caps_lock: false,
                    num_lock: true,
                },
                &settings,
                100
            )
            .is_empty());
        assert!(tracker.diff_brightness(Some(70), &settings, 100).is_none());

        // BT connect
        let bt = tracker.diff_bluetooth(
            vec![BluetoothDeviceSnapshot {
                id: "bt-1".into(),
                name: "WH-1000XM5".into(),
                battery_percent: Some(85),
            }],
            &settings,
            200,
        );
        assert_eq!(bt.len(), 1);
        assert!(matches!(
            &bt[0],
            LiveHudEvent::Bluetooth {
                connected: true,
                battery_percent: Some(85),
                ..
            }
        ));

        // Caps lock toggle
        let locks = tracker.diff_lock_keys(
            LockKeysSnapshot {
                caps_lock: true,
                num_lock: true,
            },
            &settings,
            300,
        );
        assert_eq!(locks.len(), 1);
        assert!(matches!(
            &locks[0],
            LiveHudEvent::LockKey {
                key,
                enabled: true,
                ..
            } if key == "caps"
        ));

        // Brightness change
        let br = tracker
            .diff_brightness(Some(85), &settings, 400)
            .expect("brightness hud");
        assert!(matches!(br, LiveHudEvent::Brightness { level: 85, .. }));

        // Disabled settings suppress HUDs
        let off = LiveHudSettings {
            power: false,
            bluetooth: false,
            lock_keys: false,
            brightness: false,
        };
        assert!(tracker.diff_brightness(Some(40), &off, 500).is_none());
    }
}
