import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import useLoad from '../components/useLoad';
import { ORDER_STATUS, PageHead, Pill, State, day, fmt, waTo, when } from '../components/ui';
import { img } from '../sarees/SareeList';

const REASONS = { damaged: 'Damaged', wrong_item: 'Wrong item', colour_or_size: 'Colour / size', quality: 'Quality', missing_item: 'Missing item', other: 'Other' };

/** One customer's full history: details, totals, orders, cancellations and complaints. */
export default function CustomerDetail() {
  const { uid } = useParams();
  const { data: c, error, loading } = useLoad(`/api/admin/customers/${uid}`);
  const [tab, setTab] = useState('orders');
  const wa = c && waTo(c.phone || c.orders?.[0]?.ship_phone, `Hello ${c.name || ''}, this is Noolsaree.`);
  const addr = c?.orders?.[0] && [c.orders[0].ship_line1, c.orders[0].ship_line2, c.orders[0].ship_city, `${c.orders[0].ship_state} ${c.orders[0].ship_pincode}`.trim(), c.orders[0].ship_country].filter(Boolean).join(', ');
  return (
    <>
      <PageHead title={c ? c.name || c.email : 'Customer'} sub={<Link to="/admin/customers">← All customers</Link>}>
        {wa && <a className="btn ghost sm wa-out" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        {c && <a className="btn ghost sm" href={`mailto:${c.email}`}>Email</a>}
      </PageHead>
      <State loading={loading && !c} error={error}>
        {c && (
          <>
            <div className="cu-top">
              <section className="adm-card cu-card">
                <h2>Details</h2>
                <dl className="cu-dl">
                  <dt>Email</dt><dd>{c.email}</dd>
                  <dt>Mobile</dt><dd>{c.phone || c.orders?.[0]?.ship_phone || '—'}</dd>
                  <dt>Customer since</dt><dd>{day(c.created_at)}</dd>
                  <dt>Last delivery address</dt><dd>{addr || '—'}</dd>
                </dl>
              </section>
              <div className="cu-stats">
                <div><b>{c.stats.orders}</b><span>Orders</span></div>
                <div><b>{fmt(c.stats.spent)}</b><span>Total spent</span></div>
                <div><b>{fmt(c.stats.avg_order)}</b><span>Average order</span></div>
                <div><b>{c.stats.delivered}</b><span>Delivered</span></div>
                <div><b>{c.stats.cancelled}</b><span>Cancelled</span></div>
                <div><b>{day(c.stats.last_order)}</b><span>Last order</span></div>
              </div>
            </div>

            <div className="cu-tabs" role="tablist">
              {[['orders', `Orders (${c.orders.length})`], ['cancellations', `Cancellation requests (${c.cancellations.length})`], ['complaints', `Complaints (${c.complaints.length})`]].map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>))}
            </div>

            {tab === 'orders' && (c.orders.length ? (
              <div className="cu-orders">{c.orders.map((o) => {
                const items = (o.ordered_items || []).sort((a, b) => a.id - b.id);
                return (
                  <article key={o.id} className="adm-card cu-order">
                    <div className="cu-oh">
                      <div><Link to={`/admin/orders/${o.id}`}><b>{o.order_number}</b></Link><span className="muted small"> · {when(o.placed_at)}</span></div>
                      <Pill s={o.status}>{ORDER_STATUS[o.status]}</Pill>
                      <span className="muted small">{o.payment_method === 'cod' ? 'COD' : 'UPI'} · {o.payment_status}</span>
                      <b className="price">{fmt(o.total)}</b>
                      <span className="cu-oacts"><Link className="btn ghost sm" to={`/admin/orders/${o.id}`}>Open</Link><a className="btn ghost sm" href={`/admin/orders/${o.id}/invoice?print=1`} target="_blank" rel="noopener">Invoice</a></span>
                    </div>
                    <div className="cu-items">{items.map((i) => (
                      <div key={i.id} className={i.status !== 'active' ? 'off' : ''}><img src={img(i.image)} alt="" /><span>{i.name}{i.size ? ` · ${i.size}` : ''} × {i.qty}<small>{fmt(i.unit_price * i.qty)}{i.status !== 'active' ? ` · ${i.status}` : ''}</small></span></div>))}
                    </div>
                  </article>);
              })}</div>
            ) : <p className="muted">No orders yet.</p>)}

            {tab === 'cancellations' && (c.cancellations.length ? (
              <div className="scroll"><table className="adm-table">
                <thead><tr><th>Requested</th><th>Order</th><th>Item</th><th>Reason</th><th>Decision</th><th>Note to customer</th><th>Decided</th></tr></thead>
                <tbody>{c.cancellations.map((r) => (
                  <tr key={r.id}><td>{when(r.created_at)}</td><td><Link to={`/admin/orders/${r.order_id}`}>{r.order_number}</Link></td>
                    <td>{r.item_name || <b>Whole order</b>}</td><td>{r.reason || '—'}{r.details ? <><br /><span className="muted small">{r.details}</span></> : null}</td>
                    <td><Pill s={r.status} /></td><td>{r.admin_note || <span className="muted">—</span>}</td><td>{when(r.decided_at)}</td></tr>))}</tbody>
              </table></div>
            ) : <p className="muted">No cancellation requests.</p>)}

            {tab === 'complaints' && (c.complaints.length ? (
              <div className="scroll"><table className="adm-table">
                <thead><tr><th>Raised</th><th>Complaint</th><th>Order</th><th>Item</th><th>Reason</th><th>Status</th></tr></thead>
                <tbody>{c.complaints.map((k) => (
                  <tr key={k.id}><td>{when(k.created_at)}</td><td><b>{k.complaint_number}</b>{k.details ? <><br /><span className="muted small">{k.details}</span></> : null}</td>
                    <td><Link to={`/admin/orders/${k.order_id}`}>{k.order_number}</Link></td><td>{k.item_name || '—'}</td>
                    <td>{REASONS[k.reason] || k.reason}</td><td><Pill s={k.status} /></td></tr>))}</tbody>
              </table></div>
            ) : <p className="muted">No complaints.</p>)}
          </>
        )}
      </State>
    </>
  );
}
