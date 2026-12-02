import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConnectedDesk } from "./ConnectedDesk.js";
import { PreviewDesk } from "./PreviewDesk.js";
import "./styles.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root");
}

const standalone = window.parent === window;

createRoot(root).render(
  <StrictMode>{standalone ? <PreviewDesk /> : <ConnectedDesk />}</StrictMode>,
);
