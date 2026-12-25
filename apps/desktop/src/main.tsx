import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { MotionConfig, motion } from "framer-motion";
import type { AutoHideState, NaphIsleSettings, WidgetId } from "@naphisle/island-core";
import { DEFAULT_SETTINGS } from "@naphisle/island-core";
import {
  IslandShell,
  LIQUID_ISLAND_SPRING,
  crispTransformTemplate,
} from "@naphisle/island-ui";
import { TauriIslandAdapter } from "./tauri-adapter";
import "./styles.css";

function DesktopIslandApp() {
  const adapter = useMemo(() => new TauriIslandAdapter(), []);
  const [expanded, setExpanded] = useState(false);
  const [activeWidget, setActiveWidget] = useState<WidgetId>("clock");
  const [settings, setSettings] = useState<NaphIsleSettings>(DEFAULT_SETTINGS);
  const [hideState, setHideState] = useState<AutoHideState>({
    mode: "visible",
    focusAssistQuiet: false,
  });
  const [edgeRevealed, setEdgeRevealed] = useState(false);
  const [eventPeeking, setEventPeeking] = useState(false);
  const [osFileDragActive, setOsFileDragActive] = useState(false);
  const prevHideModeRef = useRef<AutoHideState["mode"]>("visible");
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(
    null
  );

  const setMenu = (pos: { x: number; y: number } | null) => {
    setContextMenu(pos);
    invoke("set_context_menu_open", { open: pos !== null }).catch(() => {});
  };

  useEffect(() => {
    adapter.getSettings().then(setSettings).catch(() => {});
    const unsub = adapter.subscribe((evt) => {
      if (evt.type === "settings") setSettings(evt.payload);
      if (evt.type === "hide-state") {
        const prevMode = prevHideModeRef.current;
        prevHideModeRef.current = evt.payload.mode;
        setHideState(evt.payload);
        if (evt.payload.mode !== prevMode && evt.payload.mode !== "visible") {
          setSettings((cur) => {
            const shouldHide =
              (evt.payload.mode === "maximized" && cur.hideOnMaximized) ||
              (evt.payload.mode === "fullscreen" && cur.hideOnFullscreen);
            if (shouldHide) {
              setExpanded(false);
              setEdgeRevealed(false);
            }
            return cur;
          });
        }
      }
      if (evt.type === "file-drag") {
        setOsFileDragActive(evt.payload.active);
      }
      if (evt.type === "agents" && evt.payload.activePrompt) {
        setActiveWidget("coding-agents");
        setExpanded(true);
      }
      if (evt.type === "toggle-expand-hotkey") {
        setExpanded((prev) => !prev);
      }
    });

    const unlistenEdge = listen<boolean>("naphisle:edge-revealed", (e) => {
      setEdgeRevealed(e.payload);
    });

    const unlistenDrop = listen<{ paths?: string[] }>("tauri://drag-drop", (e) => {
      const paths = e.payload?.paths;
      if (paths && paths.length > 0) {
        adapter.addPinnedFiles(paths).catch(() => {});
        setActiveWidget("files");
        setExpanded(true);
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExpanded(false);
        setMenu(null);
      }
    };
    const onBlur = () => {
      setExpanded(false);
      setMenu(null);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", onBlur);

    return () => {
      unsub();
      unlistenEdge.then((fn) => fn()).catch(() => {});
      unlistenDrop.then((fn) => fn()).catch(() => {});
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", onBlur);
    };
  }, [adapter]);

  const isAutoHidden =
    (hideState.mode === "maximized" && settings.hideOnMaximized) ||
    (hideState.mode === "fullscreen" && settings.hideOnFullscreen);

  const hiddenByAutoHide =
    isAutoHidden && !edgeRevealed && !eventPeeking && !osFileDragActive && !expanded;

  const isFloating = settings.shape === "floating";
  const alignmentClass =
    settings.edge === "bottom"
      ? `items-end justify-center ${isFloating ? "pb-2" : "pb-0"}`
      : settings.edge === "left"
        ? `items-center justify-start ${isFloating ? "pl-2" : "pl-0"}`
        : settings.edge === "right"
          ? `items-center justify-end ${isFloating ? "pr-2" : "pr-0"}`
          : `items-start justify-center ${isFloating ? "pt-2" : "pt-0"}`;

  const hiddenOffset =
    settings.edge === "bottom"
      ? { x: 0, y: 46 }
      : settings.edge === "left"
        ? { x: -46, y: 0 }
        : settings.edge === "right"
          ? { x: 46, y: 0 }
          : { x: 0, y: -46 };

  return (
    <div
      className={`relative flex h-screen w-screen bg-transparent ${alignmentClass}`}
      onClick={(e) => {
        setMenu(null);
        if (e.target === e.currentTarget && expanded) {
          setExpanded(false);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu({ x: e.clientX, y: e.clientY });
      }}
    >
      <motion.div
        className="flex"
        initial={false}
        animate={{
          x: hiddenByAutoHide ? hiddenOffset.x : 0,
          y: hiddenByAutoHide ? hiddenOffset.y : 0,
          opacity: hiddenByAutoHide ? 0 : 1,
        }}
        transition={LIQUID_ISLAND_SPRING}
        transformTemplate={crispTransformTemplate}
        style={{
          pointerEvents: hiddenByAutoHide ? "none" : "auto",
        }}
      >
        <IslandShell
          adapter={adapter}
          expanded={expanded}
          onExpandedChange={setExpanded}
          activeWidget={activeWidget}
          onActiveWidgetChange={setActiveWidget}
          onOpenSettings={() => adapter.openSettingsWindow()}
          hideState={hideState}
          isHidden={hiddenByAutoHide}
          onEventPeekChange={setEventPeeking}
        />
      </motion.div>

      {/* Right-click quick context menu */}
      {contextMenu && (
        <div
          className="fixed z-50 w-44 rounded-xl border border-white/12 bg-[#141416]/96 p-1 text-[12px] text-white shadow-2xl"
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 185),
            top: Math.min(contextMenu.y, window.innerHeight - 140),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              setExpanded((prev) => !prev);
            }}
            className="flex w-full rounded-lg px-2.5 py-1.5 text-left text-white/85 hover:bg-white/10"
          >
            {expanded ? "Collapse island" : "Expand island"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              invoke("hide_island_temporarily").catch(() => {});
            }}
            className="flex w-full rounded-lg px-2.5 py-1.5 text-left text-white/85 hover:bg-white/10"
          >
            Hide for now
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              adapter.openSettingsWindow().catch(() => {});
            }}
            className="flex w-full rounded-lg px-2.5 py-1.5 text-left text-white/85 hover:bg-white/10"
          >
            Settings
          </button>
          <div className="my-1 border-t border-white/10" />
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              invoke("quit_app").catch(() => {});
            }}
            className="flex w-full rounded-lg px-2.5 py-1.5 text-left text-[#ff7b72] hover:bg-white/10"
          >
            Quit NaphIsle
          </button>
        </div>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <DesktopIslandApp />
    </MotionConfig>
  </React.StrictMode>
);
