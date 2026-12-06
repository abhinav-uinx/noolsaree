import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import Page from '../components/Layout';
import PasswordInput from '../components/PasswordInput';
import { toast } from '../components/Toast';
import useStore from '../lib/useStore';
import { adminLogin } from '../admin/api';

const safeNext = (n) => (n && /^\/[a-z/-]*$/.test(n) && !n.startsWith('//') ? n : '/');

export default function Login() {
  const NS = useStore();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [tab, setTab] = useState('in');
  const [f, setF] = useState({ email: '', password: '', name: '' });
  const [err, setErr] = useState(''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [resend, setResend] = useState(false);

  // An old/used email link lands here as /login#error=access_denied&error_code=otp_expired…
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    if (h.get('error') || params.get('expired')) {
      setErr('That email link has expired or was already used. Enter your email and press “Resend confirmation email” for a fresh one.');
      setResend(true);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);
  async function resendLink() {
    const email = f.email.trim();
    if (!email) { setErr('Enter your email above, then press “Resend confirmation email”.'); return; }
    setBusy(true);
    const r = await NS.resendConfirm(email);
    setBusy(false);
    if (r.error) setErr(/seconds|rate/i.test(r.error.message) ? 'Please wait a minute before asking for another email.' : r.error.message);
    else { setErr(''); setOk('A fresh confirmation link is on its way. Use the newest email — older links stop working.'); setResend(false); }
  }

  async function signIn(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    const email = f.email.trim();
    try {
      // 1) customer account (Supabase Auth)
      const r = NS.sb ? await NS.signIn(email, f.password) : { error: { message: 'offline' } };
      if (!r.error) { toast('Signed in'); nav(next); return; }
      // 2) admin account (Python backend, bcrypt) → admin panel
      try {
        await adminLogin(email, f.password);
        toast('Welcome back — opening the admin panel'); nav('/admin'); return;
      } catch (ae) {
        if (ae.status === 429) { setErr(ae.message); return; }
        if (ae.status !== 401 && r.error.message !== 'Email not confirmed') {
          setErr('We couldn’t complete the sign-in check. Please try again in a moment.'); return;
        }
      }
      if (r.error.message === 'Email not confirmed') { setErr('Please confirm your email first — check your inbox, or get a fresh link below.'); setResend(true); }
      else setErr('That email and password don’t match.');
    } finally { setBusy(false); }
  }
  async function signUp(e) {
    e.preventDefault(); setErr(''); setOk('');
    if (f.password.length < 8) { setErr('Use at least 8 characters for the password.'); return; }
    setBusy(true);
    const r = await NS.signUp(f.email.trim(), f.password, f.name.trim());
    setBusy(false);
    if (r.error) setErr(r.error.message);
    else if (!r.data.session) setOk('Account created. Check your email for the confirmation link, then sign in.');
    else { toast('Welcome to Noolsaree'); nav(next); }
  }
  async function forgot() {
    if (!f.email.trim()) { setErr('Enter your email above, then press “Forgot password?”.'); return; }
    const r = await NS.resetPassword(f.email.trim());
    if (r.error) setErr(r.error.message); else { setErr(''); setOk('Password reset link sent — check your email.'); }
  }

  if (NS.user && !busy) return <Navigate to={next !== '/' ? next : '/account'} replace />;
  return (
    <Page title="Login">
      <section className="auth">
        <div className="pic"><img src="/assets/images/bridal/muhurtham-red.jpg" alt="Bride in a red Kanchipuram silk saree" /><p>“Every thread remembers the hand that wove it.”</p></div>
        <div className="form" aria-live="polite">
          <div className="eyebrow">Your account</div>
          <h1 style={{ marginTop: 14, fontSize: 44 }}>Welcome to Noolsaree.</h1>
          {NS.user ? <Account /> : (
            <>
              <p className="muted" style={{ margin: '10px 0 0' }}>Sign in to keep your bag and liked silks on every device.</p>
              <div className="tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === 'in'} onClick={() => { setTab('in'); setErr(''); setOk(''); }}>Sign in</button>
                <button type="button" role="tab" aria-selected={tab === 'up'} onClick={() => { setTab('up'); setErr(''); setOk(''); }}>Create account</button>
              </div>
              {tab === 'in' ? (
                <form onSubmit={signIn} noValidate>
                  <div className="field"><label htmlFor="inEmail">Email</label><input id="inEmail" type="email" autoComplete="email" value={f.email} onChange={set('email')} required /></div>
                  <div className="field"><label htmlFor="inPass">Password</label><PasswordInput id="inPass" autoComplete="current-password" value={f.password} onChange={set('password')} required /></div>
                  <div className="err" role="alert">{err}</div><div className="ok">{ok}</div>
                  {resend && <button className="btn ghost" type="button" disabled={busy} onClick={resendLink} style={{ width: '100%', marginBottom: 10 }}>Resend confirmation email</button>}
                  <button className="btn" type="submit" disabled={busy} style={{ width: '100%' }}>{busy ? 'Signing in…' : 'Sign in'}</button>
                  <p className="note"><button type="button" className="linkbtn" onClick={forgot}>Forgot password?</button></p>
                </form>
              ) : (
                <form onSubmit={signUp} noValidate>
                  <div className="field"><label htmlFor="upName">Full name</label><input id="upName" autoComplete="name" value={f.name} onChange={set('name')} required /></div>
                  <div className="field"><label htmlFor="upEmail">Email</label><input id="upEmail" type="email" autoComplete="email" value={f.email} onChange={set('email')} required /></div>
                  <div className="field"><label htmlFor="upPass">Password (at least 8 characters)</label><PasswordInput id="upPass" autoComplete="new-password" value={f.password} onChange={set('password')} required /></div>
                  <div className="err" role="alert">{err}</div><div className="ok">{ok}</div>
                  <button className="btn" type="submit" disabled={busy} style={{ width: '100%' }}>Create account</button>
                  <p className="note">Your bag and liked items from this visit move into your account.</p>
                </form>
              )}
              <p className="note"><Link to="/">Continue browsing as a guest</Link></p>
            </>
          )}
        </div>
      </section>
    </Page>
  );
}

function Account() {
  const NS = useStore();
  const [name, setName] = useState(NS.profile?.name || '');
  const [phone, setPhone] = useState(NS.profile?.phone || '');
  async function save() {
    const r = await NS.saveProfile({ name: name.trim(), phone: phone.trim() });
    toast(r.error ? r.error.message : 'Saved');
  }
  return (
    <div className="acct">
      <div className="stat">
        <Link to="/orders"><b>→</b>Your orders</Link>
        <Link to="/cart"><b>{NS.cartCount()}</b>In your bag</Link>
        <Link to="/liked"><b>{NS.wish.length}</b>Liked silks</Link>
      </div>
      <div className="field"><label htmlFor="acName">Full name</label><input id="acName" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label htmlFor="acPhone">Mobile number</label><input id="acPhone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      <div className="field"><label>Email</label><input value={NS.user.email} disabled /></div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" type="button" onClick={save}>Save details</button>
        <button className="btn ghost" type="button" onClick={async () => { await NS.signOut(); toast('Signed out'); }}>Sign out</button>
      </div>
    </div>
  );
}
