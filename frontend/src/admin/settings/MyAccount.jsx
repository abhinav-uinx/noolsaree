import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { PageHead } from '../components/ui';
import PasswordInput from '../../components/PasswordInput';
import { toast } from '../../components/Toast';
import { useAdmin } from '../AdminContext';

export default function MyAccount() {
  const { admin, refresh } = useAdmin();
  const [name, setName] = useState(admin?.name || '');
  const nav = useNavigate();
  const [pw, setPw] = useState({ current: '', next: '', again: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState(null);
  const loadSessions = () => api('/api/auth/admin/sessions').then(setSessions).catch(() => setSessions([]));
  useEffect(() => { loadSessions(); }, []);
  async function endSession(id) {
    try { await api(`/api/auth/admin/sessions/${id}`, { method: 'DELETE' }); toast('That device was signed out'); loadSessions(); }
    catch (x) { toast(x.message); }
  }
  async function everywhere() {
    if (!window.confirm('Sign out of the admin panel on every device, including this one?')) return;
    try { await api('/api/auth/admin/logout-everywhere', { method: 'POST' }); toast('Signed out everywhere'); nav('/admin/login', { replace: true }); window.location.reload(); }
    catch (x) { toast(x.message); }
  }
  async function saveName() { try { await api(`/api/admin/admins/${admin.uuid}`, { method: 'PATCH', body: { name: name.trim() } }); await refresh(); toast('Name saved'); } catch (e) { toast(e.message); } }
  async function savePw(e) {
    e.preventDefault(); setErr('');
    if (pw.next.length < 12) { setErr('Use at least 12 characters — a short phrase of a few words works well.'); return; }
    if (pw.next !== pw.again) { setErr('The two new passwords don’t match.'); return; }
    setBusy(true);
    try { await api(`/api/admin/admins/${admin.uuid}`, { method: 'PATCH', body: { password: pw.next, current_password: pw.current } }); setPw({ current: '', next: '', again: '' }); toast('Password changed — other devices were signed out'); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <>
      <PageHead title="My account" sub={admin?.email} />
      <section className="adm-card" style={{ maxWidth: 640 }}>
        <h2>Name</h2>
        <div className="field"><label htmlFor="mn">Name</label><input id="mn" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <button className="btn sm" type="button" onClick={saveName}>Save name</button>
      </section>
      <form className="adm-card" style={{ maxWidth: 640 }} onSubmit={savePw}>
        <h2>Change password</h2>
        <div className="field"><label htmlFor="pc">Current password</label><PasswordInput id="pc" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></div>
        <p className="muted small" style={{ marginTop: 0 }}>At least 12 characters. A passphrase like “four calm silk threads” is strong and easy to remember. Passwords found in known data breaches are refused. Changing it signs you out on every other device.</p>
        <div className="field"><label htmlFor="pn">New password</label><PasswordInput id="pn" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></div>
        <div className="field"><label htmlFor="pa">Repeat new password</label><PasswordInput id="pa" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} /></div>
        <div className="err" role="alert">{err}</div>
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
      </form>
      <section className="adm-card" style={{ maxWidth: 640 }}>
        <h2>Security</h2>
        <p className="muted small" style={{ marginTop: 0 }}>Your password is stored only as an Argon2id hash with a secret server key — nobody, including us, can read it. Sign-in pauses for 15 minutes after 5 wrong attempts (1 hour if it keeps happening). Sessions end after 30 minutes without activity and only work in the browser they were opened in.</p>
        <h3 style={{ margin: '18px 0 8px', fontSize: 16 }}>Signed-in devices</h3>
        {!sessions ? <p className="muted small">Loading…</p> : (
          <ul className="sess-list">{sessions.map((x) => (
            <li key={x.id}>
              <div><b>{x.device}</b>{x.current && <span className="pill">this device</span>}
                <small className="muted">Signed in {new Date(x.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · last active {new Date(x.last_seen_at).toLocaleString('en-IN', { timeStyle: 'short', dateStyle: 'short' })}</small></div>
              {!x.current && <button type="button" className="btn ghost sm" onClick={() => endSession(x.id)}>Sign out</button>}
            </li>))}
          </ul>
        )}
        <p className="muted small">Don’t recognise a device? Sign it out and change your password.</p>
        <button className="btn ghost sm" type="button" onClick={everywhere}>Sign out everywhere</button>
      </section>
    </>
  );
}
