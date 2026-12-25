import React, { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  CheckIcon as Check,
  CheckSquareIcon as CheckSquare,
  CopyIcon as Copy,
  DownloadMinimalisticIcon as Download,
  SquareArrowRightUpIcon as ExternalLink,
  FolderOpenIcon as FolderOpen,
  FolderSearchIcon as FolderSearch,
  PinIcon as Pin,
  DisketteIcon as Save,
  TrashBinTrashIcon as Trash2,
  MagnifierZoomInIcon as ZoomIn,
  MagnifierZoomOutIcon as ZoomOut,
} from "@solar-icons/react/bold-duotone";
import type { ClipboardItem, NoteItem, PreviewRequest } from "@naphisle/island-core";
import { TauriIslandAdapter } from "../tauri-adapter";

export function PreviewApp() {
  const adapter = useMemo(() => new TauriIslandAdapter(), []);
  const [request, setRequest] = useState<PreviewRequest | null>(null);
  const [fullImageUrl, setFullImageUrl] = useState<string | null>(null);
  const [loadingImage, setLoadingImage] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const [clipItem, setClipItem] = useState<ClipboardItem | null>(null);
  const [draftText, setDraftText] = useState("");

  const [noteItem, setNoteItem] = useState<NoteItem | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftBody, setDraftBody] = useState("");

  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => {
      setStatusMsg((cur) => (cur === msg ? null : cur));
    }, 1500);
  }, []);

  const loadForRequest = useCallback(
    async (req: PreviewRequest | null) => {
      setRequest(req);
      setZoomed(false);
      setStatusMsg(null);
      setFullImageUrl(null);
      setClipItem(null);
      setNoteItem(null);

      if (!req) return;

      if (req.kind === "clipboard-image") {
        setFullImageUrl(req.imageUrl ?? null);
        setLoadingImage(true);
        try {
          const [list, full] = await Promise.all([
            adapter.listClipboard(),
            adapter.getClipboardFullImage(req.itemId),
          ]);
          setClipItem(list.items.find((i) => i.id === req.itemId) ?? null);
          if (full) setFullImageUrl(full);
        } finally {
          setLoadingImage(false);
        }
      } else if (req.kind === "clipboard-text") {
        setDraftText(req.text);
        const list = await adapter.listClipboard();
        const found = list.items.find((i) => i.id === req.itemId) ?? null;
        setClipItem(found);
        if (found) setDraftText(found.text);
      } else if (req.kind === "note") {
        const all = await adapter.listNotes();
        const found = all.find((n) => n.id === req.noteId) ?? null;
        setNoteItem(found);
        setDraftTitle(found?.title ?? "");
        setDraftBody(found?.body ?? "");
      } else if (req.kind === "file-image") {
        setFullImageUrl(req.imageUrl ?? null);
        setLoadingImage(true);
        try {
          const full = await adapter.getPinnedFileFullImage(req.fileId);
          if (full) setFullImageUrl(full);
        } finally {
          setLoadingImage(false);
        }
      }
    },
    [adapter]
  );

  useEffect(() => {
    invoke<PreviewRequest | null>("get_preview_state")
      .then((initial) => void loadForRequest(initial))
      .catch(() => {});

    const unsubPromise = listen<PreviewRequest>("naphisle:preview", (e) => {
      void loadForRequest(e.payload);
    });
    return () => {
      unsubPromise.then((fn) => fn()).catch(() => {});
    };
  }, [loadForRequest]);

  // Auto-save note edits smoothly while typing
  useEffect(() => {
    if (request?.kind !== "note" || !noteItem) return;
    if (draftTitle === noteItem.title && draftBody === noteItem.body) return;
    const id = setTimeout(() => {
      adapter
        .upsertNote({
          id: noteItem.id,
          title: draftTitle.trim() || "Untitled note",
          body: draftBody,
          pinned: noteItem.pinned,
        })
        .then((saved) => setNoteItem(saved))
        .catch(() => {});
    }, 450);
    return () => clearTimeout(id);
  }, [request, noteItem, draftTitle, draftBody, adapter]);

  const handleSaveClipboardText = useCallback(async () => {
    if (request?.kind !== "clipboard-text") return;
    if (!draftText.trim()) return;
    const saved = await adapter.updateClipboardItem(request.itemId, draftText);
    setClipItem(saved);
    flash("Saved");
  }, [adapter, draftText, flash, request]);

  const handleSaveNote = useCallback(async () => {
    if (request?.kind !== "note") return;
    const saved = await adapter.upsertNote({
      id: request.noteId,
      title: draftTitle.trim() || "Untitled note",
      body: draftBody,
      pinned: noteItem?.pinned,
    });
    setNoteItem(saved);
    flash("Saved");
  }, [adapter, draftBody, draftTitle, flash, noteItem?.pinned, request]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        invoke("close_preview_window").catch(() => {});
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (request?.kind === "clipboard-text") {
          void handleSaveClipboardText();
        } else if (request?.kind === "note") {
          void handleSaveNote();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSaveClipboardText, handleSaveNote, request]);

  if (!request) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#0b0b0d] text-xs text-white/45">
        Loading preview...
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0b0b0d] text-[#f5f5f5]">
      {/* ── Clipboard Image Lightbox ─────────────────────────────────────── */}
      {request.kind === "clipboard-image" && (
        <>
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#111114] px-4 py-2.5">
            <div className="min-w-0">
              <h1 className="truncate text-[13px] font-semibold text-white">
                {request.title}
              </h1>
              <p className="text-[11px] text-white/45">
                {loadingImage
                  ? "Loading full resolution..."
                  : zoomed
                    ? "100% actual size · Scroll to pan"
                    : "Fit to window · Click image to zoom"}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {statusMsg && (
                <span className="mr-1 inline-flex items-center gap-1 rounded-full bg-[#5dd879]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#5dd879]">
                  <Check className="h-3 w-3" /> {statusMsg}
                </span>
              )}

              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11.5px] text-white/85 hover:bg-white/15"
              >
                {zoomed ? (
                  <>
                    <ZoomOut className="h-3.5 w-3.5" /> Fit
                  </>
                ) : (
                  <>
                    <ZoomIn className="h-3.5 w-3.5" /> 100%
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await adapter.copyClipboardItem(request.itemId);
                  flash("Image copied");
                }}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[11.5px] font-semibold text-[#0a0a0a] hover:bg-white/90"
              >
                <Copy className="h-3.5 w-3.5" /> Copy Image
              </button>

              <button
                type="button"
                onClick={async () => {
                  const dest = await adapter.saveClipboardImageAs(request.itemId);
                  if (dest) flash("Saved PNG");
                }}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11.5px] text-white/85 hover:bg-white/15"
              >
                <Download className="h-3.5 w-3.5" /> Save As
              </button>

              {clipItem && (
                <button
                  type="button"
                  title={clipItem.pinned ? "Unpin" : "Pin"}
                  onClick={async () => {
                    await adapter.togglePinClipboard(clipItem.id);
                    setClipItem((prev) =>
                      prev ? { ...prev, pinned: !prev.pinned } : prev
                    );
                  }}
                  className={`ni-press flex h-8 w-8 items-center justify-center rounded-lg ${
                    clipItem.pinned
                      ? "bg-white/20 text-white"
                      : "bg-white/[0.08] text-white/65 hover:text-white"
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                title="Delete from clipboard history"
                onClick={async () => {
                  await adapter.deleteClipboardItem(request.itemId);
                  await invoke("close_preview_window");
                }}
                className="ni-press flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.08] text-white/65 hover:bg-[#b42318]/40 hover:text-[#ff7b72]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>

          <main className="ni-scroll flex flex-1 items-center justify-center overflow-auto bg-[#070709] p-5">
            {fullImageUrl ? (
              <img
                src={fullImageUrl}
                alt={request.title}
                onClick={() => setZoomed((z) => !z)}
                className={`rounded-lg shadow-2xl ring-1 ring-white/10 ${
                  zoomed
                    ? "max-w-none cursor-zoom-out"
                    : "max-h-full max-w-full cursor-zoom-in object-contain"
                }`}
              />
            ) : (
              <p className="text-xs text-white/45">Unable to load full screenshot.</p>
            )}
          </main>
        </>
      )}

      {/* ── Pinned File Image Lightbox ───────────────────────────────────── */}
      {request.kind === "file-image" && (
        <>
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#111114] px-4 py-2.5">
            <div className="min-w-0">
              <h1 className="truncate text-[13px] font-semibold text-white">
                {request.title}
              </h1>
              <p className="truncate text-[11px] text-white/45">{request.path}</p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {statusMsg && (
                <span className="mr-1 inline-flex items-center gap-1 rounded-full bg-[#5dd879]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#5dd879]">
                  <Check className="h-3 w-3" /> {statusMsg}
                </span>
              )}

              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11.5px] text-white/85 hover:bg-white/15"
              >
                {zoomed ? (
                  <>
                    <ZoomOut className="h-3.5 w-3.5" /> Fit
                  </>
                ) : (
                  <>
                    <ZoomIn className="h-3.5 w-3.5" /> 100%
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await adapter.copyPinnedFiles([request.fileId]);
                  flash("File copied");
                }}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[11.5px] font-semibold text-[#0a0a0a] hover:bg-white/90"
              >
                <Copy className="h-3.5 w-3.5" /> Copy File
              </button>

              <button
                type="button"
                onClick={() => void adapter.revealPinnedFile(request.fileId)}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11.5px] text-white/85 hover:bg-white/15"
              >
                <FolderSearch className="h-3.5 w-3.5" /> Explorer
              </button>

              <button
                type="button"
                onClick={() => void adapter.openPinnedFile(request.fileId)}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11.5px] text-white/85 hover:bg-white/15"
              >
                <FolderOpen className="h-3.5 w-3.5" /> Open
              </button>
            </div>
          </header>

          <main className="ni-scroll flex flex-1 items-center justify-center overflow-auto bg-[#070709] p-5">
            {fullImageUrl ? (
              <img
                src={fullImageUrl}
                alt={request.title}
                onClick={() => setZoomed((z) => !z)}
                className={`rounded-lg shadow-2xl ring-1 ring-white/10 ${
                  zoomed
                    ? "max-w-none cursor-zoom-out"
                    : "max-h-full max-w-full cursor-zoom-in object-contain"
                }`}
              />
            ) : (
              <p className="text-xs text-white/45">
                {loadingImage ? "Loading image..." : "Preview unavailable."}
              </p>
            )}
          </main>
        </>
      )}

      {/* ── Clipboard Text / Link Editor ─────────────────────────────────── */}
      {request.kind === "clipboard-text" && (
        <>
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#111114] px-4 py-2.5">
            <div>
              <h1 className="text-[13px] font-semibold text-white">
                Edit Clipboard Item
              </h1>
              <p className="text-[11px] text-white/45">
                Changes save back to local clipboard history · Ctrl+S to save
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {statusMsg && (
                <span className="mr-1 inline-flex items-center gap-1 rounded-full bg-[#5dd879]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#5dd879]">
                  <Check className="h-3 w-3" /> {statusMsg}
                </span>
              )}

              {clipItem?.kind === "link" && (
                <button
                  type="button"
                  onClick={() => {
                    invoke("open_external_url", { url: draftText.trim() }).catch(
                      () => {}
                    );
                  }}
                  className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11.5px] text-[#6ea8fe] hover:bg-white/15"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open
                </button>
              )}

              <button
                type="button"
                onClick={async () => {
                  await handleSaveClipboardText();
                  await adapter.copyClipboardItem(request.itemId);
                  flash("Saved & copied");
                }}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11.5px] text-white/85 hover:bg-white/15"
              >
                <Copy className="h-3.5 w-3.5" /> Save & Copy
              </button>

              <button
                type="button"
                onClick={() => void handleSaveClipboardText()}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[11.5px] font-semibold text-[#0a0a0a] hover:bg-white/90"
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>
            </div>
          </header>

          <main className="flex flex-1 flex-col gap-2.5 p-4">
            <textarea
              autoFocus
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="ni-scroll flex-1 resize-none rounded-xl border border-white/10 bg-white/[0.04] p-3.5 font-mono text-[13px] leading-relaxed text-white/92 focus:border-white/25 focus:outline-none"
            />
            <div className="flex items-center justify-between text-[11px] text-white/40 tabular-nums">
              <span>
                {draftText.length.toLocaleString()} chars ·{" "}
                {draftText.trim() ? draftText.trim().split(/\s+/).length : 0} words ·{" "}
                {draftText.split("\n").length} lines
              </span>
              <span>Esc to close</span>
            </div>
          </main>
        </>
      )}

      {/* ── Note Full Editor ─────────────────────────────────────────────── */}
      {request.kind === "note" && (
        <>
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#111114] px-4 py-2.5">
            <div>
              <h1 className="text-[13px] font-semibold text-white">Note Editor</h1>
              <p className="text-[11px] text-white/45">
                Auto-saves locally · Use <code className="text-white/70">- [ ]</code> for
                checklists
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {statusMsg && (
                <span className="mr-1 inline-flex items-center gap-1 rounded-full bg-[#5dd879]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#5dd879]">
                  <Check className="h-3 w-3" /> {statusMsg}
                </span>
              )}

              <button
                type="button"
                onClick={() =>
                  setDraftBody(
                    (prev) =>
                      `${prev}${prev.length === 0 || prev.endsWith("\n") ? "" : "\n"}- [ ] `
                  )
                }
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11.5px] text-white/85 hover:bg-white/15"
              >
                <CheckSquare className="h-3.5 w-3.5" /> + Task
              </button>

              <button
                type="button"
                onClick={() => {
                  const full = draftTitle.trim()
                    ? `${draftTitle.trim()}\n${draftBody}`
                    : draftBody;
                  navigator.clipboard?.writeText(full).catch(() => {});
                  flash("Copied");
                }}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11.5px] text-white/85 hover:bg-white/15"
              >
                <Copy className="h-3.5 w-3.5" /> Copy
              </button>

              <button
                type="button"
                onClick={() => void handleSaveNote()}
                className="ni-press flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[11.5px] font-semibold text-[#0a0a0a] hover:bg-white/90"
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>

              {noteItem && (
                <button
                  type="button"
                  title={noteItem.pinned ? "Unpin note" : "Pin note"}
                  onClick={async () => {
                    const saved = await adapter.upsertNote({
                      id: noteItem.id,
                      title: draftTitle.trim() || "Untitled note",
                      body: draftBody,
                      pinned: !noteItem.pinned,
                    });
                    setNoteItem(saved);
                  }}
                  className={`ni-press flex h-8 w-8 items-center justify-center rounded-lg ${
                    noteItem.pinned
                      ? "bg-white/20 text-white"
                      : "bg-white/[0.08] text-white/65 hover:text-white"
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                title="Delete note"
                onClick={async () => {
                  await adapter.deleteNote(request.noteId);
                  await invoke("close_preview_window");
                }}
                className="ni-press flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.08] text-white/65 hover:bg-[#b42318]/40 hover:text-[#ff7b72]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>

          <main className="flex flex-1 flex-col gap-3 p-4">
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="Note title..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-[15px] font-semibold text-white placeholder:text-white/35 focus:border-white/25 focus:outline-none"
            />
            <textarea
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value.slice(0, 20_000))}
              placeholder="Write anything... Use - [ ] for checklists."
              className="ni-scroll flex-1 resize-none rounded-xl border border-white/10 bg-white/[0.04] p-3.5 text-[13.5px] leading-relaxed text-white/90 placeholder:text-white/30 focus:border-white/25 focus:outline-none"
            />
            <div className="flex items-center justify-between text-[11px] text-white/40 tabular-nums">
              <span>{draftBody.length.toLocaleString()} / 20,000 chars</span>
              <span>Auto-saved · Esc to close</span>
            </div>
          </main>
        </>
      )}
    </div>
  );
}
