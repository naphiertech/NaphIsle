use std::collections::{HashMap, VecDeque};
use std::path::Path;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::{oneshot, Mutex};
use uuid::Uuid;

use crate::error::{AppResult, NaphIsleError};
use crate::models::{AgentPrompt, AgentPromptOption, AgentSession, CodingAgentsState};
use crate::storage::now_millis;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HookPromptPayload {
    pub provider: Option<String>,
    pub title: Option<String>,
    pub question: Option<String>,
    pub message: Option<String>,
    pub hook_event_name: Option<String>,
    pub tool_name: Option<String>,
    pub cwd: Option<String>,
    pub workspace: Option<String>,
    pub options: Option<Vec<AgentPromptOption>>,
    pub wait_for_response: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalNotifyPayload {
    pub app_name: Option<String>,
    pub title: String,
    pub body: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentDecision {
    pub option_id: String,
    pub custom_text: Option<String>,
}

pub struct AgentsManager {
    state: Mutex<CodingAgentsState>,
    prompt_queue: Mutex<VecDeque<AgentPrompt>>,
    pending: Mutex<HashMap<String, oneshot::Sender<AgentDecision>>>,
    process_first_seen: Mutex<HashMap<String, i64>>,
    hook_sessions: Mutex<Vec<AgentSession>>,
}

impl AgentsManager {
    pub fn new() -> Arc<Self> {
        let initial = CodingAgentsState {
            active_prompt: None,
            sessions: Vec::new(),
            usage: Vec::new(),
            bridge_port: None,
        };
        Arc::new(Self {
            state: Mutex::new(initial),
            prompt_queue: Mutex::new(VecDeque::new()),
            pending: Mutex::new(HashMap::new()),
            process_first_seen: Mutex::new(HashMap::new()),
            hook_sessions: Mutex::new(Vec::new()),
        })
    }

    pub async fn snapshot(&self) -> CodingAgentsState {
        self.state.lock().await.clone()
    }

    pub async fn set_bridge_port(&self, port: u16, data_dir: &Path) -> CodingAgentsState {
        let snap = {
            let mut guard = self.state.lock().await;
            guard.bridge_port = Some(port);
            guard.clone()
        };
        let path = data_dir.join("agent-bridge.json");
        let info = serde_json::json!({ "host": "127.0.0.1", "port": port }).to_string();
        let _ = tokio::task::spawn_blocking(move || std::fs::write(path, info)).await;
        snap
    }

    /// Refresh live sessions strictly from **actually running Windows processes** +
    /// live hook sessions. Zero hardcoded providers, zero stale ~/.claude folder scans,
    /// zero fake 0% usage bars.
    pub async fn refresh_live_processes(&self, detected: Vec<(String, String, String, String)>) -> Option<CodingAgentsState> {
        let now = now_millis();
        let mut first_seen = self.process_first_seen.lock().await;

        let active_keys: Vec<String> = detected.iter().map(|(k, _, _, _)| k.clone()).collect();
        first_seen.retain(|k, _| active_keys.contains(k));

        let mut live_sessions = Vec::new();
        for (key, provider, provider_label, summary) in detected {
            let started_at = *first_seen.entry(key.clone()).or_insert(now);
            live_sessions.push(AgentSession {
                id: format!("live-{key}"),
                provider,
                provider_label,
                workspace: "Running locally".into(),
                branch: "live".into(),
                model: "active".into(),
                status: "working".into(),
                summary,
                started_at,
                context_percent: 0,
                todos_done: 0,
                todos_total: 0,
            });
        }
        drop(first_seen);

        let hooks = self.hook_sessions.lock().await.clone();
        let mut merged = hooks;
        for s in live_sessions {
            if !merged.iter().any(|existing| existing.id == s.id) {
                merged.push(s);
            }
        }

        let mut st = self.state.lock().await;
        let same = st.sessions.len() == merged.len()
            && st
                .sessions
                .iter()
                .zip(&merged)
                .all(|(a, b)| a.id == b.id && a.status == b.status && a.summary == b.summary);
        if same {
            return None;
        }
        st.sessions = merged;
        Some(st.clone())
    }

    pub async fn provider_for_session(&self, session_id: &str) -> Option<String> {
        let st = self.state.lock().await;
        st.sessions
            .iter()
            .find(|s| s.id == session_id)
            .map(|s| s.provider.clone())
    }

    pub async fn submit_prompt(
        &self,
        payload: HookPromptPayload,
    ) -> (AgentPrompt, Option<oneshot::Receiver<AgentDecision>>) {
        let prompt_id = Uuid::new_v4().to_string();
        let session_id = format!("hook-{}", Uuid::new_v4());
        let provider = payload.provider.unwrap_or_else(|| "claude-code".to_string());
        let provider_label = match provider.as_str() {
            "codex" => "OpenAI Codex".to_string(),
            "copilot" => "GitHub Copilot".to_string(),
            "cursor" => "Cursor".to_string(),
            "windsurf" => "Windsurf".to_string(),
            "antigravity" => "Antigravity".to_string(),
            "aider" => "Aider".to_string(),
            _ => "Coding Agent".to_string(),
        };

        let question = payload
            .question
            .or(payload.message)
            .or_else(|| {
                payload
                    .tool_name
                    .as_ref()
                    .map(|t| format!("Allow tool call `{t}`?"))
            })
            .unwrap_or_else(|| "Action requested by coding agent".to_string());

        let workspace = payload
            .workspace
            .or_else(|| {
                payload.cwd.as_deref().and_then(|c| {
                    Path::new(c)
                        .file_name()
                        .map(|f| f.to_string_lossy().to_string())
                })
            })
            .unwrap_or_else(|| "workspace".into());

        let options = payload.options.unwrap_or_else(|| {
            vec![
                AgentPromptOption {
                    id: "allow".into(),
                    label: "Allow".into(),
                    description: "Approve this action and continue".into(),
                },
                AgentPromptOption {
                    id: "deny".into(),
                    label: "Deny".into(),
                    description: "Block this action and tell the agent to adjust".into(),
                },
            ]
        });

        let title = payload.title.unwrap_or_else(|| {
            if let Some(ev) = payload.hook_event_name.as_deref() {
                format!("{provider_label} · {ev}")
            } else {
                format!("{provider_label} needs your input")
            }
        });

        let prompt = AgentPrompt {
            id: prompt_id.clone(),
            session_id: session_id.clone(),
            provider: provider.clone(),
            provider_label: provider_label.clone(),
            title,
            question: question.clone(),
            kind: "permission".into(),
            options,
            allow_custom_answer: true,
        };

        let wait = payload.wait_for_response.unwrap_or(true);
        let rx = if wait {
            let (tx, rx) = oneshot::channel();
            self.pending.lock().await.insert(prompt_id.clone(), tx);
            Some(rx)
        } else {
            None
        };

        {
            let mut hooks = self.hook_sessions.lock().await;
            hooks.insert(
                0,
                AgentSession {
                    id: session_id,
                    provider,
                    provider_label,
                    workspace,
                    branch: "hook".into(),
                    model: "live".into(),
                    status: if wait { "needs-input" } else { "working" }.into(),
                    summary: question,
                    started_at: now_millis(),
                    context_percent: 0,
                    todos_done: 0,
                    todos_total: 0,
                },
            );
            hooks.truncate(8);
        }

        {
            let mut st = self.state.lock().await;
            if st.active_prompt.is_none() {
                st.active_prompt = Some(prompt.clone());
            } else {
                self.prompt_queue.lock().await.push_back(prompt.clone());
            }
            let hooks = self.hook_sessions.lock().await.clone();
            st.sessions = hooks;
        }

        (prompt, rx)
    }

    pub async fn expire_prompt(&self, prompt_id: &str) -> CodingAgentsState {
        self.pending.lock().await.remove(prompt_id);
        let mut queue = self.prompt_queue.lock().await;
        queue.retain(|p| p.id != prompt_id);
        let mut st = self.state.lock().await;
        if st.active_prompt.as_ref().map(|p| p.id.as_str()) == Some(prompt_id) {
            st.active_prompt = queue.pop_front();
        }
        st.clone()
    }

    pub async fn respond_to_prompt(
        &self,
        prompt_id: &str,
        decision: AgentDecision,
    ) -> AppResult<CodingAgentsState> {
        if let Some(sender) = self.pending.lock().await.remove(prompt_id) {
            let _ = sender.send(decision.clone());
        }

        let next_queued = {
            let mut q = self.prompt_queue.lock().await;
            q.retain(|p| p.id != prompt_id);
            q.pop_front()
        };

        let mut st = self.state.lock().await;
        if st.active_prompt.as_ref().map(|p| p.id.as_str()) == Some(prompt_id) {
            let session_id = st
                .active_prompt
                .as_ref()
                .map(|p| p.session_id.clone())
                .unwrap_or_default();
            st.active_prompt = next_queued;
            let answer_text = format!(
                "Responded: {}",
                decision
                    .custom_text
                    .as_deref()
                    .unwrap_or(&decision.option_id)
            );
            if let Some(sess) = st.sessions.iter_mut().find(|s| s.id == session_id) {
                sess.status = "working".into();
                sess.summary = answer_text.clone();
            }
            if let Ok(mut hooks) = self.hook_sessions.try_lock() {
                if let Some(sess) = hooks.iter_mut().find(|s| s.id == session_id) {
                    sess.status = "working".into();
                    sess.summary = answer_text;
                }
            }
        }
        Ok(st.clone())
    }
}

/// Scan currently running Windows processes for real, active coding agent tools.
/// Returns `(key, provider_id, display_label, summary)`.
#[cfg(windows)]
pub fn scan_running_coding_agents() -> Vec<(String, String, String, String)> {
    use std::collections::HashSet;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    let mut found = Vec::new();
    let mut seen = HashSet::new();

    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return found;
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        if Process32FirstW(snap, &mut entry).is_ok() {
            loop {
                let end = entry
                    .szExeFile
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(entry.szExeFile.len());
                let exe = String::from_utf16_lossy(&entry.szExeFile[..end]).to_lowercase();

                let matched: Option<(&str, &str, &str)> = match exe.as_str() {
                    "claude.exe" => Some(("claude-code", "Claude Code", "Claude CLI running")),
                    "codex.exe" => Some(("codex", "OpenAI Codex", "Codex CLI running")),
                    "cursor.exe" => Some(("cursor", "Cursor", "Cursor editor active")),
                    "windsurf.exe" => Some(("windsurf", "Windsurf", "Windsurf editor active")),
                    "antigravity.exe" => Some(("antigravity", "Antigravity", "Antigravity IDE active")),
                    "aider.exe" => Some(("aider", "Aider", "Aider session running")),
                    "copilot.exe" => Some(("copilot", "GitHub Copilot", "Copilot CLI running")),
                    _ => None,
                };

                if let Some((provider, label, summary)) = matched {
                    if seen.insert(provider.to_string()) {
                        found.push((
                            provider.to_string(),
                            provider.to_string(),
                            label.to_string(),
                            summary.to_string(),
                        ));
                    }
                }

                if Process32NextW(snap, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);
    }

    found
}

#[cfg(not(windows))]
pub fn scan_running_coding_agents() -> Vec<(String, String, String, String)> {
    Vec::new()
}

async fn read_full_http_request(socket: &mut tokio::net::TcpStream) -> Option<(String, String)> {
    let mut buf = Vec::with_capacity(4096);
    let mut chunk = [0u8; 4096];
    let mut header_end: Option<usize> = None;
    let mut content_len: usize = 0;

    loop {
        let n = tokio::time::timeout(
            std::time::Duration::from_secs(3),
            socket.read(&mut chunk),
        )
        .await
        .ok()?
        .ok()?;
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&chunk[..n]);
        if buf.len() > 256 * 1024 {
            return None;
        }

        if header_end.is_none() {
            if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                header_end = Some(pos + 4);
                let hdr_text = String::from_utf8_lossy(&buf[..pos]);
                for line in hdr_text.lines() {
                    if let Some((k, v)) = line.split_once(':') {
                        if k.trim().eq_ignore_ascii_case("content-length") {
                            content_len = v.trim().parse().unwrap_or(0);
                        }
                        if k.trim().eq_ignore_ascii_case("expect")
                            && v.trim().eq_ignore_ascii_case("100-continue")
                        {
                            let _ = socket.write_all(b"HTTP/1.1 100 Continue\r\n\r\n").await;
                        }
                    }
                }
            }
        }

        if let Some(h_end) = header_end {
            if buf.len() >= h_end + content_len {
                let header = String::from_utf8_lossy(&buf[..h_end]).into_owned();
                let body = String::from_utf8_lossy(&buf[h_end..h_end + content_len]).into_owned();
                return Some((header, body));
            }
        }
    }

    header_end.map(|h_end| {
        (
            String::from_utf8_lossy(&buf[..h_end]).into_owned(),
            String::from_utf8_lossy(&buf[h_end..]).into_owned(),
        )
    })
}

/// Start loopback-only HTTP bridge on `127.0.0.1:0` supporting `/hook/claude`, `/hook/agent`, and `/notify`.
pub async fn start_hook_bridge<F, N>(
    manager: Arc<AgentsManager>,
    data_dir: std::path::PathBuf,
    on_state_change: F,
    on_notify: N,
) -> AppResult<u16>
where
    F: Fn(CodingAgentsState) + Send + Sync + 'static,
    N: Fn(LocalNotifyPayload) + Send + Sync + 'static,
{
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| NaphIsleError::Platform(format!("failed to bind agent bridge: {e}")))?;
    let port = listener
        .local_addr()
        .map_err(|e| NaphIsleError::Platform(e.to_string()))?
        .port();

    let snap = manager.set_bridge_port(port, &data_dir).await;
    on_state_change(snap);

    let notify_state = Arc::new(on_state_change);
    let notify_inbox = Arc::new(on_notify);

    tokio::spawn(async move {
        loop {
            let Ok((mut socket, _)) = listener.accept().await else {
                continue;
            };
            let mgr = Arc::clone(&manager);
            let cb_state = Arc::clone(&notify_state);
            let cb_inbox = Arc::clone(&notify_inbox);

            tokio::spawn(async move {
                let Some((headers, body)) = read_full_http_request(&mut socket).await else {
                    return;
                };
                let first_line = headers.lines().next().unwrap_or("");

                let response_json = if first_line.starts_with("POST /hook/") {
                    match serde_json::from_str::<HookPromptPayload>(&body) {
                        Ok(payload) => {
                            let (prompt, rx) = mgr.submit_prompt(payload).await;
                            cb_state(mgr.snapshot().await);

                            if let Some(receiver) = rx {
                                match tokio::time::timeout(
                                    std::time::Duration::from_secs(120),
                                    receiver,
                                )
                                .await
                                {
                                    Ok(Ok(dec)) => serde_json::to_string(&dec)
                                        .unwrap_or_else(|_| "{}".into()),
                                    _ => {
                                        let cleaned = mgr.expire_prompt(&prompt.id).await;
                                        cb_state(cleaned);
                                        serde_json::json!({ "optionId": "timeout" }).to_string()
                                    }
                                }
                            } else {
                                serde_json::json!({ "status": "accepted" }).to_string()
                            }
                        }
                        Err(e) => serde_json::json!({ "error": e.to_string() }).to_string(),
                    }
                } else if first_line.starts_with("POST /notify") {
                    match serde_json::from_str::<LocalNotifyPayload>(&body) {
                        Ok(payload) => {
                            cb_inbox(payload);
                            serde_json::json!({ "status": "delivered" }).to_string()
                        }
                        Err(e) => serde_json::json!({ "error": e.to_string() }).to_string(),
                    }
                } else {
                    serde_json::json!({ "status": "ok", "service": "naphisle-bridge" }).to_string()
                };

                let http = format!(
                    "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                    response_json.len(),
                    response_json
                );
                let _ = socket.write_all(http.as_bytes()).await;
            });
        }
    });

    Ok(port)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn hook_bridge_prompt_round_trip_and_zero_hardcoded_defaults() {
        let mgr = AgentsManager::new();
        assert!(mgr.snapshot().await.sessions.is_empty());
        assert!(mgr.snapshot().await.usage.is_empty());

        let tmp = std::env::temp_dir().join(format!("naphisle-bridge-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&tmp).expect("tmp dir");
        let port = start_hook_bridge(Arc::clone(&mgr), tmp.clone(), |_| {}, |_| {})
            .await
            .expect("bind bridge");

        let mgr_responder = Arc::clone(&mgr);
        let responder = tokio::spawn(async move {
            for _ in 0..40 {
                let snap = mgr_responder.snapshot().await;
                if let Some(prompt) = snap.active_prompt {
                    mgr_responder
                        .respond_to_prompt(
                            &prompt.id,
                            AgentDecision {
                                option_id: "allow".into(),
                                custom_text: None,
                            },
                        )
                        .await
                        .expect("respond");
                    return;
                }
                tokio::time::sleep(std::time::Duration::from_millis(20)).await;
            }
        });

        let payload = serde_json::json!({
            "question": "Run cargo test?",
            "waitForResponse": true
        })
        .to_string();
        let req = format!(
            "POST /hook/claude HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: {}\r\n\r\n{}",
            payload.len(),
            payload
        );

        let mut stream = tokio::net::TcpStream::connect(("127.0.0.1", port))
            .await
            .expect("connect");
        stream.write_all(req.as_bytes()).await.expect("write");
        let mut resp = String::new();
        stream.read_to_string(&mut resp).await.expect("read");
        responder.await.expect("responder join");

        assert!(resp.contains("\"optionId\":\"allow\""));
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
