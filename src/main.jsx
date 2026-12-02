import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(<App />);

// Offline support when installed as a web app (skipped inside the native APK).
if ("serviceWorker" in navigator && location.protocol.startsWith("http") && location.hostname !== "localhost") {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
