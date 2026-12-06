import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import useLoad from '../components/useLoad';
import { api } from '../api';
import { toast } from '../../components/Toast';
import { ORDER_STATUS, PageHead, Pill, State, fmt, when } from '../components/ui';

export default function OrderList() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const [q, setQ] = useState(''); const [query, setQuery] = useState('');
  const { data, error, loading, reload } = useLoad(`/api/admin/orders?status=${status}&q=${encodeURIComponent(query)}`);
  const [confirming, setConfirming] = useState(null);
  async function confirm(o) {
    setConfirming(o.id);
    try {
      const exp = o.expected_delivery || new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
      await api(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: { status: 'confirmed', expected_delivery: exp } });
      toast(`Order ${o.order_number} confirmed`); reload();
    } catch (e) { toast(e.message); } finally { setConfirming(null); }
  }
  return (
    <>
      <PageHead title="Orders" sub="Every order with delivery address, payment and status.">
        <a className="btn ghost sm" href={`/api/admin/orders/export.csv?status=${status}&q=${encodeURIComponent(query)}`}>Download CSV</a>
        <button className="btn ghost sm" type="button" onClick={reload}>Refresh</button>
      </PageHead>
      <form className="adm-bar" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
        <input type="search" placeholder="Order no., customer, phone, city, PIN" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search orders" style={{ flex: 1, maxWidth: 380 }} />
        <button className="btn ghost sm" type="submit">Search</button>
        <select value={status} onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})} aria-label="Status"><option value="">All statuses</option>{Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <span className="muted" style={{ marginLeft: 'auto' }}>{data ? data.length : 0} orders</span>
      </form>
      <State loading={loading} error={error} empty={data && !data.length && 'No orders match.'}>
        <div className="scroll"><table className="adm-table">
          <thead><tr><th>Order</th><th>Placed</th><th>Customer</th><th>Ship to</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th /></tr></thead>
          <tbody>{(data || []).map((o) => (
            <tr key={o.id}>
              <td><b>{o.order_number}</b></td><td>{when(o.placed_at)}</td>
              <td>{o.customer_name || o.ship_name}<br /><span className="muted small">{o.customer_email}</span></td>
              <td>{o.ship_city}, {o.ship_state}<br /><span className="muted small">PIN {o.ship_pincode} · {o.ship_phone}</span></td>
              <td>{o.item_count}</td><td className="price">{fmt(o.total)}</td>
              <td>{o.payment_method === 'cod' ? 'COD' : 'UPI'} · {o.payment_status}</td>
              <td><Pill s={o.status} />{o.open_complaints > 0 && <span className="pill warn">{o.open_complaints} complaint</span>}{o.pending_cancellations > 0 && <span className="pill warn">cancel request</span>}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{o.status === 'placed' && <button type="button" className="btn sm" disabled={confirming === o.id} onClick={() => confirm(o)}>{confirming === o.id ? '…' : 'Confirm'}</button>} <Link className="btn ghost sm" to={`/admin/orders/${o.id}`}>Open</Link> <a className="btn ghost sm" href={`/admin/orders/${o.id}/invoice?print=1`} target="_blank" rel="noopener" title="Print invoice">Invoice</a></td>
            </tr>))}</tbody>
        </table></div>
      </State>
    </>
  );
}
