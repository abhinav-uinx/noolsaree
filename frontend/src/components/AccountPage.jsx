import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import Page from './Layout';
import useStore from '../lib/useStore';
import { toast } from './Toast';

const I = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  box: <><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" /></>,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  bag: <><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14" /><circle cx="12" cy="17.5" r=".6" fill="currentColor" /></>,
  out: <><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" /><path d="M10 16l-4-4 4-4" /><path d="M6 12h10" /></>,
};
const Icon = ({ n }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[n]}</svg>;

export const initials = (name, email) => {
  const s = (name || '').trim() || (email || '').split('@')[0];
  const p = s.split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?';
};

/**
 * Shop page with the customer's account menu beside it.
 * Signed-in customers get the side menu on Orders, Favourites, Bag and Account pages;
 * guests just see the page.
 */
export default function AccountPage({ title, children }) {
  const NS = useStore();
  const nav = useNavigate();
  if (!NS.user) return <Page title={title}>{children}</Page>;
  const name = NS.profile?.name || NS.user.user_metadata?.full_name || '';
  const wc = NS.wish.length, cc = NS.cartCount();
  const link = (to, icon, label, count, end) => (
    <NavLink to={to} end={end} className={({ isActive }) => (isActive ? 'on' : '')}><Icon n={icon} /><span>{label}</span>{count > 0 && <em>{count}</em>}</NavLink>
  );
  async function out() { await NS.signOut(); toast('Signed out'); nav('/'); }
  return (
    <Page title={title}>
      <div className="acc">
        <aside className="acc-side" aria-label="Your account">
          <div className="acc-me"><span className="acc-av" aria-hidden="true">{initials(name, NS.user.email)}</span><div><b>{name || 'Your account'}</b><small>{NS.user.email}</small></div></div>
          <nav>
            {link('/account', 'home', 'Overview', 0, true)}
            {link('/orders', 'box', 'My orders')}
            {link('/liked', 'heart', 'Favourites', wc)}
            {link('/cart', 'bag', 'Bag', cc)}
            {link('/account/settings', 'gear', 'Settings')}
            {link('/account/help', 'help', 'Help & support')}
            <button type="button" onClick={out}><Icon n="out" /><span>Sign out</span></button>
          </nav>
        </aside>
        <div className="acc-main">{children}</div>
      </div>
    </Page>
  );
}
