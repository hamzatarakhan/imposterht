import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Register service worker for PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('SW registered:', registration.scope);
      })
      .catch((error) => {
        console.log('SW registration failed:', error);
      });
  });
}

// Phone: --app-h = the screen's real height under the status bar (see #root in index.css). Desktop frame keeps its CSS value.
const root = document.getElementById("root")!;
const framed = window.matchMedia("(min-width: 768px) and (hover: hover)");
const setAppHeight = () => {
  if (framed.matches) root.style.removeProperty("--app-h");
  else root.style.setProperty("--app-h", `${root.clientHeight - parseFloat(getComputedStyle(root).paddingTop)}px`);
};
setAppHeight();
window.addEventListener("resize", setAppHeight);
framed.addEventListener("change", setAppHeight);

createRoot(root).render(<div id="app-scroll"><App /></div>);
