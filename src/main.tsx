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
// iOS bug: some home-screen apps get a viewport a status bar shorter than the screen. Nothing can paint below it
// (the home indicator sits in that dead strip), so drop the bottom inset there: html.ios-short → --safe-b: 0.
const root = document.getElementById("root")!;
const framed = window.matchMedia("(min-width: 768px) and (hover: hover)");
const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const html = document.documentElement;
const setAppHeight = () => {
  const screenH = window.innerWidth > window.innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
  // Home-screen app: html exactly screen-tall makes iOS give the page the whole screen (see index.css). Exact px, not 100vh:
  // iOS 26's 100vh is taller than the screen and the page scrolled. Set before measuring, iOS grows the viewport after.
  if (standalone && !framed.matches) { html.style.height = `${screenH}px`; window.scrollTo(0, 0); }
  html.classList.toggle("ios-short", standalone && screenH - window.innerHeight > 20);
  if (framed.matches) root.style.removeProperty("--app-h");
  else root.style.setProperty("--app-h", `${root.clientHeight - parseFloat(getComputedStyle(root).paddingTop)}px`);
};
setAppHeight();
window.addEventListener("resize", setAppHeight);

// TEMP (remove after the iOS bottom-gap fix is confirmed): numbers from the real phone, home-screen app only. Tap to hide.
if (standalone && !framed.matches) {
  const d = document.createElement("div");
  d.style.cssText = "position:fixed;left:8px;right:8px;top:calc(env(safe-area-inset-top) + 64px);z-index:9999;font:11px/1.4 monospace;direction:ltr;color:#0f0;background:rgba(0,0,0,.8);padding:6px;border-radius:8px;white-space:pre-wrap";
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;height:100vh;width:0;visibility:hidden";
  const sa = document.createElement("div");
  sa.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)";
  document.body.append(probe, sa, d);
  const show = () => {
    const r = root.getBoundingClientRect(), cs = getComputedStyle(sa);
    d.textContent = `screen ${screen.width}x${screen.height}  inner ${innerWidth}x${innerHeight}  vv ${Math.round(visualViewport?.height ?? 0)}
100vh ${probe.offsetHeight}  html ${html.clientHeight}/${html.scrollHeight}  body ${document.body.clientHeight}
root top ${Math.round(r.top)} bottom ${Math.round(r.bottom)}  scrollY ${scrollY}
safe top ${cs.paddingTop} bottom ${cs.paddingBottom}  short ${html.classList.contains("ios-short")}  v1`;
  };
  show();
  addEventListener("resize", show);
  setTimeout(show, 1500);
  d.onclick = () => d.remove();
}
framed.addEventListener("change", setAppHeight);

createRoot(root).render(<div id="app-scroll"><App /></div>);
