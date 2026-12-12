import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { followKeyboard } from "./lib/keyboard";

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
// iOS bug: some home-screen apps get a viewport a status bar shorter than the screen. Nothing can paint below it
// (the home indicator sits in that dead strip), so drop the bottom inset there: html.ios-short → --safe-b: 0.
const root = document.getElementById("root")!;
const framed = window.matchMedia("(min-width: 768px) and (hover: hover)");
const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const html = document.documentElement;
const setAppHeight = () => {
  const screenH = window.innerWidth > window.innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
  // Home-screen app: html exactly screen-tall makes iOS give the page the whole screen (WebKit 301108). Exact px, not 100vh:
  // iOS 26's 100vh is taller than the screen and the page scrolled. The ResizeObserver below re-measures once iOS grows the viewport.
  const typing = html.classList.contains("kb-open"); // the keyboard, not the screen, changed size
  if (standalone && !framed.matches && !typing) { html.style.height = `${screenH}px`; window.scrollTo(0, 0); }
  if (!typing) html.classList.toggle("ios-short", standalone && screenH - window.innerHeight > 20);
  if (framed.matches) root.style.removeProperty("--app-h");
  else root.style.setProperty("--app-h", `${root.clientHeight - parseFloat(getComputedStyle(root).paddingTop)}px`);
};
setAppHeight();
window.addEventListener("resize", setAppHeight);
// iOS cold launch: #root can be measured before the window has its final size, with no resize event after
// (splash filled only the top part). Re-measure whenever #root itself changes size.
new ResizeObserver(setAppHeight).observe(root);
framed.addEventListener("change", setAppHeight);
if (!framed.matches) followKeyboard(root, setAppHeight);

createRoot(root).render(<div id="app-scroll"><App /></div>);
