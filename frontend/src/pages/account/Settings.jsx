import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import AccountPage from '../../components/AccountPage';
import PasswordInput from '../../components/PasswordInput';
import { toast } from '../../components/Toast';
import useStore from '../../lib/useStore';
import PhoneInput from '../../components/PhoneInput';
import { cleanLocal, joinPhone, phoneProblem, splitPhone } from '../../lib/phone';

/** /account/settings — personal details, email and password. */
export default function Settings() {
  const NS = useStore();
  if (NS.authReady && !NS.user) return <Navigate to="/login?next=/account/settings" replace />;
  if (!NS.user) return <AccountPage title="Settings"><p className="muted">Loading…</p></AccountPage>;
  return (
    <AccountPage title="Settings">
      <div className="eyebrow">Your account</div>
      <h1 className="pagetitle">Settings</h1>
      <Details NS={NS} />
      <Email NS={NS} />
      <Password NS={NS} />
      <Sessions NS={NS} />
    </AccountPage>
  );
}

function Details({ NS }) {
  const [name, setName] = useState(''); const [iso, setIso] = useState('IN'); const [local, setLocal] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => {
    setName(NS.profile?.name || NS.user.user_metadata?.full_name || '');
    const p = splitPhone(NS.profile?.phone || ''); setIso(p.iso); setLocal(cleanLocal(p.iso, p.local));
  }, [NS.profile?.name, NS.profile?.phone]);
  async function save(e) {
    e.preventDefault(); setErr('');
    if (!name.trim()) { setErr('Enter your name.'); return; }
    if (local.trim()) { const pp = phoneProblem(iso, local); if (pp) { setErr(pp); return; } }
    setBusy(true);
    const r = await NS.saveProfile({ name: name.trim(), phone: joinPhone(iso, local) });
    setBusy(false);
    if (r.error) setErr(r.error.message); else toast('Details saved');
  }
  return (
    <form className="acc-card" onSubmit={save} noValidate>
      <div className="acc-card-h"><h2>Personal details</h2></div>
      <div className="grid2f">
        <div className="field"><label htmlFor="sName">Full name</label><input id="sName" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <PhoneInput id="sPhone" label="Mobile number (for delivery & WhatsApp)" iso={iso} local={local} onChange={(i, l) => { setIso(i); setLocal(l); }} />
      </div>
      <div className="err" role="alert">{err}</div>
      <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save details'}</button>
    </form>
  );
}

function Email({ NS }) {
  const [open, setOpen] = useState(false); const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const pending = NS.user.new_email;
  async function change(e) {
    e.preventDefault(); setErr(''); setMsg('');
    const v = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) { setErr('Enter a valid email address.'); return; }
    if (v === NS.user.email) { setErr('That is already your email.'); return; }
    setBusy(true);
    const r = await NS.sb.auth.updateUser({ email: v }, { emailRedirectTo: `${location.origin}/account/settings` });
    setBusy(false);
    if (r.error) setErr(/rate|seconds/i.test(r.error.message) ? 'Please wait a minute before trying again.' : r.error.message);
    else { setMsg(`We sent a confirmation link to ${v}. Your email changes once you open it.`); setOpen(false); setEmail(''); }
  }
  return (
    <section className="acc-card">
      <div className="acc-card-h"><h2>Email</h2></div>
      <div className="acc-line"><div><small className="muted">Signed in as</small><b>{NS.user.email}</b>{NS.user.email_confirmed_at && <span className="acc-ok">✓ Verified</span>}</div>
        {!open && <button className="btn ghost sm" type="button" onClick={() => setOpen(true)}>Change email</button>}</div>
      {pending && <p className="muted small">Waiting for you to confirm <b>{pending}</b> — check that inbox.</p>}
      {msg && <p className="ok">{msg}</p>}
      {open && (
        <form onSubmit={change} noValidate style={{ marginTop: 12 }}>
          <div className="field"><label htmlFor="sEmail">New email</label><input id="sEmail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="err" role="alert">{err}</div>
          <div style={{ display: 'flex', gap: 10 }}><button className="btn" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send confirmation link'}</button><button className="btn ghost" type="button" onClick={() => { setOpen(false); setErr(''); }}>Cancel</button></div>
        </form>
      )}
    </section>
  );
}

function Password({ NS }) {
  const [f, setF] = useState({ cur: '', pw: '', pw2: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function change(e) {
    e.preventDefault(); setErr('');
    if (!f.cur) { setErr('Enter your current password.'); return; }
    if (f.pw.length < 8) { setErr('Use at least 8 characters for the new password.'); return; }
    if (f.pw !== f.pw2) { setErr('The new passwords don’t match.'); return; }
    if (f.pw === f.cur) { setErr('Choose a password different from the current one.'); return; }
    setBusy(true);
    try {
      const check = await NS.sb.auth.signInWithPassword({ email: NS.user.email, password: f.cur }); // confirm it's really you
      if (check.error) { setErr('Your current password is not correct.'); return; }
      const r = await NS.sb.auth.updateUser({ password: f.pw });
      if (r.error) { setErr(r.error.message); return; }
      setF({ cur: '', pw: '', pw2: '' }); toast('Password changed');
    } finally { setBusy(false); }
  }
  return (
    <form className="acc-card" onSubmit={change} noValidate autoComplete="off">
      <div className="acc-card-h"><h2>Change password</h2></div>
      <div className="field"><label htmlFor="pCur">Current password</label><PasswordInput id="pCur" autoComplete="current-password" value={f.cur} onChange={set('cur')} /></div>
      <div className="grid2f">
        <div className="field"><label htmlFor="pNew">New password (at least 8 characters)</label><PasswordInput id="pNew" autoComplete="new-password" value={f.pw} onChange={set('pw')} /></div>
        <div className="field"><label htmlFor="pNew2">Type it again</label><PasswordInput id="pNew2" autoComplete="new-password" value={f.pw2} onChange={set('pw2')} /></div>
      </div>
      <div className="err" role="alert">{err}</div>
      <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
      <p className="muted small" style={{ marginTop: 10 }}>Forgot it? Sign out and use “Forgot password?” on the sign-in page.</p>
    </form>
  );
}

function Sessions({ NS }) {
  const [busy, setBusy] = useState(false);
  async function everywhere() {
    if (!window.confirm('Sign out on every phone and computer, including this one?')) return;
    setBusy(true);
    await NS.sb.auth.signOut({ scope: 'global' });
    setBusy(false); toast('Signed out everywhere');
  }
  return (
    <section className="acc-card">
      <div className="acc-card-h"><h2>Security</h2></div>
      <div className="acc-line"><div><b>Sign out everywhere</b><small className="muted">Use this if you signed in on a shared or lost device.</small></div>
        <button className="btn ghost sm" type="button" disabled={busy} onClick={everywhere}>Sign out everywhere</button></div>
    </section>
  );
}
