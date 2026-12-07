/* Calls to the Python backend's admin API.
   The session lives in an HttpOnly cookie (JavaScript can't read it); every change
   also sends the CSRF token the server bound to that session. */
function csrf() {
  const m = document.cookie.match(/(?:^|;\s*)(?:__Host-)?ns_csrf=([^;]+)/);   // __Host- prefix on https
  return m ? decodeURIComponent(m[1]) : '';
}

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  if (method !== 'GET') headers['X-CSRF-Token'] = csrf();
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), form ? 120000 : 45000); // never leave a button stuck on “Saving…”
    try { res = await fetch(path, { method, headers, body: payload, credentials: 'same-origin', signal: ctl.signal }); }
    finally { clearTimeout(timer); }
  } catch (e) {
    throw new ApiError(0, e && e.name === 'AbortError' ? 'The server took too long to answer. Please try again.' : 'Can’t reach the server right now. Please try again in a moment.');
  }
  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await res.json() : null;
  if (!res.ok) {
    let msg = data && data.detail;
    if (Array.isArray(msg)) msg = msg.map((d) => `${(d.loc || []).slice(-1)[0] || ''}: ${d.msg}`).join('; ');
    if (res.status === 401 && path.startsWith('/api/admin') && !location.pathname.startsWith('/admin/login')) {
      location.assign('/admin/login?next=' + encodeURIComponent(location.pathname));
    }
    throw new ApiError(res.status, msg || `Request failed (${res.status})`);
  }
  return data;
}

export async function adminLogin(email, password) {
  const session = await api('/api/auth/admin/login', { method: 'POST', body: { email, password } });
  if (!session?.admin?.uuid) throw new ApiError(502, 'Admin sign-in is temporarily unavailable.');
  return session;
}
export const adminLogout = () => api('/api/auth/admin/logout', { method: 'POST' });
export const adminMe = () => api('/api/auth/admin/me');
