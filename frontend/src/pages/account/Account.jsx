import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import AccountPage from '../../components/AccountPage';
import useStore from '../../lib/useStore';
import { imgSrc, productUrl } from '../../lib/catalog';

const STATUS = { placed: 'Placed', confirmed: 'Confirmed', shipped: 'Shipped', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned' };
const d = (t) => (t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** /account — the customer's overview: latest order, favourites, bag and shortcuts. */
export default function Account() {
  const NS = useStore();
  const [orders, setOrders] = useState(null);
  useEffect(() => {
    if (!NS.sb || !NS.user) return;
    NS.sb.from('orders').select('id,order_number,status,placed_at,total,expected_delivery').order('placed_at', { ascending: false })
      .then((r) => setOrders(r.data || []));
  }, [NS.sb, NS.user?.id]);

  if (NS.authReady && !NS.user) return <Navigate to="/login?next=/account" replace />;
  if (!NS.user) return <AccountPage title="Your account"><p className="muted">Loading…</p></AccountPage>;

  const name = NS.profile?.name || NS.user.user_metadata?.full_name || '';
  const first = (name || NS.user.email).split(/[\s@]/)[0];
  const favs = NS.wish.map((id) => NS.product(id)).filter(Boolean);
  const bag = NS.cart.map((c) => ({ c, p: NS.product(c.product_id) })).filter((x) => x.p);
  const bagTotal = bag.reduce((s, { c, p }) => s + NS.effective(p).price * (c.qty || 1), 0);
  const active = (orders || []).filter((o) => !['delivered', 'cancelled', 'returned'].includes(o.status));
  const latest = (orders || [])[0];

  return (
    <AccountPage title="Your account">
      <div className="eyebrow">Your account</div>
      <h1 className="pagetitle">Hello, {first}.</h1>
      <p className="muted" style={{ marginTop: 6 }}>Track orders, see what you’ve saved and manage your details.</p>

      <div className="acc-stats">
        <Link to="/orders" className="acc-stat"><b>{orders ? orders.length : '…'}</b><span>Orders</span><small>{active.length ? `${active.length} on the way` : 'All delivered'}</small></Link>
        <Link to="/liked" className="acc-stat"><b>{favs.length}</b><span>Favourites</span><small>Saved silks</small></Link>
        <Link to="/cart" className="acc-stat"><b>{NS.cartCount()}</b><span>In your bag</span><small>{bag.length ? NS.fmt(bagTotal) : 'Empty'}</small></Link>
      </div>

      <section className="acc-card">
        <div className="acc-card-h"><h2>Latest order</h2><Link to="/orders">All orders →</Link></div>
        {!orders ? <p className="muted">Loading…</p> : !latest ? (
          <p className="muted">No orders yet. <Link to="/collections">Browse the collection</Link></p>
        ) : (
          <div className="acc-order">
            <div><b>{latest.order_number}</b><small>Placed {d(latest.placed_at)} · {NS.fmt(latest.total)}</small></div>
            <span className={`acc-pill s-${latest.status}`}>{STATUS[latest.status] || latest.status}</span>
            {latest.expected_delivery && !['delivered', 'cancelled', 'returned'].includes(latest.status) && <small className="muted">Expected by {d(latest.expected_delivery)}</small>}
            {latest.status !== 'cancelled' && <Link className="btn sm" to={`/orders?track=${latest.order_number}`}>Track order</Link>}
          </div>
        )}
      </section>

      <section className="acc-card">
        <div className="acc-card-h"><h2>Favourites</h2><Link to="/liked">See all →</Link></div>
        {favs.length ? (
          <div className="acc-thumbs">{favs.slice(0, 6).map((p) => <Link key={p.id} to={productUrl(p)} title={p.name}><img src={imgSrc(p.image)} alt={p.name} loading="lazy" /><span>{p.name}</span></Link>)}</div>
        ) : <p className="muted">Tap the heart on any silk to save it here.</p>}
      </section>

      <div className="acc-quick">
        <Link to="/account/settings"><b>Settings</b><span>Name, phone, email and password</span></Link>
        <Link to="/account/help"><b>Help &amp; support</b><span>Cancellations, complaints, WhatsApp</span></Link>
        <Link to="/collections"><b>Shop the collection</b><span>Sarees, blouses and ornaments</span></Link>
      </div>
    </AccountPage>
  );
}
