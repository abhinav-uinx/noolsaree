import React, { useState } from 'react';
import { api } from '../api';
import useLoad from '../components/useLoad';
import { PageHead, State, day, when } from '../components/ui';
import PasswordInput from '../../components/PasswordInput';
import { toast } from '../../components/Toast';
import { useAdmin } from '../AdminContext';

export default function Admins() {
  const { admin } = useAdmin();
  const { data, error, loading, reload } = useLoad('/api/admin/admins');
  const [f, setF] = useState({ name: '', email: '', password: '' }); const [err, setErr] = useState('');
  async function add(e) {
    e.preventDefault(); setErr('');
    try { await api('/api/admin/admins', { method: 'POST', body: { name: f.name.trim(), email: f.email.trim(), password: f.password } }); setF({ name: '', email: '', password: '' }); toast('Admin added'); reload(); }
    catch (x) { setErr(x.message); }
  }
  async function remove(a) {
    if (!window.confirm(`Remove admin access for ${a.email}? They are signed out immediately.`)) return;
    try { await api(`/api/admin/admins/${a.uuid}`, { method: 'DELETE' }); toast('Removed'); reload(); } catch (x) { toast(x.message); }
  }
  return (
    <>
      <PageHead title="Admins" sub="People who can open this panel. Passwords are stored only as salted bcrypt hashes." />
      <State loading={loading} error={error}>
        <div className="scroll"><table className="adm-table">
          <thead><tr><th>Name</th><th>Email</th><th>Added</th><th>Last sign-in</th><th /></tr></thead>
          <tbody>{(data || []).map((a) => (
            <tr key={a.uuid}><td><b>{a.name || '—'}</b>{a.uuid === admin?.uuid && <span className="pill">you</span>}</td><td>{a.email}</td><td>{day(a.created_at)}</td><td className="muted small">{a.last_login_at ? when(a.last_login_at) : '—'}</td>
              <td>{a.uuid !== admin?.uuid && <button className="btn ghost sm danger" type="button" onClick={() => remove(a)}>Remove</button>}</td></tr>))}</tbody>
        </table></div>
      </State>
      <form className="adm-card" style={{ maxWidth: 640 }} onSubmit={add}>
        <h2>Add an admin</h2>
        <div className="field"><label htmlFor="nn">Name</label><input id="nn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
        <div className="field"><label htmlFor="ne">Email</label><input id="ne" type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
        <div className="field"><label htmlFor="np">Password (at least 12 characters — a passphrase works well)</label><PasswordInput id="np" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></div>
        <div className="err" role="alert">{err}</div>
        <button className="btn" type="submit">Add admin</button>
      </form>
    </>
  );
}
