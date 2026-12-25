"use client";

import React, { useEffect, useState } from "react";
import {
  CheckIcon as Check,
  CheckSquareIcon as CheckSquare,
  CopyIcon as Copy,
  PinIcon as Pin,
  DisketteIcon as Save,
  TrashBinTrashIcon as Trash2,
  CloseIcon as X,
  MagnifierZoomInIcon as ZoomIn,
  MagnifierZoomOutIcon as ZoomOut,
} from "@solar-icons/react/bold-duotone";
import type {
  ClipboardItem,
  NoteItem,
  NoteUpsert,
  PreviewRequest,
} from "@naphisle/island-core";

export interface PreviewModalProps {
  request: PreviewRequest | null;
  clipboardItems: ClipboardItem[];
  notes: NoteItem[];
  onClose: () => void;
  onCopyClipboard: (id: string) => void;
  onUpdateClipboardText: (id: string, text: string) => Promise<void> | void;
  onTogglePinClipboard: (id: string) => void;
  onDeleteClipboard: (id: string) => void;
  onUpsertNote: (note: NoteUpsert) => Promise<NoteItem | void> | void;
  onDeleteNote: (id: string) => void;
}

/**
 * In-page Lightbox & Editor modal used on the web simulator when native pop-out
 * Tauri windows are not available.
 */
export function PreviewModal({
  request,
  clipboardItems,
  notes,
  onClose,
  onCopyClipboard,
  onUpdateClipboardText,
  onTogglePinClipboard,
  onDeleteClipboard,
  onUpsertNote,
  onDeleteNote,
}: PreviewModalProps) {
  const [zoomed, setZoomed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftBody, setDraftBody] = useState("");

  useEffect(() => {
    setZoomed(false);
    setCopied(false);
    setSavedNotice(false);
    if (!request) return;
    if (request.kind === "clipboard-text") {
      const found = clipboardItems.find((c) => c.id === request.itemId);
      setDraftText(found?.text ?? request.text);
    } else if (request.kind === "note") {
      const found = notes.find((n) => n.id === request.noteId);
      setDraftTitle(found?.title ?? "");
      setDraftBody(found?.body ?? "");
    }
  }, [request, clipboardItems, notes]);

  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [request, onClose]);

  if (!request) return null;

  const flashCopied = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const flashSaved = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82vh] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0d0d0f] text-[#f5f5f5] shadow-2xl"
      >
        {(request.kind === "clipboard-image" || request.kind === "file-image") && (() => {
          const clipItem =
            request.kind === "clipboard-image"
              ? clipboardItems.find((c) => c.id === request.itemId)
              : null;
          const imgSrc = request.imageUrl ?? clipItem?.previewUrl ?? null;
          const isGradient = Boolean(imgSrc?.startsWith("linear-gradient"));
          return (
            <>
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                <span className="truncate text-[13px] font-semibold">
                  {request.title}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoomed((z) => !z)}
                    className="ni-press flex h-7 items-center gap-1 rounded-lg bg-white/[0.08] px-2 text-[11px] text-white/80 hover:bg-white/15"
                  >
                    {zoomed ? (
                      <>
                        <ZoomOut className="h-3.5 w-3.5" /> Fit
                      </>
                    ) : (
                      <>
                        <ZoomIn className="h-3.5 w-3.5" /> Zoom
                      </>
                    )}
                  </button>
                  {request.kind === "clipboard-image" && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onCopyClipboard(request.itemId);
                          flashCopied();
                        }}
                        className="ni-press flex h-7 items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-medium text-[#0a0a0a] hover:bg-white/90"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" /> Copy
                          </>
                        )}
                      </button>
                      {clipItem && (
                        <button
                          type="button"
                          aria-label="Pin"
                          onClick={() => onTogglePinClipboard(clipItem.id)}
                          className={`ni-press flex h-7 w-7 items-center justify-center rounded-lg ${
                            clipItem.pinned
                              ? "bg-white/20 text-white"
                              : "bg-white/[0.07] text-white/65 hover:text-white"
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Delete"
                        onClick={() => {
                          onDeleteClipboard(request.itemId);
                          onClose();
                        }}
                        className="ni-press flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.07] text-white/65 hover:bg-[#b42318]/40 hover:text-[#ff7b72]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    aria-label="Close preview"
                    onClick={onClose}
                    className="ni-press flex h-7 w-7 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="ni-scroll flex min-h-[280px] flex-1 items-center justify-center overflow-auto bg-[#070709] p-4">
                {imgSrc ? (
                  isGradient ? (
                    <div
                      className="rounded-xl shadow-xl transition-all"
                      style={{
                        background: imgSrc,
                        width: zoomed ? 520 : 400,
                        height: zoomed ? 340 : 240,
                      }}
                    />
                  ) : (
                    <img
                      src={imgSrc}
                      alt={request.title}
                      onClick={() => setZoomed((z) => !z)}
                      className={`cursor-zoom-in rounded-lg shadow-xl ${
                        zoomed ? "max-w-none" : "max-h-[62vh] max-w-full object-contain"
                      }`}
                    />
                  )
                ) : (
                  <p className="text-xs text-white/45">No image preview available.</p>
                )}
              </div>
            </>
          );
        })()}

        {request.kind === "clipboard-text" && (
          <>
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
              <span className="text-[13px] font-semibold">Edit Clipboard Item</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    if (!draftText.trim()) return;
                    await onUpdateClipboardText(request.itemId, draftText);
                    flashSaved();
                  }}
                  className="ni-press flex h-7 items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-medium text-[#0a0a0a] hover:bg-white/90"
                >
                  {savedNotice ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Saved
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" /> Save
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCopyClipboard(request.itemId);
                    flashCopied();
                  }}
                  className="ni-press flex h-7 items-center gap-1 rounded-lg bg-white/[0.08] px-2.5 text-[11px] text-white/85 hover:bg-white/15"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#5dd879]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={onClose}
                  className="ni-press flex h-7 w-7 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-2 p-4">
              <textarea
                rows={9}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                className="ni-scroll w-full resize-none rounded-xl bg-white/[0.05] p-3 text-[13px] leading-relaxed text-white/90 focus:outline-none focus:ring-1 focus:ring-white/25"
              />
              <div className="flex items-center justify-between text-[11px] text-white/40">
                <span>
                  {draftText.length.toLocaleString()} chars ·{" "}
                  {draftText.trim() ? draftText.trim().split(/\s+/).length : 0} words
                </span>
                <span>Esc to close</span>
              </div>
            </div>
          </>
        )}

        {request.kind === "note" && (() => {
          const note = notes.find((n) => n.id === request.noteId);
          return (
            <>
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                <span className="text-[13px] font-semibold">Note Editor</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftBody((prev) =>
                        `${prev}${prev.length === 0 || prev.endsWith("\n") ? "" : "\n"}- [ ] `
                      )
                    }
                    className="ni-press flex h-7 items-center gap-1 rounded-lg bg-white/[0.08] px-2 text-[11px] text-white/80 hover:bg-white/15"
                  >
                    <CheckSquare className="h-3.5 w-3.5" /> + Task
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onUpsertNote({
                        id: request.noteId,
                        title: draftTitle.trim() || "Untitled note",
                        body: draftBody,
                        pinned: note?.pinned,
                      });
                      flashSaved();
                    }}
                    className="ni-press flex h-7 items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-medium text-[#0a0a0a] hover:bg-white/90"
                  >
                    {savedNotice ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Saved
                      </>
                    ) : (
                      <>
                        <Save className="h-3.5 w-3.5" /> Save
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete note"
                    onClick={() => {
                      onDeleteNote(request.noteId);
                      onClose();
                    }}
                    className="ni-press flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.07] text-white/65 hover:bg-[#b42318]/40 hover:text-[#ff7b72]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={onClose}
                    className="ni-press flex h-7 w-7 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-2.5 p-4">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Note title..."
                  className="w-full rounded-xl bg-white/[0.06] px-3 py-2 text-[14px] font-semibold text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-white/25"
                />
                <textarea
                  rows={10}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value.slice(0, 20_000))}
                  placeholder="Write anything... Use - [ ] for checklists."
                  className="ni-scroll w-full resize-none rounded-xl bg-white/[0.05] p-3 text-[13px] leading-relaxed text-white/90 placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-white/25"
                />
                <div className="flex items-center justify-between text-[11px] text-white/40">
                  <span>{draftBody.length.toLocaleString()} / 20,000</span>
                  <span>Esc to close</span>
                </div>
              </div>
            </>
          );
        })()}
      </div>
    </div>
  );
}
