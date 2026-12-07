import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import Logo from '../../components/Logo';
import './invoice.css';

const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
const date = (t) => (t ? new Date(t).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const PAY = { cod: 'Cash on delivery', upi_on_confirmation: 'UPI (on confirmation)' };
const PAY_STATUS = { pending: 'Pending', paid: 'Paid', refunded: 'Refunded' };
const ITEM_NOTE = { cancelled: 'Cancelled', returned: 'Returned', replaced: 'Replaced' };

/** A4 invoice for one order — print it or "Save as PDF" from the print dialog. */
export default function Invoice() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const [o, setO] = useState(null); const [shop, setShop] = useState({}); const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([api(`/api/admin/orders/${id}`), api('/api/admin/settings').catch(() => ({}))])
      .then(([order, s]) => { setO(order); setShop((s && s.contact) || {}); })
      .catch((e) => setErr(e.message));
  }, [id]);

  useEffect(() => {
    if (!o) return undefined;
    const old = document.title;
    document.title = `Invoice ${o.order_number} - Noolsaree`; // becomes the PDF file name
    if (params.get('print') === '1') setTimeout(() => window.print(), 400);
    return () => { document.title = old; };
  }, [o]);

  if (err) return <div className="inv-wrap"><p className="inv-err">{err} <Link to="/admin/orders">Back to orders</Link></p></div>;
  if (!o) return <div className="inv-wrap"><p className="inv-load">Preparing invoice…</p></div>;

  const items = o.ordered_items || [];
  const active = items.filter((i) => i.status === 'active');
  const mrpTotal = active.reduce((s, i) => s + i.mrp * i.qty, 0);
  const itemsTotal = active.reduce((s, i) => s + i.unit_price * i.qty, 0);
  const lineDisc = mrpTotal - itemsTotal;
  const addr = [o.ship_line1, o.ship_line2, o.ship_city, `${o.ship_state} ${o.ship_pincode}`, o.ship_country].filter((x) => x && x.trim());
  const shopName = shop.business_name || 'Noolsaree';

  return (
    <div className="inv-wrap">
      <div className="inv-bar no-print">
        <Link to={`/admin/orders/${o.id}`} className="inv-back">← Back to order</Link>
        <span>Tip: choose “Save as PDF” as the printer to keep a copy.</span>
        <button type="button" className="inv-btn" onClick={() => window.print()}>Print / Save PDF</button>
      </div>

      <article className="inv-page">
        <header className="inv-head">
          <div className="inv-brand">
            <div className="inv-logo"><Logo width={104} id="invLogo" /><b>SAREE’S</b></div>
            <div className="inv-shop">
              <strong>{shopName}</strong>
              {shop.address && <span>{shop.address}</span>}
              <span>{[shop.phone, shop.email].filter(Boolean).join(' · ')}</span>
              {shop.gstin && <span>GSTIN: {shop.gstin}</span>}
            </div>
          </div>
          <div className="inv-title">
            <h1>Invoice</h1>
            <table className="inv-meta"><tbody>
              <tr><th>Invoice no.</th><td>INV-{o.order_number}</td></tr>
              <tr><th>Order no.</th><td>{o.order_number}</td></tr>
              <tr><th>Order date</th><td>{date(o.placed_at)}</td></tr>
              <tr><th>Invoice date</th><td>{date(new Date())}</td></tr>
            </tbody></table>
          </div>
        </header>

        <section className="inv-parties">
          <div>
            <h3>Bill to</h3>
            <p><b>{o.customers?.name || o.ship_name}</b><br />{o.customers?.email}{o.customers?.phone ? <><br />{o.customers.phone}</> : null}</p>
          </div>
          <div>
            <h3>Ship to</h3>
            <p><b>{o.ship_name}</b><br />{addr.join(', ')}<br />Phone: {o.ship_phone}</p>
          </div>
          <div>
            <h3>Payment</h3>
            <p>{PAY[o.payment_method] || o.payment_method}<br />Status: <b>{PAY_STATUS[o.payment_status] || o.payment_status}</b>
              {o.tracking_number ? <><br />{o.courier} {o.tracking_number}</> : null}</p>
          </div>
        </section>

        <table className="inv-items">
          <thead><tr><th>#</th><th>Item</th><th>Size</th><th className="r">Qty</th><th className="r">MRP</th><th className="r">Disc.</th><th className="r">Price</th><th className="r">Amount</th></tr></thead>
          <tbody>{items.map((i, n) => {
            const off = i.status !== 'active';
            return (
              <tr key={i.id} className={off ? 'off' : ''}>
                <td>{n + 1}</td>
                <td><b>{i.name}</b><small>{[i.type_label, i.sku].filter(Boolean).join(' · ')}{off ? ` · ${ITEM_NOTE[i.status] || i.status}` : ''}</small></td>
                <td>{i.size || '—'}</td>
                <td className="r">{i.qty}</td>
                <td className="r">{inr(i.mrp)}</td>
                <td className="r">{i.discount_pct ? `${i.discount_pct}%` : '—'}</td>
                <td className="r">{inr(i.unit_price)}</td>
                <td className="r">{off ? inr(0) : inr(i.unit_price * i.qty)}</td>
              </tr>);
          })}</tbody>
        </table>

        <section className="inv-bottom">
          <div className="inv-notes">
            {o.note && <p><b>Customer note:</b> {o.note}</p>}
            <p>All prices are in Indian Rupees and include applicable taxes.</p>
            <p>Thank you for choosing handwoven silk. Every thread remembers the hand that wove it.</p>
          </div>
          <table className="inv-totals"><tbody>
            <tr><th>Total MRP</th><td>{inr(mrpTotal)}</td></tr>
            {lineDisc > 0 && <tr><th>Discount on MRP</th><td>− {inr(lineDisc)}</td></tr>}
            {o.discount > 0 && <tr><th>Order discount</th><td>− {inr(o.discount)}</td></tr>}
            <tr><th>Shipping</th><td>{o.shipping ? inr(o.shipping) : 'Free'}</td></tr>
            <tr className="grand"><th>Total</th><td>{inr(o.total)}</td></tr>
            <tr className="paid"><th>{o.payment_status === 'paid' ? 'Paid' : 'Amount due'}</th><td>{o.payment_status === 'paid' ? inr(o.total) : o.payment_status === 'refunded' ? 'Refunded' : inr(o.total)}</td></tr>
          </tbody></table>
        </section>

        <footer className="inv-foot">This is a computer-generated invoice and does not need a signature.</footer>
      </article>
    </div>
  );
}
