import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import useLoad from '../components/useLoad';
import Modal from '../../components/Modal';
import PasswordInput from '../../components/PasswordInput';
import { toast } from '../../components/Toast';
import { PageHead, State, day, fmt, waTo } from '../components/ui';

export default function Customers() {
  const { data, error, loading, reload } = useLoad('/api/admin/customers');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null); // null | { mode: 'add' } | { mode: 'edit', c }
  const rows = useMemo(() => (data || []).filter((c) => !q || `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q.toLowerCase())), [data, q]);
  return (
    <>
      <PageHead title="Customers" sub="Accounts on the shop. Passwords are never visible — Supabase stores them encrypted.">
        <button className="btn" type="button" onClick={() => setForm({ mode: 'add' })}>+ Add customer</button>
      </PageHead>
      <div className="adm-bar"><input type="search" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" /><span className="muted" style={{ marginLeft: 'auto' }}>{rows.length} customers</span></div>
      <State loading={loading} error={error} empty={data && !data.length && 'No customer accounts yet.'}>
        <div className="scroll"><table className="adm-table">
          <thead><tr><th>Name</th><th>Email</th><th>Mobile</th><th>Joined</th><th>Orders</th><th>Spent</th><th>Last order</th><th></th></tr></thead>
          <tbody>{rows.map((c) => { const wa = waTo(c.phone, `Hello ${c.name}, this is Noolsaree.`); return (
            <tr key={c.uuid}><td><Link to={`/admin/customers/${c.uuid}`}><b>{c.name || '—'}</b></Link></td><td>{c.email}</td><td>{c.phone || '—'}{wa && <> · <a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}</td>
              <td>{day(c.created_at)}</td><td>{c.orders}</td><td className="price">{fmt(c.spent)}</td><td>{day(c.last_order)}</td>
              <td style={{ whiteSpace: 'nowrap' }}><Link className="btn ghost sm" to={`/admin/customers/${c.uuid}`}>History</Link> <button type="button" className="linkbtn" onClick={() => setForm({ mode: 'edit', c })}>Edit</button></td></tr>); })}</tbody>
        </table></div>
      </State>
      {form && <CustomerForm {...form} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
    </>
  );
}

function CustomerForm({ mode, c, onClose, onSaved }) {
  const add = mode === 'add';
  const [f, setF] = useState({ name: c?.name || '', email: c?.email || '', phone: c?.phone || '', password: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    if (!f.name.trim()) { setErr('Enter the customer’s name.'); return; }
    if (add && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(f.email.trim())) { setErr('Enter a valid email address.'); return; }
    if (add && f.password.length < 8) { setErr('Use at least 8 characters for the password.'); return; }
    setBusy(true); setErr('');
    try {
      if (add) await api('/api/admin/customers', { method: 'POST', body: { name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), password: f.password } });
      else await api(`/api/admin/customers/${c.uuid}`, { method: 'PATCH', body: { name: f.name.trim(), phone: f.phone.trim() } });
      toast(add ? `Account created for ${f.name.trim()}` : 'Saved'); onSaved();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  return (
    <Modal title={add ? 'Add customer' : `Edit ${c.name || c.email}`} onClose={onClose}>
      <form onSubmit={save} noValidate autoComplete="off">
        <div className="field"><label htmlFor="cuName">Full name</label><input id="cuName" value={f.name} onChange={set('name')} autoFocus /></div>
        <div className="field"><label htmlFor="cuEmail">Email</label><input id="cuEmail" type="email" value={f.email} onChange={set('email')} disabled={!add} /></div>
        <div className="field"><label htmlFor="cuPhone">Mobile number (optional)</label><input id="cuPhone" type="tel" value={f.phone} onChange={set('phone')} placeholder="98765 43210" /></div>
        {add && <div className="field"><label htmlFor="cuPass">Password (at least 8 characters)</label><PasswordInput id="cuPass" autoComplete="new-password" value={f.password} onChange={set('password')} /></div>}
        {add && <p className="muted small" style={{ marginTop: 0 }}>The account is ready to use straight away — no confirmation email. Ask the customer to change the password after their first sign-in.</p>}
        <div className="err" role="alert">{err}</div>
        <div style={{ display: 'flex', gap: 10 }}><button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : add ? 'Create account' : 'Save'}</button><button className="btn ghost" type="button" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
