"use client";

import React, { useMemo, useState } from "react";
import {
  CheckIcon as Check,
  CopyIcon as Copy,
  DocumentTextIcon as FileText,
  GalleryIcon as ImageIcon,
  LinkMinimalisticIcon as Link2,
  MaximizeIcon as Maximize2,
  PauseIcon as Pause,
  PenIcon as Pencil,
  PinIcon as Pin,
  PlayIcon as Play,
  MagnifierIcon as Search,
  SettingsIcon as Settings,
  TrashBinTrashIcon as Trash2,
} from "@solar-icons/react/bold-duotone";
import type { ClipboardItem } from "@naphisle/island-core";
import { formatRelativeTime } from "../time";
import { Tooltip } from "../Tooltip";

export interface ClipboardWidgetProps {
  items: ClipboardItem[];
  paused: boolean;
  onCopy: (id: string) => void;
  onInspectImage: (item: ClipboardItem) => void;
  onEditText: (item: ClipboardItem) => void;
  onTogglePin: (id: string) => void;
  onDelete: (id: string) => void;
  onClear: (keepPinned: boolean) => void;
  onSetPaused: (paused: boolean) => void;
  onOpenSettings: () => void;
}

export function ClipboardWidget({
  items,
  paused,
  onCopy,
  onInspectImage,
  onEditText,
  onTogglePin,
  onDelete,
  onClear,
  onSetPaused,
  onOpenSettings,
}: ClipboardWidgetProps) {
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...items]
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.timestamp - a.timestamp)
      .filter(
        (item) =>
          !q ||
          item.text.toLowerCase().includes(q) ||
          (item.fileName ?? "").toLowerCase().includes(q) ||
          item.kind.toLowerCase().includes(q)
      );
  }, [items, query]);

  const handleCopy = (id: string) => {
    onCopy(id);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((cur) => (cur === id ? null : cur));
    }, 1100);
  };

  return (
    <div className="flex h-full w-full flex-col gap-2 px-0.5 py-0.5">
      {/* Top toolbar */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3 w-3 -translate-y-1/2 text-white/35" />
          <input
            type="text"
            aria-label="Search clipboard history"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={paused ? "History paused..." : "Search text, links, screenshots"}
            className="h-7 w-full rounded-lg bg-white/[0.07] pl-7 pr-2.5 text-[11.5px] text-white placeholder:text-white/38 focus:outline-none focus:ring-1 focus:ring-white/25"
          />
        </div>

        <Tooltip label={paused ? "Resume capture" : "Pause capture"} side="bottom">
          <button
            type="button"
            aria-label={paused ? "Resume history" : "Pause history"}
            onClick={() => onSetPaused(!paused)}
            className={`ni-press flex h-7 w-7 items-center justify-center rounded-lg ${
              paused
                ? "bg-[#ffb340]/20 text-[#ffb340]"
                : "bg-white/[0.06] text-white/55 hover:bg-white/12 hover:text-white"
            }`}
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          </button>
        </Tooltip>

        <Tooltip label="Clear unpinned" side="bottom">
          <button
            type="button"
            aria-label="Clear history, keeping pins"
            onClick={() => onClear(true)}
            className="ni-press flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-white/55 hover:bg-white/12 hover:text-white"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </Tooltip>

        <Tooltip label="Clipboard settings" side="bottom">
          <button
            type="button"
            aria-label="Clipboard settings"
            onClick={onOpenSettings}
            className="ni-press flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-white/55 hover:bg-white/12 hover:text-white"
          >
            <Settings className="h-3 w-3" />
          </button>
        </Tooltip>
      </div>

      {/* 3-column mixed card grid */}
      <div
        onWheel={(e) => e.stopPropagation()}
        className="ni-scroll grid flex-1 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5"
      >
        {filtered.map((item) => {
          const isCopied = copiedId === item.id;
          const isImage = item.kind === "image";
          const isEditable = item.kind === "text" || item.kind === "link";

          return (
            <div
              key={item.id}
              onClick={() => {
                if (isImage) {
                  onInspectImage(item);
                } else {
                  handleCopy(item.id);
                }
              }}
              onDoubleClick={(e) => {
                if (isEditable) {
                  e.stopPropagation();
                  onEditText(item);
                }
              }}
              title={
                isImage
                  ? "Click to view full screenshot"
                  : isEditable
                    ? "Click to copy · Double-click or pencil to edit"
                    : "Click to copy file"
              }
              className="group relative flex min-h-[68px] cursor-pointer flex-col justify-between overflow-hidden rounded-xl bg-white/[0.065] p-2 ring-1 ring-white/[0.05] transition-colors hover:bg-white/[0.11]"
            >
              {isImage && item.previewUrl ? (
                <>
                  <div
                    className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.04]"
                    style={{
                      background: item.previewUrl.startsWith("linear-gradient")
                        ? item.previewUrl
                        : `url(${item.previewUrl}) center/cover no-repeat`,
                    }}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/30" />
                </>
              ) : null}

              <div className="relative z-10 flex items-start justify-between gap-1">
                <div className="min-w-0 flex-1">
                  {item.kind === "link" && (
                    <div className="flex items-center gap-1 text-[11px] font-medium text-[#6ea8fe]">
                      <Link2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {item.text.replace(/^https?:\/\//, "")}
                      </span>
                    </div>
                  )}
                  {item.kind === "file" && (
                    <div className="flex items-center gap-1 text-[11px] font-medium text-white">
                      <FileText className="h-3 w-3 shrink-0 text-white/60" />
                      <span className="truncate">{item.fileName ?? item.text}</span>
                    </div>
                  )}
                  {item.kind === "image" && (
                    <span className="inline-flex items-center gap-1 rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-medium text-white/90 backdrop-blur-sm">
                      <ImageIcon className="h-2.5 w-2.5" />
                      View
                    </span>
                  )}
                  {item.kind === "text" && (
                    <p className="line-clamp-2 text-[10.5px] leading-[1.32] text-white/82">
                      {item.text}
                    </p>
                  )}
                </div>

                {/* Hover action cluster */}
                <div className="flex shrink-0 items-center gap-0.5 rounded-md bg-black/35 px-0.5 py-0.5 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                  {isImage ? (
                    <Tooltip label="Copy image" side="top">
                      <button
                        type="button"
                        aria-label="Copy image to clipboard"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopy(item.id);
                        }}
                        className="ni-press rounded p-0.5 text-white/75 hover:text-white"
                      >
                        <Copy className="h-2.5 w-2.5" />
                      </button>
                    </Tooltip>
                  ) : isEditable ? (
                    <Tooltip label="Edit text" side="top">
                      <button
                        type="button"
                        aria-label="Edit clipboard text"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditText(item);
                        }}
                        className="ni-press rounded p-0.5 text-white/75 hover:text-white"
                      >
                        <Pencil className="h-2.5 w-2.5" />
                      </button>
                    </Tooltip>
                  ) : null}

                  <Tooltip label={item.pinned ? "Unpin" : "Pin"} side="top">
                    <button
                      type="button"
                      aria-label={item.pinned ? "Unpin item" : "Pin item"}
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePin(item.id);
                      }}
                      className={`ni-press rounded p-0.5 ${
                        item.pinned ? "text-white" : "text-white/65 hover:text-white"
                      }`}
                    >
                      <Pin className="h-2.5 w-2.5" />
                    </button>
                  </Tooltip>
                  <Tooltip label="Delete" side="top">
                    <button
                      type="button"
                      aria-label="Delete clipboard item"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(item.id);
                      }}
                      className="ni-press rounded p-0.5 text-white/65 hover:text-[#ff7b72]"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  </Tooltip>
                </div>
              </div>

              {/* Persistent pin badge when pinned and not hovered */}
              {item.pinned && (
                <span className="pointer-events-none absolute top-1.5 right-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-black/60 text-white group-hover:opacity-0">
                  <Pin className="h-2.5 w-2.5" />
                </span>
              )}

              <div className="relative z-10 mt-1.5 flex items-center justify-between gap-1">
                <span className="truncate rounded bg-black/50 px-1.5 py-0.5 text-[9px] text-white/75 backdrop-blur-sm">
                  {isCopied ? (
                    <span className="inline-flex items-center gap-0.5 text-[#5dd879]">
                      <Check className="h-2.5 w-2.5" /> Copied
                    </span>
                  ) : (
                    formatRelativeTime(item.timestamp)
                  )}
                </span>

                {isImage && (
                  <span className="flex h-4 w-4 items-center justify-center rounded bg-black/50 text-white/75 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                    <Maximize2 className="h-2.5 w-2.5" />
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="col-span-full flex items-center justify-center py-6 text-[11.5px] text-white/40">
            Clipboard history is empty.
          </div>
        )}
      </div>
    </div>
  );
}
