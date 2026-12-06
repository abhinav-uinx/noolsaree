import React from 'react';
import { Link } from 'react-router-dom';
import useLoad from '../components/useLoad';
import { PageHead, Pill, State, fmt, when } from '../components/ui';
import { useAdmin } from '../AdminContext';

export default function Dashboard() {
  const { admin } = useAdmin();
  const { data: d, error, loading, reload } = useLoad('/api/admin/dashboard');
  const tile = (n, label, to) => <Link className="tile" to={to}><b>{n}</b><span>{label}</span></Link>;
  return (
    <>
      <PageHead title={`Welcome, ${admin?.name || 'admin'}`} sub="Today at the atelier."><button className="btn ghost sm" onClick={reload}>Refresh</button></PageHead>
      <State loading={loading} error={error}>
        {d && (
          <>
            <div className="tiles">
              {tile(d.orders, 'Orders in total', '/admin/orders')}
              {tile(fmt(d.sales), 'Sales (excluding cancelled)', '/admin/orders')}
              {tile(d.orders_today, 'Orders today', '/admin/orders')}
              {tile(d.to_confirm, 'Waiting for confirmation', '/admin/orders?status=placed')}
              {tile(d.to_ship, 'Confirmed · to ship', '/admin/orders?status=confirmed')}
              {tile(d.on_the_way, 'On the way', '/admin/orders?status=shipped')}
              {tile(d.open_complaints, 'Open complaints', '/admin/complaints')}
              {tile(d.pending_cancellations, 'Cancellation requests', '/admin/cancellations')}
              {tile(d.customers, 'Customers', '/admin/customers')}
              {tile(d.live_products, 'Live products', '/admin/sarees')}
            </div>
            <h2 className="adm-h2">Latest orders</h2>
            {d.latest.length ? (
              <div className="scroll"><table className="adm-table"><thead><tr><th>Order</th><th>Placed</th><th>Customer</th><th>City</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>{d.latest.map((o) => <tr key={o.id}><td><Link to={`/admin/orders/${o.id}`}><b>{o.order_number}</b></Link></td><td>{when(o.placed_at)}</td><td>{o.customer_name || o.ship_name}</td><td>{o.ship_city}</td><td className="price">{fmt(o.total)}</td><td><Pill s={o.status} /></td></tr>)}</tbody></table></div>
            ) : <div className="adm-empty">No orders yet — they appear here as soon as a customer checks out.</div>}
          </>
        )}
      </State>
    </>
  );
}
