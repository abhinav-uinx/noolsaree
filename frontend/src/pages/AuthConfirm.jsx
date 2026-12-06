import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Page from '../components/Layout';
import PasswordInput from '../components/PasswordInput';
import { toast } from '../components/Toast';
import useStore from '../lib/useStore';

// Email links land here: /auth/confirm?token_hash=…&type=signup|recovery|magiclink|email_change
// The one-time token is only used when the customer presses the button, so mail
// scanners that "pre-open" links can no longer burn it.
const TYPES = {
  signup: { title: 'Confirm your email', text: 'One tap and your Noolsaree account is ready.', btn: 'Confirm my email' },
  email: { title: 'Confirm your email', text: 'One tap and your Noolsaree account is ready.', btn: 'Confirm my email' },
  magiclink: { title: 'Sign in to Noolsaree', text: 'Press the button to finish signing in.', btn: 'Sign me in' },
  email_change: { title: 'Confirm your new email', text: 'Press the button to switch your account to this email.', btn: 'Confirm new email' },
  recovery: { title: 'Choose a new password', text: 'Enter a new password for your account.', btn: 'Save new password' },
};

export default function AuthConfirm() {
  const NS = useStore();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const token_hash = params.get('token_hash') || '';
  const type = TYPES[params.get('type')] ? params.get('type') : '';
  const t = TYPES[type];
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(!token_hash || !type);

  async function go(e) {
    e.preventDefault(); setErr('');
    if (type === 'recovery') {
      if (pw.length < 8) { setErr('Use at least 8 characters for the password.'); return; }
      if (pw !== pw2) { setErr('The two passwords don’t match.'); return; }
    }
    if (!NS.sb) { setErr('Can’t reach the shop. Check your internet connection.'); return; }
    setBusy(true);
    try {
      const r = await NS.sb.auth.verifyOtp({ token_hash, type });
      if (r.error) { setExpired(true); return; }
      if (type === 'recovery') {
        const u = await NS.sb.auth.updateUser({ password: pw });
        if (u.error) { setErr(u.error.message); return; }
        toast('Password changed — you’re signed in');
      } else {
        toast(type === 'magiclink' ? 'Signed in' : 'Email confirmed — welcome to Noolsaree');
      }
      nav('/login', { replace: true });
    } finally { setBusy(false); }
  }

  return (
    <Page title={t ? t.title : 'Link expired'}>
      <section className="confirmbox">
        <div className="eyebrow">Your account</div>
        {expired ? (
          <>
            <h1>This link has expired.</h1>
            <p className="muted">Email links work once and for one hour. Sign in with your email and password and we’ll send you a fresh link.</p>
            <Link className="btn" to="/login?expired=1">Go to sign in</Link>
          </>
        ) : (
          <form onSubmit={go} noValidate>
            <h1>{t.title}</h1>
            <p className="muted">{t.text}</p>
            {type === 'recovery' && (
              <>
                <div className="field"><label htmlFor="np1">New password (at least 8 characters)</label><PasswordInput id="np1" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
                <div className="field"><label htmlFor="np2">Type it again</label><PasswordInput id="np2" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
              </>
            )}
            <div className="err" role="alert">{err}</div>
            <button className="btn" type="submit" disabled={busy} style={{ width: '100%' }}>{busy ? 'One moment…' : t.btn}</button>
          </form>
        )}
      </section>
    </Page>
  );
}
