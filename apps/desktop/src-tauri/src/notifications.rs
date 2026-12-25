use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};

use crate::error::AppResult;
use crate::icons::resolve_app_icon_data_url;
use crate::models::InboxNotification;
use crate::storage::LocalStore;

static WINRT_NOTIF_UNSUPPORTED: AtomicBool = AtomicBool::new(false);

#[cfg(windows)]
pub fn is_focus_assist_quiet() -> bool {
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_QUIET_TIME,
        QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    unsafe {
        match SHQueryUserNotificationState() {
            Ok(state) => matches!(
                state,
                QUNS_QUIET_TIME
                    | QUNS_PRESENTATION_MODE
                    | QUNS_BUSY
                    | QUNS_RUNNING_D3D_FULL_SCREEN
            ),
            Err(_) => false,
        }
    }
}

#[cfg(not(windows))]
pub fn is_focus_assist_quiet() -> bool {
    false
}

pub fn record_incoming_notification(
    store: &LocalStore,
    app_name: &str,
    title: &str,
    body: &str,
) -> AppResult<InboxNotification> {
    let icon_data_url = resolve_app_icon_data_url(app_name);
    store.record_notification(app_name, title, body, icon_data_url.as_deref())
}

#[derive(Debug, Clone)]
pub struct ExternalToast {
    pub app_name: String,
    pub title: String,
    pub body: String,
}

/// Poll Windows Action Center toasts via WinRT `UserNotificationListener`.
/// When running unpackaged (no MSIX/Sparse Package identity), Windows returns
/// `AccessStatus::Denied` or `APPMODEL_ERROR_NO_PACKAGE` — we detect that once
/// and short-circuit silently so unpackaged builds incur zero overhead.
#[cfg(windows)]
pub fn poll_windows_action_center(seen_ids: &mut HashSet<u32>) -> Vec<ExternalToast> {
    use windows::UI::Notifications::Management::{
        UserNotificationListener, UserNotificationListenerAccessStatus,
    };
    use windows::UI::Notifications::{KnownNotificationBindings, NotificationKinds};

    if WINRT_NOTIF_UNSUPPORTED.load(Ordering::Relaxed) {
        return Vec::new();
    }

    let Ok(listener) = UserNotificationListener::Current() else {
        WINRT_NOTIF_UNSUPPORTED.store(true, Ordering::Relaxed);
        return Vec::new();
    };

    let access = match listener.GetAccessStatus() {
        Ok(status) => status,
        Err(_) => {
            WINRT_NOTIF_UNSUPPORTED.store(true, Ordering::Relaxed);
            return Vec::new();
        }
    };

    if access != UserNotificationListenerAccessStatus::Allowed {
        // Attempt a single one-time request if Unspecified; otherwise disable polling
        if access == UserNotificationListenerAccessStatus::Unspecified {
            let requested = listener
                .RequestAccessAsync()
                .ok()
                .and_then(|op| op.get().ok());
            if requested != Some(UserNotificationListenerAccessStatus::Allowed) {
                WINRT_NOTIF_UNSUPPORTED.store(true, Ordering::Relaxed);
                return Vec::new();
            }
        } else {
            WINRT_NOTIF_UNSUPPORTED.store(true, Ordering::Relaxed);
            return Vec::new();
        }
    }

    let Ok(op) = listener.GetNotificationsAsync(NotificationKinds::Toast) else {
        return Vec::new();
    };
    let Ok(list) = op.get() else {
        return Vec::new();
    };

    let Ok(binding_name) = KnownNotificationBindings::ToastGeneric() else {
        return Vec::new();
    };

    let mut fresh = Vec::new();
    let count = list.Size().unwrap_or(0);
    for i in 0..count {
        let Ok(notif) = list.GetAt(i) else {
            continue;
        };
        let Ok(id) = notif.Id() else {
            continue;
        };
        if !seen_ids.insert(id) {
            continue;
        }

        let app_name = notif
            .AppInfo()
            .ok()
            .and_then(|info| info.DisplayInfo().ok())
            .and_then(|di| di.DisplayName().ok())
            .map(|h| h.to_string())
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "Windows".into());

        // Skip NaphIsle's own notifications
        if app_name.to_lowercase().contains("naphisle") {
            continue;
        }

        let texts: Vec<String> = notif
            .Notification()
            .ok()
            .and_then(|n| n.Visual().ok())
            .and_then(|v| v.GetBinding(&binding_name).ok())
            .and_then(|b| b.GetTextElements().ok())
            .map(|elems| {
                let mut out = Vec::new();
                let n = elems.Size().unwrap_or(0);
                for j in 0..n {
                    if let Ok(el) = elems.GetAt(j) {
                        if let Ok(t) = el.Text() {
                            let s = t.to_string().trim().to_string();
                            if !s.is_empty() {
                                out.push(s);
                            }
                        }
                    }
                }
                out
            })
            .unwrap_or_default();

        if texts.is_empty() {
            continue;
        }
        let title = texts[0].clone();
        let body = if texts.len() > 1 {
            texts[1..].join(" — ")
        } else {
            String::new()
        };

        fresh.push(ExternalToast {
            app_name,
            title,
            body,
        });
    }

    // Keep seen_ids bounded
    if seen_ids.len() > 2000 {
        seen_ids.clear();
    }

    fresh
}

#[cfg(not(windows))]
pub fn poll_windows_action_center(_seen_ids: &mut HashSet<u32>) -> Vec<ExternalToast> {
    Vec::new()
}
