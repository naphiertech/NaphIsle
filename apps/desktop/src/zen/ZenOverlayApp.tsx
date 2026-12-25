import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { motion } from "framer-motion";

interface ZenOverlayPayload {
  active: boolean;
  opacity: number;
  tintColor: string;
}

export function ZenOverlayApp() {
  const [payload, setPayload] = useState<ZenOverlayPayload>({
    active: false,
    opacity: 0.45,
    tintColor: "#090b10",
  });

  useEffect(() => {
    invoke<ZenOverlayPayload>("get_zen_overlay_state")
      .then(setPayload)
      .catch(() => {});
    const p = listen<ZenOverlayPayload>("naphisle:zen-overlay", (e) => {
      setPayload(e.payload);
    });
    return () => {
      p.then((fn) => fn()).catch(() => {});
    };
  }, []);

  return (
    <motion.div
      initial={false}
      animate={{ opacity: payload.active ? payload.opacity : 0 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none fixed inset-0 h-screen w-screen"
      style={{ backgroundColor: payload.tintColor }}
    />
  );
}
