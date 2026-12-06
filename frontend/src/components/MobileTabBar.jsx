import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import useStore from '../lib/useStore';

const P = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  shop: <><rect x="3" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" /></>,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  bag: <><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
};
const Ico = ({ n }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>;

/** App-style bottom navigation, shown on phones only (CSS hides it elsewhere). */
export default function MobileTabBar() {
  const NS = useStore();
  const { pathname } = useLocation();
  if (pathname.startsWith('/admin') || pathname.startsWith('/auth/')) return null;
  const wc = NS.wish.length, cc = NS.cartCount();
  const acct = NS.user ? '/account' : '/login';
  const accountActive = ['/account', '/login', '/orders'].some((p) => pathname.startsWith(p));
  const tab = (to, icon, label, count, opts = {}) => (
    <NavLink to={to} end={opts.end} className={({ isActive }) => ((opts.active ?? isActive) ? 'on' : '')} aria-label={count ? `${label}, ${count}` : label}>
      <span className="mtb-ico"><Ico n={icon} />{count > 0 && <em>{count > 9 ? '9+' : count}</em>}</span><span>{label}</span>
    </NavLink>
  );
  return (
    <nav className="mtb" aria-label="Quick navigation">
      {tab('/', 'home', 'Home', 0, { end: true })}
      {tab('/collections', 'shop', 'Shop', 0, { active: pathname.startsWith('/collections') || pathname.startsWith('/product') })}
      {tab('/liked', 'heart', 'Saved', wc)}
      {tab('/cart', 'bag', 'Bag', cc, { active: pathname.startsWith('/cart') || pathname.startsWith('/checkout') })}
      {tab(acct, 'user', NS.user ? 'Account' : 'Sign in', 0, { active: accountActive })}
    </nav>
  );
}
