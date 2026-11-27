import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AppProvider } from "./lib/context";
import "@fontsource-variable/instrument-sans";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/instrument-serif/400.css";
import "./styles.css";

try { document.documentElement.dataset.theme = localStorage.getItem("glucotrack.theme") || "dark"; } catch { /* ignore */ }

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppProvider><App /></AppProvider>
  </StrictMode>
);
