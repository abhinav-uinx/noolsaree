import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import useLoad from '../components/useLoad';
import { ORDER_STATUS, PageHead, Pill, State, day, fmt, waTo, when } from '../components/ui';
import { toast } from '../../components/Toast';
import { img } from '../sarees/SareeList';

export default function OrderDetail() {
  const { id } = useParams();
  const { data: o, error, loading, setData } = useLoad(`/api/admin/orders/${id}`);
  const [f, setF] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { if (o) setF({ status: o.status, payment_status: o.payment_status, courier: o.courier, tracking_number: o.tracking_number, expected_delivery: o.expected_delivery || '', admin_note: o.admin_note }); }, [o]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    if (f.status === 'cancelled' && o.status !== 'cancelled' && !window.confirm('Cancel the whole order? All its items will be marked cancelled.')) return;
    try { setData(await api(`/api/admin/orders/${id}`, { method: 'PATCH', body: { ...f, expected_delivery: f.expected_delivery || null } })); setErr(''); toast('Order saved'); }
    catch (e) { setErr(e.message); }
  }
  async function itemStatus(item, status) {
    try { await api(`/api/admin/orders/items/${item.id}`, { method: 'PATCH', body: { status } }); setData(await api(`/api/admin/orders/${id}`)); toast('Item updated'); }
    catch (e) { toast(e.message); }
  }
  const steps = o ? [['Placed', o.placed_at], ['Confirmed', o.confirmed_at], ['Shipped', o.shipped_at], ['Out for delivery', o.out_for_delivery_at], ['Delivered', o.delivered_at], ['Cancelled', o.cancelled_at]].filter((s) => s[1]) : [];
  const wa = o && waTo(o.ship_phone, `Hello ${o.ship_name}, this is Noolsaree about your order ${o.order_number}.\n\n${orderSummary(o)}`);
  return (
    <>
      <PageHead title={o ? `Order ${o.order_number}` : 'Order'} sub={<Link to="/admin/orders">← All orders</Link>}>
        {o && <a className="btn sm" href={`/admin/orders/${o.id}/invoice?print=1`} target="_blank" rel="noopener">Print invoice</a>}
        {wa && <a className="btn ghost sm wa-out" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp customer</a>}
      </PageHead>
      <State loading={loading && !o} error={error}>
        {o && f && (
          <>
            <NextStep o={o} onDone={(row) => { setData(row); }} />
            <div className="adm-cols">
              <section className="adm-card">
                <h2>Customer &amp; delivery</h2>
                <p><b>{o.customers?.name}</b> · {o.customers?.email}</p>
                <p><b>{o.ship_name}</b> · {o.ship_phone}<br />{[o.ship_line1, o.ship_line2, o.ship_city, `${o.ship_state} ${o.ship_pincode}`, o.ship_country].filter(Boolean).join(', ')}</p>
                {o.note && <p className="note-box"><b>Customer note:</b> {o.note}</p>}
                <p className="muted small">{steps.map((s) => `${s[0]} ${when(s[1])}`).join(' → ')} · expected {day(o.expected_delivery)}</p>
              </section>
              <section className="adm-card">
                <h2>Status</h2>
                <div className="grid2">
                  <div className="field"><label htmlFor="ost">Order status</label><select id="ost" value={f.status} onChange={set('status')}>{Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                  <div className="field"><label htmlFor="opay">Payment</label><select id="opay" value={f.payment_status} onChange={set('payment_status')}>{['pending', 'paid', 'refunded'].map((s) => <option key={s}>{s}</option>)}</select></div>
                  <div className="field"><label htmlFor="ocour">Courier</label><input id="ocour" value={f.courier} onChange={set('courier')} placeholder="Delhivery, India Post…" /></div>
                  <div className="field"><label htmlFor="otrk">Tracking number</label><input id="otrk" value={f.tracking_number} onChange={set('tracking_number')} /></div>
                  <div className="field"><label htmlFor="oexp">Expected delivery</label><input id="oexp" type="date" value={f.expected_delivery} onChange={set('expected_delivery')} /></div>
                  <div className="field"><label htmlFor="onote">Internal note (not shown to the customer)</label><input id="onote" value={f.admin_note} onChange={set('admin_note')} /></div>
                </div>
                <div className="err" role="alert">{err}</div>
                <button className="btn" type="button" onClick={save}>Save order</button>
                <p className="muted small">Marking “Delivered” starts the customer’s 2-day complaint window.</p>
              </section>
            </div>
            <section className="adm-card">
              <h2>Items</h2>
              <div className="scroll"><table className="adm-table">
                <thead><tr><th /><th>Item</th><th>Qty</th><th>Price</th><th>Line total</th><th>Item status</th></tr></thead>
                <tbody>{o.ordered_items.map((i) => (
                  <tr key={i.id}><td><img className="thumb" src={img(i.image)} alt="" /></td>
                    <td><b>{i.name}</b><br /><span className="muted small">{i.sku}{i.size ? ` · size ${i.size}` : ''}</span></td>
                    <td>{i.qty}</td><td>{fmt(i.unit_price)}{i.discount_pct > 0 && <><br /><span className="muted small">MRP {fmt(i.mrp)} · −{i.discount_pct}%</span></>}</td>
                    <td className="price">{fmt(i.line_total)}</td>
                    <td><select value={i.status} onChange={(e) => itemStatus(i, e.target.value)} aria-label={`Status of ${i.name}`}>{['active', 'cancelled', 'returned', 'replaced'].map((s) => <option key={s}>{s}</option>)}</select></td></tr>))}</tbody>
              </table></div>
              <p style={{ textAlign: 'right' }}>MRP {fmt(o.subtotal)} · discount {fmt(o.discount)} · <b style={{ fontSize: 18 }}>Total {fmt(o.total)}</b></p>
              {(o.complaints.length > 0 || o.cancellation_requests.length > 0) && (
                <p>{o.complaints.map((k) => <Pill key={k.id} s={k.status}>{`Complaint ${k.complaint_number} · ${k.status}`}</Pill>)}
                  {o.cancellation_requests.map((r) => <Pill key={r.id} s={r.status}>{`Cancellation · ${r.status}`}</Pill>)}{' '}
                  <Link to="/admin/complaints">Complaints</Link> · <Link to="/admin/cancellations">Cancellations</Link></p>)}
            </section>
            {o.cancellation_requests.length > 0 && <CancelHistory o={o} />}
          </>
        )}
      </State>
    </>
  );
}

/** The order's products as plain text for WhatsApp messages. */
const orderSummary = (o) => {
  const items = (o.ordered_items || []).filter((i) => i.status === 'active');
  const lines = items.map((i, n) => `${n + 1}. ${i.name}${i.size ? ` (size ${i.size})` : ''} × ${i.qty} — ${fmt(i.unit_price * i.qty)}`);
  return `Your order:\n${lines.join('\n')}\nTotal: ${fmt(o.total)} · ${o.payment_method === 'cod' ? 'Cash on delivery' : 'UPI'}`;
};

const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const NEXT = {
  placed: { to: 'confirmed', title: 'New order — confirm it', btn: 'Confirm order', help: 'Call or WhatsApp the customer if needed, then confirm. The customer sees “Confirmed” with the expected delivery date.' },
  confirmed: { to: 'shipped', title: 'Confirmed — ship it', btn: 'Mark as shipped', help: 'Add the courier and tracking number so the customer can track the parcel.' },
  shipped: { to: 'out_for_delivery', title: 'Shipped — on the way', btn: 'Mark out for delivery', help: 'Use this when the courier says the parcel is out for delivery today.' },
  out_for_delivery: { to: 'delivered', title: 'Out for delivery', btn: 'Mark as delivered', help: 'Marking delivered starts the customer’s 2-day complaint window.' },
};
const WA_TEXT = {
  confirmed: (o) => `Hello ${o.ship_name}, your Noolsaree order ${o.order_number} is confirmed. Expected delivery: ${day(o.expected_delivery)}. Track it any time under “Your orders”.`,
  shipped: (o) => `Hello ${o.ship_name}, your Noolsaree order ${o.order_number} has been shipped${o.courier ? ` via ${o.courier}` : ''}${o.tracking_number ? ` (tracking no. ${o.tracking_number})` : ''}.`,
  out_for_delivery: (o) => `Hello ${o.ship_name}, your Noolsaree order ${o.order_number} is out for delivery today.`,
  delivered: (o) => `Hello ${o.ship_name}, your Noolsaree order ${o.order_number} has been delivered. We hope you love it!`,
};

/** One clear button for the next step of the order, with the details that step needs. */
function NextStep({ o, onDone }) {
  const step = NEXT[o.status];
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [sent, setSent] = useState(null); // status just set → offer a WhatsApp update
  useEffect(() => { setF({ expected_delivery: o.expected_delivery || plusDays(7), courier: o.courier || '', tracking_number: o.tracking_number || '', paid: o.payment_method === 'cod' }); setErr(''); }, [o.id, o.status]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function go(to) {
    if (busy) return;
    const body = { status: to };
    if (to === 'confirmed') body.expected_delivery = f.expected_delivery || null;
    if (to === 'shipped') {
      if (!f.courier.trim() || !f.tracking_number.trim()) { setErr('Add the courier and tracking number.'); return; }
      Object.assign(body, { courier: f.courier.trim(), tracking_number: f.tracking_number.trim(), expected_delivery: f.expected_delivery || null });
    }
    if (to === 'delivered' && f.paid) body.payment_status = 'paid';
    if (to === 'cancelled' && !window.confirm(`Cancel order ${o.order_number}? All its items will be marked cancelled.`)) return;
    setBusy(true); setErr('');
    try {
      const row = await api(`/api/admin/orders/${o.id}`, { method: 'PATCH', body });
      toast(to === 'cancelled' ? 'Order cancelled' : `Order ${ORDER_STATUS[to].toLowerCase()}`);
      setSent(to); onDone(row);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }

  const wa = sent && WA_TEXT[sent] && waTo(o.ship_phone, `${WA_TEXT[sent](o)}\n\n${orderSummary(o)}`);
  if (!step) {
    return wa ? <section className="adm-card next-step done"><b>Done.</b> <a className="btn sm wa-out" href={wa} target="_blank" rel="noopener noreferrer">Tell the customer on WhatsApp</a></section> : null;
  }
  return (
    <section className="adm-card next-step">
      <div className="ns-head"><div><span className="ns-kicker">Next step</span><h2>{step.title}</h2><p className="muted small">{step.help}</p></div>
        {wa && <a className="btn ghost sm wa-out" href={wa} target="_blank" rel="noopener noreferrer">Tell the customer on WhatsApp</a>}</div>
      <div className="ns-row">
        {(o.status === 'placed' || o.status === 'confirmed') && <div className="field"><label htmlFor="nsExp">Expected delivery</label><input id="nsExp" type="date" value={f.expected_delivery || ''} onChange={set('expected_delivery')} /></div>}
        {o.status === 'confirmed' && <>
          <div className="field"><label htmlFor="nsCour">Courier</label><input id="nsCour" list="couriers" value={f.courier || ''} onChange={set('courier')} placeholder="Delhivery" /></div>
          <div className="field"><label htmlFor="nsTrk">Tracking number</label><input id="nsTrk" value={f.tracking_number || ''} onChange={set('tracking_number')} /></div>
          <datalist id="couriers">{['Delhivery', 'India Post', 'Blue Dart', 'DTDC', 'Ekart', 'XpressBees', 'Shiprocket', 'Professional Couriers', 'ST Courier'].map((c) => <option key={c} value={c} />)}</datalist>
        </>}
        {o.status === 'out_for_delivery' && o.payment_status !== 'paid' && <label className="checkline"><input type="checkbox" checked={!!f.paid} onChange={set('paid')} /> Payment received{o.payment_method === 'cod' ? ' (cash on delivery)' : ''}</label>}
        <div className="ns-btns">
          <button className="btn" type="button" disabled={busy} onClick={() => go(step.to)}>{busy ? 'Saving…' : step.btn}</button>
          {(o.status === 'placed' || o.status === 'confirmed') && <button className="btn ghost danger sm" type="button" disabled={busy} onClick={() => go('cancelled')}>Cancel order</button>}
        </div>
      </div>
      {err && <div className="err" role="alert">{err}</div>}
    </section>
  );
}

/** Every cancellation request on this order with the decision and note (admins only). */
function CancelHistory({ o }) {
  const names = new Map(o.ordered_items.map((i) => [i.id, i.name]));
  const list = [...o.cancellation_requests].sort((a, b) => b.id - a.id);
  return (
    <section className="adm-card">
      <h2>Cancellation requests <span className="muted" style={{ fontSize: 15 }}>({list.length})</span></h2>
      <div className="scroll"><table className="adm-table">
        <thead><tr><th>Requested</th><th>Item</th><th>Reason</th><th>Decision</th><th>Note to customer</th><th>Decided</th></tr></thead>
        <tbody>{list.map((r) => (
          <tr key={r.id}>
            <td>{when(r.created_at)}</td>
            <td>{r.ordered_item_id ? names.get(r.ordered_item_id) || 'Item' : <b>Whole order</b>}</td>
            <td>{r.reason || '—'}{r.details ? <><br /><span className="muted small">{r.details}</span></> : null}</td>
            <td><Pill s={r.status} /></td>
            <td>{r.admin_note || <span className="muted">—</span>}</td>
            <td>{r.decided_at ? when(r.decided_at) : r.status === 'pending' ? <Link to="/admin/cancellations">Decide →</Link> : '—'}</td>
          </tr>))}</tbody>
      </table></div>
    </section>
  );
}
