import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import useStore from '../lib/useStore';
import Logo from './Logo';

const Heart = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>;
const Bag = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>;

export function Header() {
  const NS = useStore();
  const wc = NS.wish.length, cc = NS.cartCount();
  return (
    <header className="top">
      <div className="wrap">
        <Link className="logo" to="/" aria-label="Noolsaree’s home"><Logo width={112} id="nlTop" /><span className="saree">SAREE’S</span></Link>
        <nav aria-label="Main">
          <NavLink to="/" end>Home</NavLink><NavLink to="/collections">Collections</NavLink><a href="/#rack">The Rack</a><a href="/#bridal">Bridal</a>
          <NavLink to="/liked">Liked</NavLink><NavLink to="/cart">Bag</NavLink><NavLink to="/orders">Orders</NavLink>
        </nav>
        <div className="acts">
          <Link className="ibtn" to="/liked" aria-label={`Liked items, ${wc}`}><Heart />{wc > 0 && <span className="badge">{wc}</span>}</Link>
          <Link className="ibtn" to="/cart" aria-label={`Bag, ${cc} items`}><Bag />{cc > 0 && <span className="badge">{cc}</span>}</Link>
          <Link className="login" to={NS.user ? '/account' : '/login'} title={NS.user ? 'Your account' : 'Sign in'}>{NS.user ? (NS.displayName() || 'Account') : 'Login'}</Link>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  const NS = useStore();
  const wa = NS.whatsapp('Hello Noolsaree, I have a question.');
  return (
    <footer className="foot">
      <div className="wrap">
        <span>NOOLSAREE · Kanchipuram silk, woven by hand.</span>
        <span>
          <Link to="/">Home</Link> · <Link to="/collections">Collections</Link> · <Link to="/liked">Liked</Link> · <Link to="/cart">Bag</Link> · <Link to="/orders">Orders</Link> · <Link to={NS.user ? '/account' : '/login'}>Account</Link> · <Link to="/account/help">Help</Link>
          {wa && <> · <a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp us</a></>}
        </span>
      </div>
    </footer>
  );
}

/** Header + page body + footer for the inner shop pages. */
export default function Page({ children, title }) {
  React.useEffect(() => { if (title) document.title = `${title} · NOOLSAREE`; return () => { document.title = 'NOOLSAREE — Kanchipuram Silk'; }; }, [title]);
  return (<><Header /><main className="wrap" style={{ paddingTop: 44, paddingBottom: 50 }}>{children}</main><Footer /></>);
}
