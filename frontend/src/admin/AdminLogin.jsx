import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import Logo from '../components/Logo';
import PasswordInput from '../components/PasswordInput';
import { adminLogin } from './api';
import { useAdmin } from './AdminContext';

export default function AdminLogin() {
  const { admin, refresh } = useAdmin();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = /^\/admin(\/[a-z0-9/-]*)?$/.test(params.get('next') || '') ? params.get('next') : '/admin';
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  if (admin) return <Navigate to={next} replace />;
  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await adminLogin(email.trim(), password); await refresh(); nav(next, { replace: true }); }
    catch (x) { setErr(x.status === 404 || x.status === 0 || x.status === 502 ? 'Admin sign-in isn’t reachable on this site right now — the server part of the website isn’t running. Please try again shortly.' : x.message); }
    finally { setBusy(false); }
  }
  return (
    <div className="adm-login">
      <form onSubmit={submit} className="adm-login-card" noValidate>
        <div className="adm-brand"><Logo width={110} id="nlAdmLogin" /><span>SAREE’S · ADMIN</span></div>
        <h1>Admin sign in</h1>
        <div className="field"><label htmlFor="aEmail">Email</label><input id="aEmail" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div className="field"><label htmlFor="aPass">Password</label><PasswordInput id="aPass" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
        <div className="err" role="alert">{err}</div>
        <button className="btn" type="submit" disabled={busy} style={{ width: '100%' }}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="muted" style={{ fontSize: 13, marginTop: 16 }}>After 5 wrong attempts sign-in pauses for 15 minutes. <Link to="/">Back to the shop</Link></p>
      </form>
    </div>
  );
}
