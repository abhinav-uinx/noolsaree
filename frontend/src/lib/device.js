// Reads the visitor's device and exposes it to CSS, so every page can adapt:
//   <html data-device="phone|tablet|desktop" data-pointer="touch|mouse" data-os="ios|android|other"
//         data-orient="portrait|landscape" data-standalone="yes|no">
//   --vh   : 1% of the real visible height (fixes the 100vh jump under mobile browser bars)
//   --kb   : height of the on-screen keyboard when it is open (0 otherwise)
// Safe areas (notches, home bars) come from env(safe-area-inset-*) in the CSS.
const root = document.documentElement;
const ua = navigator.userAgent || '';
const os = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(ua) ? 'android' : 'other';

function apply() {
  const w = Math.min(window.innerWidth, (window.screen && window.screen.width) || window.innerWidth);
  const h = window.innerHeight;
  const vv = window.visualViewport;
  const device = window.innerWidth < 640 ? 'phone' : window.innerWidth < 1024 ? 'tablet' : 'desktop';
  const touch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  root.dataset.device = device;
  root.dataset.pointer = touch ? 'touch' : 'mouse';
  root.dataset.os = os;
  root.dataset.orient = window.innerWidth > h ? 'landscape' : 'portrait';
  root.dataset.standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'yes' : 'no';
  root.style.setProperty('--vh', `${h * 0.01}px`);
  root.style.setProperty('--screen-w', `${w}px`);
  const kb = vv ? Math.max(0, h - vv.height - vv.offsetTop) : 0;
  root.style.setProperty('--kb', `${kb > 80 ? Math.round(kb) : 0}px`);
  root.classList.toggle('kb-open', kb > 80);
}

let raf = 0;
const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(apply); };
apply();
window.addEventListener('resize', later);
window.addEventListener('orientationchange', () => setTimeout(apply, 250));
if (window.visualViewport) window.visualViewport.addEventListener('resize', later);

export const isPhone = () => root.dataset.device === 'phone';
