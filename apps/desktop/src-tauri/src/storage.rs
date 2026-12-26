use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::clipboard::is_single_line_url;
use crate::error::{AppResult, NaphIsleError};
use crate::lyrics::CachedLyrics;
use crate::models::{
    ClipboardItem, InboxNotification, LyricLine, NaphIsleSettings, NoteItem, NoteUpsert,
    PinnedFile, WeatherState,
};

pub fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn default_data_dir() -> PathBuf {
    dirs::data_local_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("NaphIsle")
}

pub struct LocalStore {
    data_dir: PathBuf,
    conn: Mutex<Connection>,
}

impl LocalStore {
    pub fn open(data_dir: PathBuf) -> AppResult<Self> {
        fs::create_dir_all(&data_dir)?;
        let db_path = data_dir.join("naphisle.db");
        let conn = Connection::open(db_path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        Self::init_schema(&conn)?;
        Ok(Self {
            data_dir,
            conn: Mutex::new(conn),
        })
    }

    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        Self::init_schema(&conn)?;
        Ok(Self {
            data_dir: std::env::temp_dir().join(format!("naphisle-test-{}", Uuid::new_v4())),
            conn: Mutex::new(conn),
        })
    }

    pub fn data_dir(&self) -> &Path {
        &self.data_dir
    }

    pub fn clipboard_images_dir(&self) -> PathBuf {
        self.data_dir.join("clipboard-images")
    }

    fn init_schema(conn: &Connection) -> AppResult<()> {
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS notes (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                body TEXT NOT NULL,
                pinned INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS clipboard_items (
                id TEXT PRIMARY KEY,
                content_hash TEXT NOT NULL UNIQUE,
                kind TEXT NOT NULL,
                text TEXT NOT NULL,
                preview_url TEXT,
                image_path TEXT,
                file_name TEXT,
                pinned INTEGER NOT NULL DEFAULT 0,
                timestamp INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id TEXT PRIMARY KEY,
                app_name TEXT NOT NULL,
                app_key TEXT NOT NULL,
                title TEXT NOT NULL,
                body TEXT NOT NULL,
                timestamp INTEGER NOT NULL,
                read INTEGER NOT NULL DEFAULT 0,
                icon_data_url TEXT
            );

            CREATE TABLE IF NOT EXISTS pinned_files (
                id TEXT PRIMARY KEY,
                path TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                extension TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                is_image INTEGER NOT NULL DEFAULT 0,
                thumbnail_url TEXT,
                added_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS lyrics_offsets (
                track_key TEXT PRIMARY KEY,
                offset_ms INTEGER NOT NULL DEFAULT 0,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS lyrics_cache (
                track_key TEXT PRIMARY KEY,
                lines_json TEXT NOT NULL,
                synced INTEGER NOT NULL DEFAULT 0,
                source TEXT,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS weather_cache (
                location_key TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            );
            ",
        )?;

        // Idempotent migrations for pre-existing databases
        let _ = conn.execute("ALTER TABLE clipboard_items ADD COLUMN image_path TEXT", []);
        let _ = conn.execute("ALTER TABLE notifications ADD COLUMN icon_data_url TEXT", []);
        Ok(())
    }

    fn lock_conn(&self) -> AppResult<std::sync::MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|_| NaphIsleError::Platform("database mutex poisoned".into()))
    }

    fn has_existing_user_data(&self) -> bool {
        let Ok(conn) = self.lock_conn() else {
            return false;
        };
        conn.query_row(
            "SELECT
                EXISTS(SELECT 1 FROM notes)
                OR EXISTS(SELECT 1 FROM notifications)
                OR EXISTS(SELECT 1 FROM pinned_files)
                OR EXISTS(SELECT 1 FROM clipboard_items)",
            [],
            |row| row.get::<_, i64>(0),
        )
        .map(|exists| exists != 0)
        .unwrap_or(false)
    }

    pub fn load_settings(&self) -> AppResult<NaphIsleSettings> {
        let path = self.data_dir.join("settings.json");
        if !path.exists() {
            return Ok(NaphIsleSettings {
                has_completed_first_launch: self.has_existing_user_data(),
                ..NaphIsleSettings::default()
            });
        }
        let raw = fs::read_to_string(path)?;
        let mut parsed: NaphIsleSettings =
            serde_json::from_str(&raw).unwrap_or_else(|_| NaphIsleSettings::for_reset());
        parsed.normalize_widget_lists();
        parsed.sanitize();
        Ok(parsed)
    }

    pub fn save_settings(&self, settings: &NaphIsleSettings) -> AppResult<()> {
        fs::create_dir_all(&self.data_dir)?;
        let path = self.data_dir.join("settings.json");
        let tmp_path = self.data_dir.join("settings.json.tmp");
        let raw = serde_json::to_string_pretty(settings)?;
        fs::write(&tmp_path, &raw)?;
        if let Err(err) = fs::rename(&tmp_path, &path) {
            let _ = fs::remove_file(&tmp_path);
            return Err(err.into());
        }
        Ok(())
    }

    // ── Notes ──────────────────────────────────────────────────────────────
    pub fn list_notes(&self) -> AppResult<Vec<NoteItem>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT id, title, body, pinned, created_at, updated_at
             FROM notes ORDER BY pinned DESC, updated_at DESC",
        )?;
        let rows = stmt
            .query_map([], |row| {
                Ok(NoteItem {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    body: row.get(2)?,
                    pinned: row.get::<_, i64>(3)? != 0,
                    created_at: row.get(4)?,
                    updated_at: row.get(5)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn upsert_note(&self, input: NoteUpsert) -> AppResult<NoteItem> {
        let conn = self.lock_conn()?;
        let now = now_millis();
        let raw_title: String = input.title.chars().take(120).collect();
        let title = if raw_title.trim().is_empty() {
            "Untitled note".to_string()
        } else {
            raw_title
        };
        let body: String = input.body.chars().take(20_000).collect();

        if let Some(id) = input.id {
            let existing: Option<(i64, bool)> = conn
                .query_row(
                    "SELECT created_at, pinned FROM notes WHERE id = ?1",
                    params![id],
                    |row| Ok((row.get(0)?, row.get::<_, i64>(1)? != 0)),
                )
                .ok();
            let (created_at, prev_pinned) = existing.unwrap_or((now, false));
            let pinned = input.pinned.unwrap_or(prev_pinned);
            conn.execute(
                "INSERT INTO notes (id, title, body, pinned, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                 ON CONFLICT(id) DO UPDATE SET
                   title = excluded.title,
                   body = excluded.body,
                   pinned = excluded.pinned,
                   updated_at = excluded.updated_at",
                params![id, title, body, i64::from(pinned), created_at, now],
            )?;
            Ok(NoteItem {
                id,
                title,
                body,
                pinned,
                created_at,
                updated_at: now,
            })
        } else {
            let id = Uuid::new_v4().to_string();
            let pinned = input.pinned.unwrap_or(false);
            conn.execute(
                "INSERT INTO notes (id, title, body, pinned, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![id, title, body, i64::from(pinned), now, now],
            )?;
            Ok(NoteItem {
                id,
                title,
                body,
                pinned,
                created_at: now,
                updated_at: now,
            })
        }
    }

    pub fn delete_note(&self, id: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM notes WHERE id = ?1", params![id])?;
        Ok(())
    }

    // ── Clipboard ──────────────────────────────────────────────────────────
    fn cleanup_unreferenced_images(conn: &Connection, candidate_paths: &[String]) {
        for path in candidate_paths {
            if path.is_empty() {
                continue;
            }
            let still_used: i64 = conn
                .query_row(
                    "SELECT COUNT(1) FROM clipboard_items WHERE image_path = ?1",
                    params![path],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            if still_used == 0 {
                let _ = fs::remove_file(path);
            }
        }
    }

    pub fn record_clipboard_item(
        &self,
        kind: &str,
        text: &str,
        preview_url: Option<&str>,
        image_path: Option<&str>,
        file_name: Option<&str>,
        explicit_hash: Option<&str>,
    ) -> AppResult<ClipboardItem> {
        let hash = if let Some(h) = explicit_hash {
            h.to_string()
        } else {
            let mut hasher = Sha256::new();
            hasher.update(kind.as_bytes());
            hasher.update(b":");
            if kind == "image" {
                if let Some(p) = preview_url {
                    hasher.update(p.as_bytes());
                } else {
                    hasher.update(text.as_bytes());
                }
            } else {
                hasher.update(text.as_bytes());
            }
            format!("{:x}", hasher.finalize())
        };

        let conn = self.lock_conn()?;
        let now = now_millis();

        let existing: Option<(String, bool, Option<String>)> = conn
            .query_row(
                "SELECT id, pinned, image_path FROM clipboard_items WHERE content_hash = ?1",
                params![hash],
                |r| Ok((r.get(0)?, r.get::<_, i64>(1)? != 0, r.get(2)?)),
            )
            .ok();

        let (id, pinned, final_image_path) = if let Some((eid, epinned, epath)) = existing {
            let merged_path = image_path.map(String::from).or(epath);
            conn.execute(
                "UPDATE clipboard_items SET timestamp = ?1, image_path = COALESCE(?2, image_path) WHERE id = ?3",
                params![now, merged_path, eid],
            )?;
            (eid, epinned, merged_path)
        } else {
            let id = Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO clipboard_items (id, content_hash, kind, text, preview_url, image_path, file_name, pinned, timestamp)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8)",
                params![id, hash, kind, text, preview_url, image_path, file_name, now],
            )?;

            // Collect image paths of evicted rows before deleting
            let mut evicted_paths = Vec::new();
            if let Ok(mut stmt) = conn.prepare(
                "SELECT image_path FROM clipboard_items WHERE pinned = 0 AND image_path IS NOT NULL AND id NOT IN (
                    SELECT id FROM clipboard_items WHERE pinned = 0 ORDER BY timestamp DESC LIMIT 150
                 )",
            ) {
                if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
                    for p in rows.flatten() {
                        evicted_paths.push(p);
                    }
                }
            }

            conn.execute(
                "DELETE FROM clipboard_items WHERE pinned = 0 AND id NOT IN (
                    SELECT id FROM clipboard_items WHERE pinned = 0 ORDER BY timestamp DESC LIMIT 150
                 )",
                [],
            )?;
            Self::cleanup_unreferenced_images(&conn, &evicted_paths);
            (id, false, image_path.map(String::from))
        };

        Ok(ClipboardItem {
            id,
            kind: kind.to_string(),
            text: text.to_string(),
            preview_url: preview_url.map(String::from),
            image_path: final_image_path,
            file_name: file_name.map(String::from),
            pinned,
            timestamp: now,
        })
    }

    pub fn update_clipboard_item_text(&self, id: &str, new_text: &str) -> AppResult<ClipboardItem> {
        let trimmed = new_text.trim_end();
        if trimmed.trim().is_empty() {
            return Err(NaphIsleError::InvalidInput(
                "Clipboard text cannot be empty".into(),
            ));
        }

        let conn = self.lock_conn()?;
        let existing: ClipboardItem = conn
            .query_row(
                "SELECT id, kind, text, preview_url, image_path, file_name, pinned, timestamp
                 FROM clipboard_items WHERE id = ?1",
                params![id],
                |row| {
                    Ok(ClipboardItem {
                        id: row.get(0)?,
                        kind: row.get(1)?,
                        text: row.get(2)?,
                        preview_url: row.get(3)?,
                        image_path: row.get(4)?,
                        file_name: row.get(5)?,
                        pinned: row.get::<_, i64>(6)? != 0,
                        timestamp: row.get(7)?,
                    })
                },
            )
            .map_err(|_| NaphIsleError::NotFound(format!("clipboard item {id}")))?;

        let next_kind = if existing.kind == "text" || existing.kind == "link" {
            if is_single_line_url(trimmed.trim()) {
                "link".to_string()
            } else {
                "text".to_string()
            }
        } else {
            existing.kind.clone()
        };

        let mut hasher = Sha256::new();
        hasher.update(next_kind.as_bytes());
        hasher.update(b":");
        hasher.update(trimmed.as_bytes());
        let next_hash = format!("{:x}", hasher.finalize());
        let now = now_millis();

        // If another row already has this exact content hash, remove that older duplicate
        conn.execute(
            "DELETE FROM clipboard_items WHERE content_hash = ?1 AND id != ?2",
            params![next_hash, id],
        )?;

        conn.execute(
            "UPDATE clipboard_items SET kind = ?1, text = ?2, content_hash = ?3, timestamp = ?4 WHERE id = ?5",
            params![next_kind, trimmed, next_hash, now, id],
        )?;

        Ok(ClipboardItem {
            id: existing.id,
            kind: next_kind,
            text: trimmed.to_string(),
            preview_url: existing.preview_url,
            image_path: existing.image_path,
            file_name: existing.file_name,
            pinned: existing.pinned,
            timestamp: now,
        })
    }

    pub fn list_clipboard(&self) -> AppResult<Vec<ClipboardItem>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT id, kind, text, preview_url, image_path, file_name, pinned, timestamp
             FROM clipboard_items ORDER BY pinned DESC, timestamp DESC LIMIT 120",
        )?;
        let rows = stmt
            .query_map([], |row| {
                Ok(ClipboardItem {
                    id: row.get(0)?,
                    kind: row.get(1)?,
                    text: row.get(2)?,
                    preview_url: row.get(3)?,
                    image_path: row.get(4)?,
                    file_name: row.get(5)?,
                    pinned: row.get::<_, i64>(6)? != 0,
                    timestamp: row.get(7)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn get_clipboard_item(&self, id: &str) -> AppResult<ClipboardItem> {
        let conn = self.lock_conn()?;
        conn.query_row(
            "SELECT id, kind, text, preview_url, image_path, file_name, pinned, timestamp
             FROM clipboard_items WHERE id = ?1",
            params![id],
            |row| {
                Ok(ClipboardItem {
                    id: row.get(0)?,
                    kind: row.get(1)?,
                    text: row.get(2)?,
                    preview_url: row.get(3)?,
                    image_path: row.get(4)?,
                    file_name: row.get(5)?,
                    pinned: row.get::<_, i64>(6)? != 0,
                    timestamp: row.get(7)?,
                })
            },
        )
        .map_err(|_| NaphIsleError::NotFound(format!("clipboard item {id}")))
    }

    pub fn toggle_pin_clipboard(&self, id: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute(
            "UPDATE clipboard_items SET pinned = CASE WHEN pinned = 0 THEN 1 ELSE 0 END WHERE id = ?1",
            params![id],
        )?;
        Ok(())
    }

    pub fn delete_clipboard_item(&self, id: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        let img_path: Option<String> = conn
            .query_row(
                "SELECT image_path FROM clipboard_items WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )
            .ok()
            .flatten();
        conn.execute("DELETE FROM clipboard_items WHERE id = ?1", params![id])?;
        if let Some(p) = img_path {
            Self::cleanup_unreferenced_images(&conn, &[p]);
        }
        Ok(())
    }

    pub fn clear_clipboard(&self, keep_pinned: bool) -> AppResult<()> {
        let conn = self.lock_conn()?;
        let query = if keep_pinned {
            "SELECT image_path FROM clipboard_items WHERE pinned = 0 AND image_path IS NOT NULL"
        } else {
            "SELECT image_path FROM clipboard_items WHERE image_path IS NOT NULL"
        };
        let mut paths = Vec::new();
        if let Ok(mut stmt) = conn.prepare(query) {
            if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
                for p in rows.flatten() {
                    paths.push(p);
                }
            }
        }
        if keep_pinned {
            conn.execute("DELETE FROM clipboard_items WHERE pinned = 0", [])?;
        } else {
            conn.execute("DELETE FROM clipboard_items", [])?;
        }
        Self::cleanup_unreferenced_images(&conn, &paths);
        Ok(())
    }

    // ── Notifications ──────────────────────────────────────────────────────
    pub fn record_notification(
        &self,
        app_name: &str,
        title: &str,
        body: &str,
        icon_data_url: Option<&str>,
    ) -> AppResult<InboxNotification> {
        let id = Uuid::new_v4().to_string();
        let app_key = app_name.to_lowercase().replace(' ', "-");
        let ts = now_millis();
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO notifications (id, app_name, app_key, title, body, timestamp, read, icon_data_url)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7)",
            params![id, app_name, app_key, title, body, ts, icon_data_url],
        )?;
        Ok(InboxNotification {
            id,
            app_name: app_name.to_string(),
            app_key,
            title: title.to_string(),
            body: body.to_string(),
            timestamp: ts,
            read: false,
            icon_data_url: icon_data_url.map(String::from),
        })
    }

    pub fn list_notifications(&self) -> AppResult<Vec<InboxNotification>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT id, app_name, app_key, title, body, timestamp, read, icon_data_url
             FROM notifications ORDER BY timestamp DESC LIMIT 100",
        )?;
        let rows = stmt
            .query_map([], |row| {
                Ok(InboxNotification {
                    id: row.get(0)?,
                    app_name: row.get(1)?,
                    app_key: row.get(2)?,
                    title: row.get(3)?,
                    body: row.get(4)?,
                    timestamp: row.get(5)?,
                    read: row.get::<_, i64>(6)? != 0,
                    icon_data_url: row.get(7)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn mark_notification_read(&self, id: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("UPDATE notifications SET read = 1 WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn dismiss_notification(&self, id: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM notifications WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn clear_notifications(&self) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM notifications", [])?;
        Ok(())
    }

    // ── Pinned Files ───────────────────────────────────────────────────────
    pub fn add_pinned_file(&self, file: PinnedFile) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO pinned_files (id, path, name, extension, size_bytes, is_image, thumbnail_url, added_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(path) DO UPDATE SET added_at = excluded.added_at, thumbnail_url = COALESCE(excluded.thumbnail_url, pinned_files.thumbnail_url)",
            params![
                file.id,
                file.path,
                file.name,
                file.extension,
                file.size_bytes as i64,
                i64::from(file.is_image),
                file.thumbnail_url,
                file.added_at
            ],
        )?;
        Ok(())
    }

    pub fn list_pinned_files(&self) -> AppResult<Vec<PinnedFile>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT id, path, name, extension, size_bytes, is_image, thumbnail_url, added_at
             FROM pinned_files ORDER BY added_at DESC",
        )?;
        let rows = stmt
            .query_map([], |row| {
                Ok(PinnedFile {
                    id: row.get(0)?,
                    path: row.get(1)?,
                    name: row.get(2)?,
                    extension: row.get(3)?,
                    size_bytes: row.get::<_, i64>(4)? as u64,
                    is_image: row.get::<_, i64>(5)? != 0,
                    thumbnail_url: row.get(6)?,
                    added_at: row.get(7)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn remove_pinned_files(&self, ids: &[String]) -> AppResult<()> {
        let conn = self.lock_conn()?;
        for id in ids {
            conn.execute("DELETE FROM pinned_files WHERE id = ?1", params![id])?;
        }
        Ok(())
    }

    pub fn clear_pinned_files(&self) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM pinned_files", [])?;
        Ok(())
    }

    // ── Lyrics Sync Offsets ────────────────────────────────────────────────
    pub fn get_lyrics_offset_ms(&self, track_key: &str) -> i64 {
        let Ok(conn) = self.lock_conn() else {
            return 0;
        };
        conn.query_row(
            "SELECT offset_ms FROM lyrics_offsets WHERE track_key = ?1",
            params![track_key],
            |row| row.get::<_, i64>(0),
        )
        .unwrap_or(0)
    }

    pub fn set_lyrics_offset_ms(&self, track_key: &str, offset_ms: i64) -> AppResult<()> {
        let clamped = offset_ms.clamp(-30_000, 30_000);
        let conn = self.lock_conn()?;
        if clamped == 0 {
            conn.execute(
                "DELETE FROM lyrics_offsets WHERE track_key = ?1",
                params![track_key],
            )?;
        } else {
            let now = now_millis();
            conn.execute(
                "INSERT INTO lyrics_offsets (track_key, offset_ms, updated_at)
                 VALUES (?1, ?2, ?3)
                 ON CONFLICT(track_key) DO UPDATE SET
                   offset_ms = excluded.offset_ms,
                   updated_at = excluded.updated_at",
                params![track_key, clamped, now],
            )?;
        }
        Ok(())
    }

    // ── Persistent Lyrics Cache (LRU 200 tracks, only successful hits) ─────
    pub fn get_cached_lyrics(&self, track_key: &str) -> Option<CachedLyrics> {
        let conn = self.lock_conn().ok()?;
        let row: Option<(String, i64, Option<String>)> = conn
            .query_row(
                "SELECT lines_json, synced, source FROM lyrics_cache WHERE track_key = ?1",
                params![track_key],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .ok();
        let (lines_json, synced, source) = row?;
        let lines: Vec<LyricLine> = serde_json::from_str(&lines_json).ok()?;
        if lines.is_empty() {
            return None;
        }
        let _ = conn.execute(
            "UPDATE lyrics_cache SET updated_at = ?2 WHERE track_key = ?1",
            params![track_key, now_millis()],
        );
        Some(CachedLyrics::ready(lines, synced != 0, source, None))
    }

    pub fn save_cached_lyrics(&self, track_key: &str, cached: &CachedLyrics) -> AppResult<()> {
        if cached.lines.is_empty() {
            return Ok(());
        }
        let lines_json = serde_json::to_string(&cached.lines)?;
        let now = now_millis();
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO lyrics_cache (track_key, lines_json, synced, source, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(track_key) DO UPDATE SET
               lines_json = excluded.lines_json,
               synced = excluded.synced,
               source = excluded.source,
               updated_at = excluded.updated_at",
            params![
                track_key,
                lines_json,
                i64::from(cached.synced),
                cached.source.as_deref(),
                now
            ],
        )?;
        // Cap persistent lyrics cache at 200 most recently played tracks
        conn.execute(
            "DELETE FROM lyrics_cache WHERE track_key NOT IN (
                SELECT track_key FROM lyrics_cache ORDER BY updated_at DESC LIMIT 200
            )",
            [],
        )?;
        Ok(())
    }

    pub fn delete_cached_lyrics(&self, track_key: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute(
            "DELETE FROM lyrics_cache WHERE track_key = ?1",
            params![track_key],
        )?;
        Ok(())
    }

    // ── Weather Cache (15-min TTL) ─────────────────────────────────────────
    pub fn get_cached_weather(
        &self,
        location_key: &str,
        max_age_ms: i64,
        now_ms: i64,
    ) -> Option<WeatherState> {
        let conn = self.lock_conn().ok()?;
        let (payload_json, updated_at): (String, i64) = conn
            .query_row(
                "SELECT payload_json, updated_at FROM weather_cache WHERE location_key = ?1",
                params![location_key],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .ok()?;
        if now_ms.saturating_sub(updated_at) > max_age_ms {
            return None;
        }
        serde_json::from_str::<WeatherState>(&payload_json).ok()
    }

    pub fn save_cached_weather(
        &self,
        location_key: &str,
        state: &WeatherState,
        now_ms: i64,
    ) -> AppResult<()> {
        if state.status != "ready" {
            return Ok(());
        }
        let conn = self.lock_conn()?;
        let payload_json = serde_json::to_string(state)?;
        conn.execute(
            "INSERT INTO weather_cache (location_key, payload_json, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(location_key) DO UPDATE SET
               payload_json = excluded.payload_json,
               updated_at = excluded.updated_at",
            params![location_key, payload_json, now_ms],
        )?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn notes_upsert_and_pin_sort_order() {
        let store = LocalStore::open_in_memory().expect("in-memory db");
        let n1 = store
            .upsert_note(NoteUpsert {
                id: None,
                title: "First".into(),
                body: "Hello".into(),
                pinned: Some(false),
            })
            .expect("insert n1");
        let _n2 = store
            .upsert_note(NoteUpsert {
                id: None,
                title: "Pinned".into(),
                body: "- [ ] Milk".into(),
                pinned: Some(true),
            })
            .expect("insert n2");

        let list = store.list_notes().expect("list");
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].title, "Pinned");
        store.delete_note(&n1.id).expect("delete");
        assert_eq!(store.list_notes().expect("list after").len(), 1);
    }

    #[test]
    fn clipboard_deduplicates_edits_and_preserves_distinct_screenshots() {
        let store = LocalStore::open_in_memory().expect("in-memory db");
        let c1 = store
            .record_clipboard_item("link", "https://naphisle.dev", None, None, None, None)
            .expect("c1");
        let c1_dup = store
            .record_clipboard_item("link", "https://naphisle.dev", None, None, None, None)
            .expect("c1_dup");
        assert_eq!(c1.id, c1_dup.id);

        let c2 = store
            .record_clipboard_item("text", "temporary snippet", None, None, None, None)
            .expect("c2");
        let edited = store
            .update_clipboard_item_text(&c2.id, "https://example.com/updated")
            .expect("edit text -> link");
        assert_eq!(edited.kind, "link");
        assert_eq!(edited.text, "https://example.com/updated");

        // Two distinct screenshots with identical resolution label must NOT overwrite each other
        let img1 = store
            .record_clipboard_item(
                "image",
                "Screenshot 1920×1080",
                Some("data:image/png;base64,AAA"),
                Some("C:\\tmp\\a.png"),
                Some("Screenshot 1920×1080"),
                Some("hash-aaa"),
            )
            .expect("img1");
        let img2 = store
            .record_clipboard_item(
                "image",
                "Screenshot 1920×1080",
                Some("data:image/png;base64,BBB"),
                Some("C:\\tmp\\b.png"),
                Some("Screenshot 1920×1080"),
                Some("hash-bbb"),
            )
            .expect("img2");
        assert_ne!(img1.id, img2.id);

        store.toggle_pin_clipboard(&c1.id).expect("pin c1");
        store.clear_clipboard(true).expect("clear unpinned");

        let remaining = store.list_clipboard().expect("list");
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].id, c1.id);
    }

    #[test]
    fn notification_persists_icon_data_url() {
        let store = LocalStore::open_in_memory().expect("in-memory db");
        let n = store
            .record_notification(
                "Discord",
                "Alex",
                "Check the build",
                Some("data:image/png;base64,ICON"),
            )
            .expect("record");
        assert_eq!(n.icon_data_url.as_deref(), Some("data:image/png;base64,ICON"));
        let list = store.list_notifications().expect("list");
        assert_eq!(list.len(), 1);
        assert_eq!(
            list[0].icon_data_url.as_deref(),
            Some("data:image/png;base64,ICON")
        );
    }

    #[test]
    fn lyrics_offset_persists_clamps_and_resets() {
        let store = LocalStore::open_in_memory().expect("in-memory db");
        assert_eq!(store.get_lyrics_offset_ms("artist::song"), 0);
        store
            .set_lyrics_offset_ms("artist::song", -1500)
            .expect("set offset");
        assert_eq!(store.get_lyrics_offset_ms("artist::song"), -1500);
        store
            .set_lyrics_offset_ms("artist::song", 0)
            .expect("reset offset");
        assert_eq!(store.get_lyrics_offset_ms("artist::song"), 0);
    }

    #[test]
    fn persistent_lyrics_cache_saves_reads_and_deletes_without_caching_empty() {
        let store = LocalStore::open_in_memory().expect("in-memory db");
        store
            .save_cached_lyrics("a::empty", &CachedLyrics::unavailable())
            .expect("skip empty");
        assert!(store.get_cached_lyrics("a::empty").is_none());

        let hit = CachedLyrics::ready(
            vec![LyricLine {
                time_ms: 13_360,
                text: "All the pretty girls".into(),
            }],
            true,
            Some("LyricFind".into()),
            None,
        );
        store
            .save_cached_lyrics("olivia rodrigo::the cure", &hit)
            .expect("save hit");

        let loaded = store
            .get_cached_lyrics("olivia rodrigo::the cure")
            .expect("loaded");
        assert!(loaded.synced);
        assert_eq!(loaded.source.as_deref(), Some("LyricFind"));
        assert_eq!(loaded.lines.len(), 1);
        assert_eq!(loaded.lines[0].time_ms, 13_360);

        store
            .delete_cached_lyrics("olivia rodrigo::the cure")
            .expect("delete");
        assert!(store.get_cached_lyrics("olivia rodrigo::the cure").is_none());
    }

    #[test]
    fn weather_cache_respects_ttl_and_skips_non_ready() {
        let store = LocalStore::open_in_memory().expect("in-memory db");
        store
            .save_cached_weather("14.60,120.98", &WeatherState::unconfigured(), 10_000)
            .expect("skip unconfigured");
        assert!(store.get_cached_weather("14.60,120.98", 900_000, 10_000).is_none());

        let ready = WeatherState {
            status: "ready".into(),
            city: "Manila".into(),
            region: "Metro Manila, PH".into(),
            temp_c: 30.5,
            feels_like_c: 34.0,
            high_c: 33.0,
            low_c: 26.0,
            humidity: 74,
            wind_kmh: 12.0,
            weather_code: 2,
            condition_label: "Partly cloudy".into(),
            is_day: true,
            hourly: Vec::new(),
            updated_at: Some(10_000),
            error_message: None,
        };
        store
            .save_cached_weather("14.60,120.98", &ready, 10_000)
            .expect("save ready");

        assert_eq!(
            store
                .get_cached_weather("14.60,120.98", 900_000, 500_000)
                .map(|w| w.city),
            Some("Manila".into())
        );
        assert!(store
            .get_cached_weather("14.60,120.98", 900_000, 1_000_000)
            .is_none());
    }

    #[test]
    fn settings_upgrade_preserves_disabled_widgets_and_adds_new_defaults() {
        // Simulates a v1 settings.json that only had the original 9 widgets and disabled "files"
        let legacy_json = r#"{
            "shape": "floating",
            "enabledWidgets": ["clock", "now-playing", "notes"],
            "widgetOrder": ["clock", "now-playing", "focus-timer", "notes", "inbox", "clipboard", "volume-mixer", "coding-agents", "files"]
        }"#;
        let mut parsed: NaphIsleSettings = serde_json::from_str(legacy_json).expect("parse legacy");
        parsed.normalize_widget_lists();

        assert_eq!(parsed.shape, "floating");
        assert!(parsed.peek_on_events_while_hidden);
        assert!(parsed.idle_pill.enabled);
        assert_eq!(parsed.idle_pill.left_slot, "clock");
        assert_eq!(parsed.idle_pill.right_slot, "weather");
        assert_eq!(parsed.idle_pill.time_format, "auto");
        assert!(parsed.global_hotkey.enabled);
        assert_eq!(parsed.global_hotkey.shortcut, "Alt+Shift+N");
        assert!(parsed.live_huds.power);
        assert!(parsed.live_huds.bluetooth);
        assert!(parsed.live_huds.lock_keys);
        assert!(parsed.live_huds.brightness);
        assert_eq!(parsed.weather.unit, "c");
        assert!(parsed.widget_order.contains(&"controls".to_string()));
        assert!(parsed.widget_order.contains(&"weather".to_string()));
        assert!(parsed.widget_order.contains(&"vitals".to_string()));
        assert!(parsed.enabled_widgets.contains(&"controls".to_string()));
        assert!(parsed.enabled_widgets.contains(&"weather".to_string()));
        assert!(parsed.enabled_widgets.contains(&"vitals".to_string()));
        // Previously disabled widget stays disabled
        assert!(!parsed.enabled_widgets.contains(&"files".to_string()));
    }

    #[test]
    fn settings_patch_deep_merges_clamps_and_rejects_empty_widgets() {
        let base = NaphIsleSettings::default();
        let next = base
            .apply_patch(&serde_json::json!({
                "shape": "triangle",
                "edge": "diagonal",
                "size": "gigantic",
                "autoHideDelayMs": 25,
                "enabledWidgets": [],
                "idlePill": { "rightSlot": "battery" }
            }))
            .expect("apply patch");

        assert_eq!(next.shape, "notch");
        assert_eq!(next.edge, "top");
        assert_eq!(next.size, "standard");
        assert_eq!(next.auto_hide_delay_ms, 300);
        assert!(
            !next.enabled_widgets.is_empty(),
            "at least one widget must remain enabled"
        );
        assert_eq!(next.idle_pill.right_slot, "battery");
        assert_eq!(
            next.idle_pill.left_slot, "clock",
            "sibling nested field must be preserved"
        );

        let high = next
            .apply_patch(&serde_json::json!({ "autoHideDelayMs": 999_999 }))
            .expect("clamp high");
        assert_eq!(high.auto_hide_delay_ms, 10_000);
    }

    #[test]
    fn settings_atomic_save_and_corrupt_json_recovery() {
        let dir = std::env::temp_dir().join(format!("naphisle-settings-test-{}", Uuid::new_v4()));
        let store = LocalStore::open(dir.clone()).expect("open temp store");

        let custom = NaphIsleSettings {
            edge: "bottom".into(),
            auto_hide_delay_ms: 2200,
            ..Default::default()
        };
        store.save_settings(&custom).expect("save settings");

        assert!(
            !dir.join("settings.json.tmp").exists(),
            "atomic write must not leave temp file behind"
        );
        let reloaded = store.load_settings().expect("reload");
        assert_eq!(reloaded.edge, "bottom");
        assert_eq!(reloaded.auto_hide_delay_ms, 2200);

        // Corrupt the file and verify clean recovery with sanitized defaults
        fs::write(dir.join("settings.json"), "{ truncated").expect("corrupt");
        let recovered = store.load_settings().expect("recover");
        assert_eq!(recovered.shape, "notch");
        assert!(!recovered.enabled_widgets.is_empty());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn first_launch_flag_fresh_install_vs_legacy_upgrade_and_roundtrip() {
        let dir =
            std::env::temp_dir().join(format!("naphisle-first-launch-test-{}", Uuid::new_v4()));
        let store = LocalStore::open(dir.clone()).expect("open temp store");

        // (a) Brand-new install: no settings.json and no user data -> false
        let fresh = store.load_settings().expect("load fresh");
        assert!(
            !fresh.has_completed_first_launch,
            "fresh install with no settings.json or user data must trigger first-launch peek"
        );

        // (a2) No settings.json, but existing user data (e.g., notes) -> true
        store
            .upsert_note(NoteUpsert {
                id: None,
                title: "Existing note".into(),
                body: "Already using NaphIsle".into(),
                pinned: None,
            })
            .expect("insert existing note");
        let existing_db = store.load_settings().expect("load with existing notes");
        assert!(
            existing_db.has_completed_first_launch,
            "existing user data without settings.json must not trigger first-launch peek"
        );

        // (b) Existing settings.json missing hasCompletedFirstLaunch key -> true
        fs::write(
            dir.join("settings.json"),
            r#"{"shape":"floating","edge":"top"}"#,
        )
        .expect("write legacy settings");
        let upgraded = store.load_settings().expect("load legacy settings");
        assert!(
            upgraded.has_completed_first_launch,
            "legacy settings.json missing hasCompletedFirstLaunch must upgrade as true"
        );

        // (c) Explicit false and true values round-trip verbatim
        let explicit_false = NaphIsleSettings {
            has_completed_first_launch: false,
            ..Default::default()
        };
        store
            .save_settings(&explicit_false)
            .expect("save explicit false");
        let reloaded_false = store.load_settings().expect("reload explicit false");
        assert!(!reloaded_false.has_completed_first_launch);

        // (d) apply_patch preserves false on unrelated patch and toggles to true cleanly
        let still_false = reloaded_false
            .apply_patch(&serde_json::json!({ "shape": "floating" }))
            .expect("unrelated patch");
        assert!(!still_false.has_completed_first_launch);

        let patched_true = still_false
            .apply_patch(&serde_json::json!({ "hasCompletedFirstLaunch": true }))
            .expect("patch first launch true");
        assert!(patched_true.has_completed_first_launch);

        store
            .save_settings(&patched_true)
            .expect("save explicit true");
        let reloaded_true = store.load_settings().expect("reload explicit true");
        assert!(reloaded_true.has_completed_first_launch);

        // (e) Reset settings keeps has_completed_first_launch = true
        let reset = NaphIsleSettings::for_reset();
        assert!(
            reset.has_completed_first_launch,
            "resetting settings must never re-trigger first-launch peek"
        );

        let _ = fs::remove_dir_all(&dir);
    }
}
