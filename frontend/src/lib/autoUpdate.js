// Keeps open tabs on the latest version of the site.
// After a new build is copied to the server, the page reloads itself at a safe moment:
// on the next page change, or when the tab comes back into focus with no popup open
// and nothing being typed. No "please refresh" messages for staff or customers.
const current = () => {
  const s = document.querySelector('script[type="module"][src*="/static/index-"]');
  return s ? s.getAttribute('src') : '';
};
const loaded = current();
let stale = false;
let checking = false;
let last = 0;

async function check() {
  if (!loaded || stale || checking || document.hidden || Date.now() - last < 20000) return stale;
  checking = true; last = Date.now();
  try {
    const html = await fetch('/', { cache: 'no-store', credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : ''));
    const m = html.match(/src="([^"]*\/static\/index-[^"]+\.js)"/);
    if (m && m[1] !== loaded) stale = true;
  } catch { /* offline — try again later */ }
  checking = false;
  return stale;
}

const busy = () => {
  if (document.querySelector('[role="dialog"], .modal, dialog[open]')) return true;
  const a = document.activeElement;
  return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable));
};

export async function reloadIfStale() {
  if (await check()) window.location.reload();
}

export function startAutoUpdate() {
  if (!loaded) return; // dev server: nothing to compare
  setInterval(check, 60000);
  const onBack = async () => { if (!document.hidden && (await check()) && !busy()) window.location.reload(); };
  document.addEventListener('visibilitychange', onBack);
  window.addEventListener('focus', onBack);
}
