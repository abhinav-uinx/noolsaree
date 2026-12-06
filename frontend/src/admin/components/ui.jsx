import React from 'react';

export const fmt = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
export const day = (t) => (t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const when = (t) => (t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
export const waTo = (phone, text) => { let n = String(phone || '').replace(/[^0-9]/g, ''); if (n.length === 10) n = '91' + n; return n ? `https://wa.me/${n}?text=${encodeURIComponent(text || '')}` : ''; };
export const ORDER_STATUS = { placed: 'Placed', confirmed: 'Confirmed', shipped: 'Shipped', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned' };

export function Pill({ s, children }) {
  return <span className={`pill s-${s}`}>{children || ORDER_STATUS[s] || String(s).replace(/_/g, ' ')}</span>;
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="adm-head">
      <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
      {children && <div className="adm-head-acts">{children}</div>}
    </div>
  );
}

export function State({ loading, error, empty, children }) {
  if (error) return <div className="adm-error" role="alert">{error}</div>;
  if (loading) return <p className="muted">Loading…</p>;
  if (empty) return <div className="adm-empty">{empty}</div>;
  return children;
}
