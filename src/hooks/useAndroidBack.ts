import { useEffect, useRef } from 'react';

const STEPS = 15; // ponytail: presses in a row without a tap before back leaves the app; every tap refills them
const left = (): number => window.history.state?.back ?? 0;

const RADIX = '[data-state="open"]:is([role="dialog"],[role="alertdialog"],[role="menu"])';
/** Our own popups, the top one first. */
const popups = () => [...document.querySelectorAll<HTMLElement>('.fixed.inset-0:not([data-state])')]
  .sort((a, b) => Number(getComputedStyle(b).zIndex) - Number(getComputedStyle(a).zIndex));
const lastBack = (el: ParentNode) => [...el.querySelectorAll<HTMLElement>('[data-back]')].pop();

/** One step back: closes what's on top, or presses the screen's own back button (data-back marks the ones without an arrow). */
function pressBack() {
  if (document.querySelector(RADIX)) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    return;
  }
  const [top] = popups();
  if (top) { (lastBack(top) ?? top).click(); return; }
  (document.querySelector('.lucide-arrow-right')?.closest('button') ?? lastBack(document))?.click();
}

/**
 * Android's back button does what the app's back button does; on the main page with nothing open it leaves the app.
 * Chrome skips history entries added without a tap, so they're added on taps, several at once, and never on back itself.
 */
export function useAndroidBack(onMain: boolean) {
  const main = useRef(onMain);
  main.current = onMain;
  const sync = useRef<() => void>(() => {});

  useEffect(() => {
    if (!/Android/i.test(navigator.userAgent)) return;
    let tapped = false;
    let dropping = false;
    sync.current = () => {
      if (dropping) return;
      if (main.current && !document.querySelector(RADIX) && !popups().length) {
        if (left()) { dropping = true; window.history.go(-left()); }
      } else if (tapped) {
        for (let n = left() + 1; n <= STEPS; n++) window.history.pushState({ ...window.history.state, back: n }, '');
      }
    };
    const later = () => setTimeout(() => sync.current(), 250); // after the tap has changed the screen
    const onTap = () => { tapped = true; later(); };
    const onPop = () => {
      if (dropping) { dropping = false; later(); return; }
      tapped = false;
      pressBack();
      later();
    };
    // a real tap only: pressBack() clicks too
    const onClick = (e: MouseEvent) => { if (e.isTrusted) onTap(); };
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPop);
    later();
    return () => {
      sync.current = () => {};
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPop);
    };
  }, []);

  useEffect(() => { const t = setTimeout(() => sync.current(), 250); return () => clearTimeout(t); }, [onMain]);
}
