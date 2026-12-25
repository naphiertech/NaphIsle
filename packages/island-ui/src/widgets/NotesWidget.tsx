"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftIcon as ArrowLeft,
  CheckIcon as Check,
  CheckSquareIcon as CheckSquare,
  CopyIcon as Copy,
  MaximizeIcon as Maximize2,
  PinIcon as Pin,
  AddIcon as Plus,
  MagnifierIcon as Search,
  TrashBinTrashIcon as Trash2,
} from "@solar-icons/react/bold-duotone";
import type { NoteItem, NoteUpsert } from "@naphisle/island-core";
import { formatRelativeTime } from "../time";
import { Tooltip } from "../Tooltip";

export interface NotesWidgetProps {
  notes: NoteItem[];
  wide?: boolean;
  onUpsert: (note: NoteUpsert) => Promise<NoteItem | void> | void;
  onDelete: (id: string) => void;
  onExpandNote?: (noteId: string) => void;
}

interface ParsedChecklist {
  items: { lineIndex: number; checked: boolean; text: string }[];
  done: number;
  total: number;
}

function parseChecklist(body: string): ParsedChecklist | null {
  const lines = body.split("\n");
  const items: ParsedChecklist["items"] = [];
  lines.forEach((line, idx) => {
    const match = line.match(/^\s*-\s*\[([ xX])\]\s*(.*)$/);
    if (match) {
      items.push({
        lineIndex: idx,
        checked: match[1]!.toLowerCase() === "x",
        text: match[2] ?? "",
      });
    }
  });
  if (items.length === 0) return null;
  return {
    items,
    done: items.filter((i) => i.checked).length,
    total: items.length,
  };
}

export function NotesWidget({
  notes,
  wide = false,
  onUpsert,
  onDelete,
  onExpandNote,
}: NotesWidgetProps) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [copiedNote, setCopiedNote] = useState(false);
  const activeSavedIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!editingId) return;
    if (!draftTitle.trim() && !draftBody.trim()) return;
    const handle = setTimeout(() => {
      const targetId = editingId === "new" ? activeSavedIdRef.current : editingId;
      Promise.resolve(
        onUpsert({
          id: targetId,
          title: draftTitle.trim() || "Untitled note",
          body: draftBody,
        })
      ).then((saved) => {
        if (saved && typeof saved === "object" && "id" in saved) {
          activeSavedIdRef.current = saved.id;
        }
      });
    }, 380);
    return () => clearTimeout(handle);
  }, [editingId, draftTitle, draftBody, onUpsert]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q)
      );
  }, [notes, query]);

  const startEdit = (note: NoteItem) => {
    activeSavedIdRef.current = note.id;
    setEditingId(note.id);
    setDraftTitle(note.title);
    setDraftBody(note.body);
  };

  const startNew = () => {
    activeSavedIdRef.current = undefined;
    setEditingId("new");
    setDraftTitle("");
    setDraftBody("");
  };

  const saveAndClose = async () => {
    if (draftTitle.trim() || draftBody.trim()) {
      await onUpsert({
        id: editingId === "new" ? activeSavedIdRef.current : editingId ?? undefined,
        title: draftTitle.trim() || "Untitled note",
        body: draftBody,
      });
    }
    activeSavedIdRef.current = undefined;
    setEditingId(null);
  };

  const handleExpandCurrent = async () => {
    if (!onExpandNote) return;
    let id = editingId === "new" ? activeSavedIdRef.current : editingId ?? undefined;
    const saved = await onUpsert({
      id,
      title: draftTitle.trim() || "Untitled note",
      body: draftBody,
    });
    if (saved && typeof saved === "object" && "id" in saved) {
      id = saved.id;
    }
    if (id) {
      setEditingId(null);
      onExpandNote(id);
    }
  };

  const appendChecklistItem = () => {
    setDraftBody((prev) => {
      const prefix = prev.length === 0 || prev.endsWith("\n") ? "" : "\n";
      return `${prev}${prefix}- [ ] `;
    });
  };

  const copyDraft = () => {
    const full = draftTitle.trim()
      ? `${draftTitle.trim()}\n${draftBody}`
      : draftBody;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(full).catch(() => {});
    }
    setCopiedNote(true);
    setTimeout(() => setCopiedNote(false), 1100);
  };

  const toggleChecklistLine = (note: NoteItem, lineIndex: number) => {
    const lines = note.body.split("\n");
    const target = lines[lineIndex];
    if (!target) return;
    lines[lineIndex] =
      target.includes("[x]") || target.includes("[X]")
        ? target.replace(/\[[xX]\]/, "[ ]")
        : target.replace("[ ]", "[x]");
    onUpsert({
      id: note.id,
      title: note.title,
      body: lines.join("\n"),
      pinned: note.pinned,
    });
  };

  if (editingId) {
    return (
      <div
        className="flex h-full w-full flex-col gap-2 px-0.5 py-0.5"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            void saveAndClose();
          }
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void saveAndClose()}
            className="ni-press flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-white/75 hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-3 w-3" />
            Save & back
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Insert checklist item"
              onClick={appendChecklistItem}
              className="ni-press flex items-center gap-1 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/70 hover:bg-white/12 hover:text-white"
            >
              <CheckSquare className="h-3 w-3" />
              Task
            </button>
            <button
              type="button"
              title="Copy note text"
              onClick={copyDraft}
              className="ni-press flex items-center gap-1 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/70 hover:bg-white/12 hover:text-white"
            >
              {copiedNote ? (
                <Check className="h-3 w-3 text-[#5dd879]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
            {onExpandNote && (
              <button
                type="button"
                aria-label="Open full note editor"
                title="Pop out full note editor"
                onClick={() => void handleExpandCurrent()}
                className="ni-press flex h-5 w-5 items-center justify-center rounded-md bg-white/[0.08] text-white/75 hover:bg-white/15 hover:text-white"
              >
                <Maximize2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <input
          type="text"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          placeholder="Note title..."
          className="w-full rounded-lg bg-white/[0.06] px-2.5 py-1 text-[12.5px] font-semibold text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-white/25"
        />
        <textarea
          value={draftBody}
          onChange={(e) => setDraftBody(e.target.value.slice(0, 20_000))}
          placeholder="Write anything... Use - [ ] for checklists."
          className="ni-scroll flex-1 resize-none rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11.5px] leading-relaxed text-white/85 placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-white/25"
        />
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col gap-2.5 px-0.5 py-0.5">
      {/* Top search bar + add note */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3 w-3 -translate-y-1/2 text-white/35" />
          <input
            type="text"
            aria-label="Search notes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            className="h-7 w-full rounded-lg bg-white/[0.07] pl-7 pr-2.5 text-[11.5px] text-white placeholder:text-white/38 focus:outline-none focus:ring-1 focus:ring-white/25"
          />
        </div>
        <Tooltip label="New note" side="bottom">
          <button
            type="button"
            aria-label="New note"
            onClick={startNew}
            className="ni-press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.08] text-white/80 hover:bg-white/15 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
      </div>

      {/* Multi-column card grid (polished to match editorial obsidian cards) */}
      <div
        onWheel={(e) => e.stopPropagation()}
        className={`ni-scroll grid flex-1 gap-2 overflow-y-auto pr-0.5 ${
          wide ? "grid-cols-4" : "grid-cols-3"
        }`}
      >
        {filtered.map((note) => {
          const checklist = parseChecklist(note.body);
          return (
            <div
              key={note.id}
              onClick={() => startEdit(note)}
              className="group relative flex cursor-pointer flex-col justify-between rounded-[13px] bg-white/[0.065] p-2.5 ring-1 ring-white/[0.06] transition-colors hover:bg-white/[0.105]"
            >
              <div>
                <div className="flex items-start justify-between gap-1">
                  <h4 className="truncate pr-1 text-[12px] font-semibold tracking-[-0.01em] text-white">
                    {note.title}
                  </h4>

                  <div className="flex shrink-0 items-center gap-0.5">
                    {onExpandNote && (
                      <Tooltip label="Pop out editor" side="top">
                        <button
                          type="button"
                          aria-label="Open full note editor"
                          onClick={(e) => {
                            e.stopPropagation();
                            onExpandNote(note.id);
                          }}
                          className="ni-press rounded-full p-1 text-white/35 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-white/12 hover:text-white"
                        >
                          <Maximize2 className="h-2.5 w-2.5" />
                        </button>
                      </Tooltip>
                    )}

                    <Tooltip label={note.pinned ? "Unpin" : "Pin"} side="top">
                      <button
                        type="button"
                        aria-label={note.pinned ? "Unpin note" : "Pin note"}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpsert({
                            id: note.id,
                            title: note.title,
                            body: note.body,
                            pinned: !note.pinned,
                          });
                        }}
                        className={`ni-press flex h-5 w-5 items-center justify-center rounded-full transition-opacity ${
                          note.pinned
                            ? "bg-black/60 text-white shadow-sm ring-1 ring-white/10"
                            : "text-white/30 opacity-0 group-hover:opacity-100 hover:bg-white/12 hover:text-white"
                        }`}
                      >
                        <Pin className="h-2.5 w-2.5" />
                      </button>
                    </Tooltip>

                    <Tooltip label="Delete" side="top">
                      <button
                        type="button"
                        aria-label="Delete note"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(note.id);
                        }}
                        className="ni-press rounded-full p-1 text-white/30 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-white/12 hover:text-[#ff7b72]"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </Tooltip>
                  </div>
                </div>

                {checklist ? (
                  <div className="mt-1.5 flex flex-col gap-1">
                    {checklist.items.slice(0, 3).map((item) => (
                      <button
                        key={item.lineIndex}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleChecklistLine(note, item.lineIndex);
                        }}
                        className="flex items-center gap-1.5 text-left text-[10.5px] text-white/78 hover:text-white"
                      >
                        <span
                          className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border transition-colors ${
                            item.checked
                              ? "border-white/80 bg-white/85 text-[#0a0a0a]"
                              : "border-white/38"
                          }`}
                        >
                          {item.checked && <Check className="h-2 w-2" />}
                        </span>
                        <span
                          className={`truncate ${
                            item.checked ? "line-through text-white/40" : ""
                          }`}
                        >
                          {item.text}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 line-clamp-3 text-[10.5px] leading-[1.38] text-white/55">
                    {note.body}
                  </p>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between gap-2">
                {checklist ? (
                  <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/14">
                    <div
                      className="h-full rounded-full bg-white/80 transition-all duration-200"
                      style={{
                        width: `${Math.round((checklist.done / checklist.total) * 100)}%`,
                      }}
                    />
                  </div>
                ) : null}
                <span className="shrink-0 text-[9.5px] text-white/38">
                  {formatRelativeTime(note.updatedAt)}
                </span>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="col-span-full flex items-center justify-center py-6 text-[11.5px] text-white/40">
            No notes yet — click + to jot something down.
          </div>
        )}
      </div>
    </div>
  );
}
