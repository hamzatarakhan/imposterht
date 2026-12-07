import { useLayoutEffect, useRef } from "react";

// Like a native screen: never scroll. If the page is taller than this phone's screen, shrink it just enough to fit.
export function useFitScreen<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = ref.current;
      const box = document.getElementById("app-scroll");
      if (!el || !box) return;
      el.style.zoom = "1";
      el.style.minHeight = "0";
      const need = el.scrollHeight;
      const avail = box.clientHeight;
      const z = need > avail ? Math.max(0.75, (avail - 2) / need) : 1;
      el.style.zoom = String(z);
      el.style.minHeight = `${Math.floor((avail - 1) / z)}px`; // -1px: rounding must never leave a scroll
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return ref;
}
