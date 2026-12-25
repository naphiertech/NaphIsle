"use client";

import React, { useRef, useState } from "react";
import {
  CheckIcon as Check,
  CopyIcon as Copy,
  DocumentTextIcon as FileText,
  FolderOpenIcon as FolderOpen,
  FolderSearchIcon as FolderSearch,
  MaximizeIcon as Maximize2,
  AddIcon as Plus,
  TrashBinTrashIcon as Trash2,
} from "@solar-icons/react/bold-duotone";
import type { PinnedFile } from "@naphisle/island-core";
import { formatFileSize } from "../time";
import { Tooltip } from "../Tooltip";

export interface FilesWidgetProps {
  files: PinnedFile[];
  onPickFiles: () => void;
  onRemoveFiles: (ids: string[]) => void;
  onClearFiles?: () => void;
  onStartNativeDrag?: (ids: string[]) => void;
  onOpenFile: (id: string) => void;
  onRevealFile?: (id: string) => void;
  onInspectImage?: (file: PinnedFile) => void;
  onCopyFiles: (ids: string[]) => void;
}

export function FilesWidget({
  files,
  onPickFiles,
  onRemoveFiles,
  onClearFiles,
  onStartNativeDrag,
  onOpenFile,
  onRevealFile,
  onInspectImage,
  onCopyFiles,
}: FilesWidgetProps) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const didNativeDragRef = useRef(false);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedIds = Array.from(selected).filter((id) =>
    files.some((f) => f.id === id)
  );

  const handleCopy = () => {
    const targets = selectedIds.length > 0 ? selectedIds : files.map((f) => f.id);
    if (targets.length === 0) return;
    onCopyFiles(targets);
    setCopiedFeedback(true);
    setTimeout(() => setCopiedFeedback(false), 1100);
  };

  const handleRemove = () => {
    if (selectedIds.length === 0) return;
    onRemoveFiles(selectedIds);
    setSelected(new Set());
  };

  const handleClear = () => {
    if (files.length === 0 || !onClearFiles) return;
    onClearFiles();
    setSelected(new Set());
  };

  const handleRowPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    fileId: string
  ) => {
    if (!onStartNativeDrag || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button")) return;

    const startX = e.clientX;
    const startY = e.clientY;
    didNativeDragRef.current = false;

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", cleanup);
      window.removeEventListener("pointercancel", cleanup);
    };

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (dx * dx + dy * dy >= 36) {
        didNativeDragRef.current = true;
        cleanup();
        const dragIds =
          selected.has(fileId) && selectedIds.length > 0 ? selectedIds : [fileId];
        onStartNativeDrag(dragIds);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", cleanup);
    window.addEventListener("pointercancel", cleanup);
  };

  return (
    <div className="flex h-full w-full flex-col gap-2 px-0.5 py-0.5">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11.5px] font-semibold text-white">Files</span>
          <span className="text-[10.5px] text-white/40">
            {selectedIds.length > 0
              ? `${selectedIds.length} selected`
              : `${files.length} pinned`}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {files.length > 0 && (
            <button
              type="button"
              onClick={handleCopy}
              className="ni-press flex items-center gap-1 rounded-md bg-white/[0.08] px-2 py-0.5 text-[10.5px] text-white/80 hover:bg-white/15 hover:text-white"
            >
              {copiedFeedback ? (
                <>
                  <Check className="h-3 w-3 text-[#5dd879]" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy
                </>
              )}
            </button>
          )}

          {selectedIds.length > 0 ? (
            <Tooltip label="Remove selected" side="bottom">
              <button
                type="button"
                aria-label="Unpin selected files"
                onClick={handleRemove}
                className="ni-press flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.08] text-white/65 hover:bg-[#b42318]/40 hover:text-[#ff7b72]"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </Tooltip>
          ) : (
            files.length > 0 &&
            onClearFiles && (
              <Tooltip label="Clear shelf" side="bottom">
                <button
                  type="button"
                  onClick={handleClear}
                  className="ni-press rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/55 hover:bg-[#b42318]/35 hover:text-[#ff7b72]"
                >
                  Clear
                </button>
              </Tooltip>
            )
          )}

          <Tooltip label="Pin files" side="bottom">
            <button
              type="button"
              aria-label="Pin files"
              onClick={onPickFiles}
              className="ni-press flex h-6 w-6 items-center justify-center rounded-md bg-white/[0.08] text-white/75 hover:bg-white/15 hover:text-white"
            >
              <Plus className="h-3 w-3" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* File Shelf List */}
      <div
        onWheel={(e) => e.stopPropagation()}
        className="ni-scroll flex flex-1 flex-col gap-1 overflow-y-auto pr-0.5"
      >
        {files.map((file) => {
          const isChecked = selected.has(file.id);
          const isFolder = file.extension === "folder";
          return (
            <div
              key={file.id}
              draggable={!onStartNativeDrag}
              onPointerDown={(e) => handleRowPointerDown(e, file.id)}
              onDragStart={(e) => {
                if (onStartNativeDrag) {
                  e.preventDefault();
                  return;
                }
                e.dataTransfer.setData("text/plain", file.path);
              }}
              onClick={() => {
                if (didNativeDragRef.current) {
                  didNativeDragRef.current = false;
                  return;
                }
                toggleSelect(file.id);
              }}
              title={
                onStartNativeDrag
                  ? "Click to select · Drag out to any app or folder"
                  : file.path
              }
              className={`group flex cursor-grab items-center gap-2 rounded-lg px-2 py-1.5 select-none active:cursor-grabbing transition-colors ${
                isChecked
                  ? "bg-white/14"
                  : "bg-white/[0.05] hover:bg-white/[0.09]"
              }`}
            >
              <span
                className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border ${
                  isChecked
                    ? "border-white bg-white text-[#0a0a0a]"
                    : "border-white/30"
                }`}
              >
                {isChecked && <Check className="h-2.5 w-2.5" />}
              </span>

              {file.isImage && file.thumbnailUrl ? (
                <button
                  type="button"
                  aria-label={`Preview ${file.name}`}
                  title="Click to preview full image"
                  onClick={(e) => {
                    e.stopPropagation();
                    onInspectImage?.(file);
                  }}
                  className="ni-press h-6 w-6 shrink-0 overflow-hidden rounded-md ring-1 ring-white/12"
                  style={{
                    background: file.thumbnailUrl.startsWith("linear-gradient")
                      ? file.thumbnailUrl
                      : `url(${file.thumbnailUrl}) center/cover no-repeat`,
                  }}
                />
              ) : isFolder ? (
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#6ea8fe]/16 text-[#6ea8fe]">
                  <FolderOpen className="h-3.5 w-3.5" />
                </div>
              ) : (
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/10 text-white/70">
                  <FileText className="h-3.5 w-3.5" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-medium text-white">
                  {file.name}
                </div>
                <div className="truncate text-[9.5px] text-white/40">
                  {isFolder
                    ? "FOLDER"
                    : `${file.extension.toUpperCase() || "FILE"} · ${formatFileSize(file.sizeBytes)}`}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                {file.isImage && onInspectImage && (
                  <Tooltip label="Preview image" side="top">
                    <button
                      type="button"
                      aria-label={`Preview ${file.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectImage(file);
                      }}
                      className="ni-press flex h-6 w-6 items-center justify-center rounded-md text-white/55 hover:bg-white/12 hover:text-white"
                    >
                      <Maximize2 className="h-3 w-3" />
                    </button>
                  </Tooltip>
                )}

                {onRevealFile && (
                  <Tooltip label="Show in Explorer" side="top">
                    <button
                      type="button"
                      aria-label={`Reveal ${file.name} in Explorer`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRevealFile(file.id);
                      }}
                      className="ni-press flex h-6 w-6 items-center justify-center rounded-md text-white/55 hover:bg-white/12 hover:text-white"
                    >
                      <FolderSearch className="h-3 w-3" />
                    </button>
                  </Tooltip>
                )}

                <Tooltip label="Open" side="top">
                  <button
                    type="button"
                    aria-label={`Open ${file.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenFile(file.id);
                    }}
                    className="ni-press flex h-6 w-6 items-center justify-center rounded-md text-white/55 hover:bg-white/12 hover:text-white"
                  >
                    <FolderOpen className="h-3 w-3" />
                  </button>
                </Tooltip>
              </div>
            </div>
          );
        })}

        {files.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/15 py-5 text-center">
            <span className="text-[11.5px] font-medium text-white/65">
              Drop files or folders onto the island
            </span>
            <span className="text-[10px] text-white/35">
              Hold here without copying, then drag out to any app.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
