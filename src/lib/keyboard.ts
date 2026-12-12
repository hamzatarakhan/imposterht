/**
 * iOS draws the keyboard over the page without resizing it, so anything in the lower half of our pinned shell
 * couldn't be reached. While the keyboard is up, the shell (and popups) shrink to the part still visible
 * (see html.kb-open in index.css) and the field being typed in is scrolled to its middle.
 */
const FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=file]), textarea, [contenteditable=true]';
const KEYBOARD_MIN = 120; // px; smaller changes are the browser's own bars

/** `measure` re-reads the shell height right after it changes, so the scroll below lands in the final layout. */
export function followKeyboard(root: HTMLElement, measure: () => void) {
  const vv = window.visualViewport;
  if (!vv) return;
  const html = document.documentElement;
  let full = root.clientHeight; // the shell's height with no keyboard
  let width = window.innerWidth;
  let shown = 0; // visible height with the keyboard up, 0 = no keyboard

  const field = () => (document.activeElement?.matches(FIELD) ? document.activeElement : null);
  const center = () => field()?.scrollIntoView({ block: 'center' });
  const reveal = () => { center(); requestAnimationFrame(center); }; // again after iOS does its own scrolling

  const close = () => {
    if (!shown) return;
    shown = 0;
    html.classList.remove('kb-open');
    measure();
    window.scrollTo(0, 0); // iOS leaves the page panned
  };
  const update = () => {
    if (window.innerWidth !== width) { width = window.innerWidth; close(); full = root.clientHeight; return; } // rotated
    if (!shown && !field()) full = root.clientHeight;
    if (full - vv.height < KEYBOARD_MIN || (!shown && !field())) { close(); return; }
    html.style.setProperty('--vv-top', `${vv.offsetTop}px`);
    html.style.setProperty('--vv-h', `${vv.height}px`);
    html.classList.add('kb-open');
    if (shown !== vv.height) { shown = vv.height; measure(); reveal(); }
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  document.addEventListener('focusin', () => { if (shown) reveal(); else full = Math.max(full, root.clientHeight); });
}
