import React from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import { WindowErrorBoundary } from "../WindowErrorBoundary";
import { PreviewApp } from "./PreviewApp";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <WindowErrorBoundary title="NaphIsle Preview">
      <PreviewApp />
    </WindowErrorBoundary>
  </React.StrictMode>
);
