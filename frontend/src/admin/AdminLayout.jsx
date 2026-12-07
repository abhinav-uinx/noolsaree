import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import Logo from '../components/Logo';
import { useAdmin } from './AdminContext';

const NAV = [
  ['Overview', [['/admin', 'Dashboard', true]]],
  ['Shop', [['/admin/orders', 'Orders'], ['/admin/complaints', 'Complaints'], ['/admin/cancellations', 'Cancellations'], ['/admin/customers', 'Customers']]],
  ['Catalogue', [['/admin/sarees', 'Sarees & products'], ['/admin/images', 'Upload images'], ['/admin/prices', 'Prices & discounts'], ['/admin/collections', 'Collections']]],
  ['Website', [['/admin/homepage', 'Homepage'], ['/admin/homepage/reels', 'Reel videos']]],
  ['Settings', [['/admin/settings/contact', 'Contact & WhatsApp'], ['/admin/settings/admins', 'Admins'], ['/admin/settings/account', 'My account']]],
];

export default function AdminLayout() {
  const { admin, logout } = useAdmin();
  const nav = useNavigate();
  React.useEffect(() => { document.title = 'Admin · NOOLSAREE'; }, []);
  return (
    <div className="adm">
      <aside className="adm-side">
        <div className="adm-brand"><Logo width={96} id="nlAdm" /><span>SAREE’S · ADMIN</span></div>
        <nav aria-label="Admin">
          {NAV.map(([group, links]) => (
            <div key={group} className="adm-group"><div className="adm-gl">{group}</div>
              {links.map(([to, label, end]) => <NavLink key={to} to={to} end={end || to === '/admin/homepage'}>{label}</NavLink>)}
            </div>
          ))}
        </nav>
        <div className="adm-me">
          <b>{admin?.name || 'Admin'}</b><span>{admin?.email}</span>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <a className="btn ghost sm" href="/" target="_blank" rel="noopener noreferrer">View shop</a>
            <button className="btn ghost sm" type="button" onClick={async () => { await logout(); nav('/admin/login'); }}>Sign out</button>
          </div>
        </div>
      </aside>
      <main className="adm-main"><Outlet /></main>
    </div>
  );
}
