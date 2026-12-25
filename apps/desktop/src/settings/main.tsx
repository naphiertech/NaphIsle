import React from "react";
import ReactDOM from "react-dom/client";
import { MotionConfig } from "framer-motion";
import "../styles.css";
import { WindowErrorBoundary } from "../WindowErrorBoundary";
import { SettingsApp } from "./SettingsApp";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <WindowErrorBoundary title="NaphIsle Settings">
        <SettingsApp />
      </WindowErrorBoundary>
    </MotionConfig>
  </React.StrictMode>
);
