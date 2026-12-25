"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  InboxIcon as Inbox,
  SettingsIcon as Settings,
  TrashBinTrashIcon as Trash2,
  CloseIcon as X,
} from "@solar-icons/react/bold-duotone";
import type { InboxNotification } from "@naphisle/island-core";
import { formatRelativeTime } from "../time";
import { LIQUID_PILL_SPRING } from "../motion";
import { AppIcon } from "../AppIcon";
import { Tooltip } from "../Tooltip";

export interface InboxWidgetProps {
  notifications: InboxNotification[];
  onDismiss: (id: string) => void;
  onClear: () => void;
  onOpenApp: (id: string) => void;
  onOpenSettings: () => void;
}

export function InboxWidget({
  notifications,
  onDismiss,
  onClear,
  onOpenApp,
  onOpenSettings,
}: InboxWidgetProps) {
  const [selectedApp, setSelectedApp] = useState<string>("all");

  const apps = useMemo(() => {
    const map = new Map<
      string,
      { appName: string; unread: number; iconDataUrl: string | null }
    >();
    for (const n of notifications) {
      const entry = map.get(n.appKey) ?? {
        appName: n.appName,
        unread: 0,
        iconDataUrl: n.iconDataUrl ?? null,
      };
      if (!n.read) entry.unread += 1;
      if (!entry.iconDataUrl && n.iconDataUrl) {
        entry.iconDataUrl = n.iconDataUrl;
      }
      map.set(n.appKey, entry);
    }
    return Array.from(map.entries()).map(([key, val]) => ({
      key,
      label: val.appName,
      unread: val.unread,
      iconDataUrl: val.iconDataUrl,
    }));
  }, [notifications]);

  const totalUnread = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const visible = useMemo(
    () =>
      selectedApp === "all"
        ? notifications
        : notifications.filter((n) => n.appKey === selectedApp),
    [notifications, selectedApp]
  );

  return (
    <div className="flex h-full w-full flex-col gap-2 px-0.5 py-0.5">
      {/* Real App-Icon Tile Filter Bar (matching 3rd screenshot) */}
      <div className="flex items-center justify-between gap-2">
        <div
          onWheel={(e) => e.stopPropagation()}
          className="ni-scroll flex flex-1 items-center gap-1.5 overflow-x-auto pt-1.5 pr-1.5 pb-0.5"
        >
          {/* All Inbox Tile */}
          <Tooltip label="All apps" side="bottom">
            <button
              type="button"
              aria-label="All notifications"
              onClick={() => setSelectedApp("all")}
              className={`ni-press relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] transition-colors ${
                selectedApp === "all"
                  ? "bg-white text-[#0a0a0a] shadow-sm"
                  : "bg-white/[0.08] text-white/75 hover:bg-white/[0.14] hover:text-white"
              }`}
            >
              <Inbox className="h-4 w-4" />
              {totalUnread > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff453a] px-1 text-[9.5px] font-bold leading-none text-white shadow">
                  {totalUnread > 9 ? "9+" : totalUnread}
                </span>
              )}
            </button>
          </Tooltip>

          {/* Per-App Real Icon Tiles */}
          {apps.map((app) => {
            const active = selectedApp === app.key;
            return (
              <Tooltip key={app.key} label={app.label} side="bottom">
                <button
                  type="button"
                  aria-label={`Filter by ${app.label}`}
                  onClick={() => setSelectedApp(app.key)}
                  className={`ni-press relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] transition-all ${
                    active
                      ? "bg-white/[0.18] ring-1.5 ring-white/80"
                      : "bg-white/[0.07] hover:bg-white/[0.13]"
                  }`}
                >
                  <AppIcon
                    appKey={app.key}
                    appName={app.label}
                    iconDataUrl={app.iconDataUrl}
                    size={20}
                  />
                  {app.unread > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff453a] px-1 text-[9.5px] font-bold leading-none text-white shadow">
                      {app.unread > 9 ? "9+" : app.unread}
                    </span>
                  )}
                </button>
              </Tooltip>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <Tooltip label="Clear all" side="bottom">
            <button
              type="button"
              aria-label="Clear history"
              onClick={onClear}
              className="ni-press flex h-7 w-7 items-center justify-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white/90"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip label="Notification settings" side="bottom">
            <button
              type="button"
              aria-label="Notification settings"
              onClick={onOpenSettings}
              className="ni-press flex h-7 w-7 items-center justify-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white/90"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Scrollable notifications */}
      <div
        onWheel={(e) => e.stopPropagation()}
        className="ni-scroll flex flex-1 flex-col gap-1 overflow-y-auto pr-0.5"
      >
        <AnimatePresence initial={false}>
          {visible.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={LIQUID_PILL_SPRING}
              onClick={() => onOpenApp(item.id)}
              className="group flex cursor-pointer items-center gap-2.5 rounded-lg bg-white/[0.045] px-2.5 py-1.5 transition-colors hover:bg-white/[0.09]"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-white/[0.07]">
                <AppIcon
                  appKey={item.appKey}
                  appName={item.appName}
                  iconDataUrl={item.iconDataUrl}
                  size={18}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 truncate text-[11.5px] font-semibold text-white">
                    {!item.read && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff453a]" />
                    )}
                    {item.title}
                  </span>
                  <span className="shrink-0 text-[10px] text-white/35">
                    {formatRelativeTime(item.timestamp)}
                  </span>
                </div>
                <p className="truncate text-[10.5px] text-white/55">{item.body}</p>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss(item.id);
                }}
                className="ni-press flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white/30 opacity-0 group-hover:opacity-100 hover:bg-white/12 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>

        {visible.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-0.5 text-center">
            <span className="text-[11.5px] font-medium text-white/48">
              All caught up
            </span>
            <span className="text-[10px] text-white/30">
              Local alerts &amp; Windows notifications appear here.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
