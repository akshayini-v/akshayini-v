import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AppProvider } from "./lib/context";
import "./styles.css";

try { document.documentElement.dataset.theme = localStorage.getItem("glucotrack.theme") || "dark"; } catch { /* ignore */ }

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppProvider><App /></AppProvider>
  </StrictMode>
);
