import React from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import { WindowErrorBoundary } from "../WindowErrorBoundary";
import { SettingsApp } from "./SettingsApp";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <WindowErrorBoundary title="NaphIsle Settings">
      <SettingsApp />
    </WindowErrorBoundary>
  </React.StrictMode>
);
