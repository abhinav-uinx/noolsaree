import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Page from '../components/AccountPage';
import Modal from '../components/Modal';
import { toast } from '../components/Toast';
import useStore from '../lib/useStore';

const STEPS = [['placed', 'Placed', 'placed_at'], ['confirmed', 'Confirmed', 'confirmed_at'], ['shipped', 'Shipped', 'shipped_at'], ['out_for_delivery', 'Out for delivery', 'out_for_delivery_at'], ['delivered', 'Delivered', 'delivered_at']];
const REASONS = { damaged: 'Damaged or torn', wrong_item: 'Wrong item received', colour_or_size: 'Colour or size not as shown', quality: 'Quality issue (weave, zari, fabric)', missing_item: 'Item missing from parcel', other: 'Something else' };
const CANCEL_REASONS = ['Ordered by mistake', 'Found a better price', 'Delivery is too late', 'Want to change size or colour', 'Changed my mind', 'Other'];
const WINDOW_MS = 2 * 24 * 3600 * 1000;
const d = (t, o) => (t ? new Date(t).toLocaleDateString('en-IN', o || { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const dt = (t) => (t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
const state = (o) => (['cancelled', 'returned'].includes(o.status) ? 'closed' : o.status === 'delivered' ? 'delivered' : 'active');

export default function Orders() {
  const NS = useStore();
  const [params] = useSearchParams();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all'); const [q, setQ] = useState('');
  const [dialog, setDialog] = useState(null);
  const placed = params.get('placed');
  const trackNo = params.get('track') || placed;
  const uid = NS.user?.id;

  const load = useCallback(async () => {
    if (!NS.sb || !uid) return;
    const r = await NS.sb.from('orders').select('*, ordered_items(*), complaints(*), cancellation_requests(*)').order('placed_at', { ascending: false });
    if (r.error) setError(r.error.message); else setOrders(r.data);
  }, [NS.sb, uid]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { // pick up status changes made by the shop while the page was open
    const again = () => { if (!document.hidden) load(); };
    window.addEventListener('focus', again); document.addEventListener('visibilitychange', again);
    const t = setInterval(again, 60000);
    return () => { window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again); clearInterval(t); };
  }, [load]);

  let body;
  if (!NS.sb) body = <p className="muted" style={{ marginTop: 30 }}>Loading…</p>;
  else if (!NS.user) body = <div className="empty" style={{ marginTop: 30 }}><h2>Sign in to see your orders</h2><Link className="btn" to="/login?next=/orders">Sign in</Link></div>;
  else if (error) body = <p className="err" style={{ marginTop: 30 }}>{error}</p>;
  else if (!orders) body = <p className="muted" style={{ marginTop: 30 }}>Loading your orders…</p>;
  else if (!orders.length) body = <div className="empty" style={{ marginTop: 30 }}><h2>No orders yet</h2><p className="muted">When you place an order it will appear here with tracking, cancellation and complaint options.</p><Link className="btn" to="/">Start shopping</Link></div>;
  else {
    const ql = q.trim().toLowerCase();
    const list = orders.filter((o) => (filter === 'all' || state(o) === filter) && (!ql || o.order_number.toLowerCase().includes(ql) || o.ordered_items.some((i) => i.name.toLowerCase().includes(ql))));
    const chip = (k, l) => <button className="chip" type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>;
    body = (
      <>
        <div className="tools">
          <input type="search" placeholder="Search by saree name or order number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search orders" />
          {chip('all', 'All')}{chip('active', 'On the way')}{chip('delivered', 'Delivered')}{chip('closed', 'Cancelled')}
        </div>
        <p className="muted" style={{ margin: '0 0 14px' }}>{list.length} {list.length === 1 ? 'order' : 'orders'}</p>
        {list.map((o) => <OrderCard key={o.id} o={o} NS={NS} track={trackNo === o.order_number} onCancel={(item) => setDialog({ type: 'cancel', o, item })} onComplain={(item) => setDialog({ type: 'complaint', o, item })} />)}
        {!list.length && <p className="muted">No orders match.</p>}
      </>
    );
  }
  return (
    <Page title="Your orders">
      <div className="eyebrow">Your account</div>
      <h1 className="pagetitle">Your orders</h1>
      {placed && <div className="ok-banner" role="status">Thank you! Order {placed} is placed. We’ll confirm it shortly — you can track it below.</div>}
      {body}
      {dialog?.type === 'cancel' && <CancelDialog {...dialog} NS={NS} onClose={() => setDialog(null)} onDone={() => { setDialog(null); load(); }} />}
      {dialog?.type === 'complaint' && <ComplaintDialog {...dialog} NS={NS} onClose={() => setDialog(null)} onDone={() => { setDialog(null); load(); }} />}
    </Page>
  );
}

function OrderCard({ o, NS, onCancel, onComplain, track }) {
  const [showTrack, setShowTrack] = useState(!!track);
  const ref = React.useRef(null);
  useEffect(() => { if (track && ref.current) ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [track]);
  const open = ['placed', 'confirmed'].includes(o.status);
  const pendingWhole = o.cancellation_requests.find((c) => c.status === 'pending' && !c.ordered_item_id);
  const wholeReqs = o.cancellation_requests.filter((c) => !c.ordered_item_id).sort((a, b) => b.id - a.id);
  const lastWhole = wholeReqs[0];
  const stepIdx = STEPS.findIndex((s) => s[0] === o.status);
  const wa = NS.whatsapp(`Hello Noolsaree, about my order ${o.order_number}:`);
  const head = o.status === 'delivered' ? <div className="st ok">Delivered {d(o.delivered_at, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
    : o.status === 'cancelled' ? <div className="st bad">Cancelled{o.cancelled_at ? ` on ${d(o.cancelled_at)}` : ''}</div>
      : o.status === 'returned' ? <div className="st bad">Returned</div>
        : <div className="st">Arriving by {d(o.expected_delivery, { weekday: 'short', day: 'numeric', month: 'short' })}</div>;
  const addr = [o.ship_line1, o.ship_line2, o.ship_city, `${o.ship_state} ${o.ship_pincode}`].filter(Boolean).join(', ');
  return (
    <article className="order" ref={ref} id={`order-${o.order_number}`}>
      <div className="ohead">
        <div>ORDER PLACED<b>{d(o.placed_at)}</b></div>
        <div>TOTAL<b>{NS.fmt(o.total)}</b></div>
        <div title={addr}>SHIP TO<b>{o.ship_name}, {o.ship_city}</b></div>
        <div>PAYMENT<b>{o.payment_method === 'cod' ? 'Cash on delivery' : 'UPI after confirmation'} · {o.payment_status}</b></div>
        <div className="num">ORDER # <b>{o.order_number}</b></div>
      </div>
      <div className="obody">
        {head}
        {showTrack && <Tracking o={o} onClose={() => setShowTrack(false)} />}
        {!showTrack && stepIdx >= 0 && <div className="track" aria-label="Order progress">{STEPS.map((s, i) => <div key={s[0]} className={i <= stepIdx ? 'on' : ''}>{s[1]}{o[s[2]] && <><br />{d(o[s[2]], { day: 'numeric', month: 'short' })}</>}</div>)}</div>}
        {!showTrack && (o.courier || o.tracking_number) && <p className="muted" style={{ margin: '8px 0 0' }}>Courier: <b>{o.courier}</b>{o.tracking_number && <> · Tracking no. <b>{o.tracking_number}</b></>}</p>}
        {lastWhole && <WholeCancelNote r={lastWhole} />}
        <div style={{ marginTop: 14 }}>{[...o.ordered_items].sort((a, b) => a.id - b.id).map((i) => <Item key={i.id} o={o} i={i} open={open} pendingWhole={!!pendingWhole} NS={NS} onCancel={onCancel} onComplain={onComplain} />)}</div>
      </div>
      <div className="ofoot">
        <span className="muted">Deliver to: {o.ship_name}, {addr} · {o.ship_phone}</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {o.status !== 'cancelled' && <button className="btn sm" type="button" aria-expanded={showTrack} onClick={() => setShowTrack(!showTrack)}>{showTrack ? 'Hide tracking' : 'Track order'}</button>}
          {open && !pendingWhole && <button className="btn ghost sm" type="button" onClick={() => onCancel(null)}>Cancel order</button>}
          {wa && <a className="btn sm wa" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp us</a>}
        </span>
      </div>
    </article>
  );
}

function Item({ o, i, open, pendingWhole, NS, onCancel, onComplain }) {
  const comp = o.complaints.filter((c) => c.ordered_item_id === i.id).sort((a, b) => b.id - a.id)[0];
  const canc = o.cancellation_requests.filter((c) => c.ordered_item_id === i.id).sort((a, b) => b.id - a.id)[0];
  const active = i.status === 'active';
  const deliveredAt = o.delivered_at ? new Date(o.delivered_at).getTime() : 0;
  const closes = deliveredAt + WINDOW_MS, inWindow = o.status === 'delivered' && deliveredAt && Date.now() <= closes;
  const compOpen = comp && ['open', 'in_review'].includes(comp.status);
  const iwa = NS.whatsapp(`Hello Noolsaree, about "${i.name}"${i.size ? ` (size ${i.size})` : ''} in order ${o.order_number}:`);
  const tone = (s) => (['approved', 'resolved'].includes(s) ? 'green' : s === 'rejected' ? 'red' : '');
  return (
    <div className="item">
      <img src={i.image} alt="" />
      <div>
        <div className="muted kicker">{i.type_label}</div>
        <h3>{i.name}</h3>
        <div className="muted" style={{ fontSize: 14 }}>Qty {i.qty}{i.size ? ` · Size ${i.size}` : ''}</div>
        <div style={{ marginTop: 4 }}><span className="price">{NS.fmt(i.line_total)}</span>{i.discount_pct > 0 && <> <span className="was">{NS.fmt(i.mrp * i.qty)}</span> <span className="tag">−{i.discount_pct}%</span></>}</div>
        <div>
          {!active && <span className="badge2 red">{i.status === 'cancelled' ? 'Cancelled' : i.status}</span>}
          {canc && <span className={`badge2 ${tone(canc.status)}`}>Cancellation {canc.status === 'pending' ? 'requested · awaiting review' : canc.status}{canc.admin_note ? ` — ${canc.admin_note}` : ''}</span>}
          {comp && <span className={`badge2 ${tone(comp.status)}`}>Complaint {comp.complaint_number} · {comp.status.replace('_', ' ')}{comp.resolution ? ` — ${comp.resolution}` : ''}</span>}
        </div>
        {o.status === 'delivered' && active && <div className="win">{inWindow ? `Complaint window open until ${dt(closes)}` : `Complaint window closed on ${dt(closes)}`}</div>}
      </div>
      <div className="acts2">
        {open && active && !(canc && canc.status === 'pending') && !pendingWhole && <button className="btn ghost" type="button" onClick={() => onCancel(i)}>Cancel this item</button>}
        {inWindow && active && !compOpen && <button className="btn" type="button" onClick={() => onComplain(i)}>Raise a complaint</button>}
        {iwa && <a className="btn ghost" href={iwa} target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a>}
        {i.product_id && NS.product(i.product_id) && <button className="btn ghost" type="button" onClick={async () => { const ok = await NS.addToCart(i.product_id, i.size || ''); toast(ok ? 'Added to bag' : 'Sorry, no more pieces in stock'); }}>Buy it again</button>}
      </div>
    </div>
  );
}

function CancelDialog({ o, item, NS, onClose, onDone }) {
  const [reason, setReason] = useState(CANCEL_REASONS[0]); const [details, setDetails] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    const r = await NS.sb.rpc('request_cancellation', { p_order: o.id, p_item: item ? item.id : null, p_reason: reason, p_details: details });
    if (r.error) { setErr(r.error.message); setBusy(false); return; }
    toast('Cancellation requested'); onDone();
  }
  return (
    <Modal title={item ? `Cancel ${item.name}?` : `Cancel order ${o.order_number}?`} onClose={onClose}>
      <p className="muted" style={{ margin: '0 0 14px' }}>The atelier reviews the request and confirms by phone or WhatsApp. Orders that have already shipped can’t be cancelled.</p>
      <div className="field"><label htmlFor="cr">Reason</label><select id="cr" value={reason} onChange={(e) => setReason(e.target.value)}>{CANCEL_REASONS.map((r) => <option key={r}>{r}</option>)}</select></div>
      <div className="field"><label htmlFor="cd">Anything else? (optional)</label><textarea id="cd" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} /></div>
      <div className="err" role="alert">{err}</div>
      <div style={{ display: 'flex', gap: 10 }}><button className="btn" type="button" disabled={busy} onClick={go}>Request cancellation</button><button className="btn ghost" type="button" onClick={onClose}>Keep it</button></div>
    </Modal>
  );
}

function ComplaintDialog({ item, NS, onClose, onDone }) {
  const [reason, setReason] = useState('damaged'); const [details, setDetails] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const wa = NS.whatsapp(`Hello Noolsaree, photos for my complaint about "${item.name}":`);
  async function go() {
    if (details.trim().length < 5) { setErr('Please describe the problem in a few words.'); return; }
    setBusy(true);
    const r = await NS.sb.rpc('raise_complaint', { p_item: item.id, p_reason: reason, p_details: details.trim() });
    if (r.error) { setErr(r.error.message); setBusy(false); return; }
    toast(`Complaint ${r.data} raised`); onDone();
  }
  return (
    <Modal title={`Complaint: ${item.name}`} onClose={onClose}>
      <p className="muted" style={{ margin: '0 0 14px' }}>Tell us what went wrong. Complaints can be raised within 2 days of delivery.</p>
      <div className="field"><label htmlFor="kr">What’s the problem?</label><select id="kr" value={reason} onChange={(e) => setReason(e.target.value)}>{Object.entries(REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div className="field"><label htmlFor="kd">Details</label><textarea id="kd" rows={4} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Describe the issue — where the damage is, what you expected…" /></div>
      {wa && <p className="muted" style={{ fontSize: 13, margin: '0 0 10px' }}>Photos help: after submitting, <a href={wa} target="_blank" rel="noopener noreferrer">send them on WhatsApp</a> with your complaint number.</p>}
      <div className="err" role="alert">{err}</div>
      <div style={{ display: 'flex', gap: 10 }}><button className="btn" type="button" disabled={busy} onClick={go}>Submit complaint</button><button className="btn ghost" type="button" onClick={onClose}>Cancel</button></div>
    </Modal>
  );
}

const TRACK_TEXT = {
  placed: 'We have your order and will confirm it shortly.',
  confirmed: 'Your order is confirmed and being packed with care.',
  shipped: 'Your parcel is with the courier.',
  out_for_delivery: 'Your parcel is out for delivery today.',
  delivered: 'Delivered. We hope you love it!',
};
const COURIER_LINKS = [
  [/delhivery/i, (n) => `https://www.delhivery.com/track/package/${encodeURIComponent(n)}`],
  [/ekart|flipkart/i, (n) => `https://ekartlogistics.com/shipmenttrack/${encodeURIComponent(n)}`],
  [/xpress\s*bees/i, (n) => `https://www.xpressbees.com/shipment/tracking?awbNo=${encodeURIComponent(n)}`],
  [/shiprocket/i, (n) => `https://shiprocket.co/tracking/${encodeURIComponent(n)}`],
  [/blue\s*dart/i, () => 'https://www.bluedart.com/tracking'],
  [/dtdc/i, () => 'https://www.dtdc.in/tracking.asp'],
  [/india\s*post|speed\s*post/i, () => 'https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx'],
  [/professional/i, () => 'https://www.tpcindia.com/'],
  [/st\s*courier/i, () => 'https://stcourier.com/track/shipment'],
];
const courierLink = (c, n) => { const m = COURIER_LINKS.find(([re]) => re.test(c || '')); return m && n ? m[1](n) : ''; };

/** Step-by-step tracking for one order. */
export function Tracking({ o, onClose }) {
  const returned = o.status === 'returned';
  const idx = STEPS.findIndex((s) => s[0] === o.status);
  const reached = returned ? STEPS.length - 1 : idx;
  const link = courierLink(o.courier, o.tracking_number);
  const copy = async () => { try { await navigator.clipboard.writeText(o.tracking_number); toast('Tracking number copied'); } catch { /* ignore */ } };
  return (
    <section className="trk" aria-label={`Tracking for order ${o.order_number}`}>
      <div className="trk-top">
        <div>
          <div className="trk-now">{returned ? 'Returned' : (STEPS[idx] || [])[1]}</div>
          <p className="muted">{returned ? 'This order was returned.' : TRACK_TEXT[o.status]}</p>
        </div>
        {o.expected_delivery && !['delivered', 'returned'].includes(o.status) && <div className="trk-eta">Expected by<b>{d(o.expected_delivery, { weekday: 'short', day: 'numeric', month: 'short' })}</b></div>}
      </div>
      <ol className="trk-steps">{STEPS.map((s, i) => {
        const done = i <= reached; const now = i === reached;
        return (
          <li key={s[0]} className={`${done ? 'done' : ''}${now ? ' now' : ''}`}>
            <span className="dot" aria-hidden="true">{done ? '✓' : ''}</span>
            <div><b>{s[1]}</b>{o[s[2]] ? <small>{dt(o[s[2]])}</small> : <small>{done ? '' : 'Pending'}</small>}
              {s[0] === 'shipped' && done && (o.courier || o.tracking_number) && (
                <div className="trk-courier">{o.courier && <span>{o.courier}</span>}{o.tracking_number && <><span>Tracking no. <b>{o.tracking_number}</b></span><button type="button" className="linkbtn" onClick={copy}>Copy</button></>}
                  {link && <a href={link} target="_blank" rel="noopener noreferrer">Track on {o.courier} ↗</a>}</div>)}
            </div>
          </li>);
      })}</ol>
      <button type="button" className="linkbtn" onClick={onClose}>Hide tracking</button>
    </section>
  );
}

const fullDT = (t) => (t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

/** Latest whole-order cancellation request and the shop's reply. */
function WholeCancelNote({ r }) {
  if (r.status === 'pending') return <div className="cnote wait"><b>Cancellation requested</b> · {r.reason || 'No reason given'} — we’ll reply soon.</div>;
  if (r.status === 'approved') return <div className="cnote ok"><b>Cancellation approved</b>{r.admin_note ? <> — <q>{r.admin_note}</q></> : null}<small>Any payment made will be refunded.</small></div>;
  return (
    <div className="cnote bad"><b>Cancellation request declined</b>{r.decided_at ? <span className="cwhen"> · {d(r.decided_at)}</span> : null}
      {r.admin_note ? <p>Message from Noolsaree: <q>{r.admin_note}</q></p> : null}
      <small>You can ask again with “Cancel order”, or message us on WhatsApp.</small></div>
  );
}
