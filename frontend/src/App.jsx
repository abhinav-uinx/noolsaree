import React, { Suspense, lazy, useEffect, useRef } from 'react';
import { reloadIfStale, startAutoUpdate } from './lib/autoUpdate';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Home from './pages/home/Home';
import MobileTabBar from './components/MobileTabBar';
import Login from './pages/Login';
import AuthConfirm from './pages/AuthConfirm';
import Account from './pages/account/Account';
import AccountSettings from './pages/account/Settings';
import AccountHelp from './pages/account/Help';
import Cart from './pages/Cart';
import Liked from './pages/Liked';
import Checkout from './pages/Checkout';
import Orders from './pages/Orders';
import Collections from './pages/Collections';
import Product from './pages/Product';
import NotFound from './pages/NotFound';
import Toaster from './components/Toast';

// The admin panel is loaded only when someone opens /admin
const AdminApp = lazy(() => import('./admin/AdminApp'));

/** Turns ordinary <a href="/..."> clicks into in-app navigation (no full page reload). */
function LinkInterceptor() {
  const navigate = useNavigate();
  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//') || href.startsWith('/api/') || href.startsWith('/assets/')) return;
      e.preventDefault();
      navigate(href);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [navigate]);
  return null;
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const first = useRef(true);
  useEffect(() => { startAutoUpdate(); }, []);
  useEffect(() => { if (first.current) { first.current = false; return; } reloadIfStale(); }, [pathname]);
  useEffect(() => {
    if (hash) { const el = document.getElementById(hash.slice(1)); if (el) { el.scrollIntoView(); return; } }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export default function App() {
  return (
    <>
      <LinkInterceptor />
      <ScrollToTop />
      <MobileTabBar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/auth/confirm" element={<AuthConfirm />} />
        <Route path="/account" element={<Account />} />
        <Route path="/account/settings" element={<AccountSettings />} />
        <Route path="/account/help" element={<AccountHelp />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/liked" element={<Liked />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/collections" element={<Collections />} />
        <Route path="/product/:sku" element={<Product />} />
        <Route path="/admin/*" element={<Suspense fallback={<p style={{ padding: 40 }}>Loading admin…</p>}><AdminApp /></Suspense>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Toaster />
    </>
  );
}
