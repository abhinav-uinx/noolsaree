import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Page from '../components/Layout';
import useStore from '../lib/useStore';
import PhoneInput from '../components/PhoneInput';
import { cleanLocal, joinPhone, phoneProblem, splitPhone } from '../lib/phone';

const STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
const COUNTRY_NAMES = ['India', 'Saudi Arabia', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Oman', 'Bahrain', 'Singapore', 'Malaysia', 'United Kingdom', 'United States', 'Australia'];
const saved = () => { try { return JSON.parse(localStorage.getItem('ns_addr') || '{}'); } catch { return {}; } };

export default function Checkout() {
  const NS = useStore();
  const nav = useNavigate();
  const [a, setA] = useState(() => ({ name: '', phone: '', country: 'India', line1: '', line2: '', city: '', state: '', pincode: '', ...saved() }));
  const [note, setNote] = useState(''); const [pay, setPay] = useState('cod');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setA({ ...a, [k]: e.target.value });
  React.useEffect(() => { if (NS.profile) setA((x) => ({ ...x, name: x.name || NS.profile.name, phone: x.phone || NS.profile.phone })); }, [NS.profile]);
  const ph = splitPhone(a.phone);
  const [phIso, setPhIso] = useState(null);           // the country picked here (keeps the choice while typing)
  const iso = phIso || ph.iso;
  const setPhone = (nextIso, local) => { setPhIso(nextIso); setA((x) => ({ ...x, phone: local ? joinPhone(nextIso, local) : '', _local: local })); };
  const local = cleanLocal(iso, a._local !== undefined ? a._local : ph.local);

  const inIndia = (a.country || '').trim().toLowerCase() === 'india';

  if (!NS.sb || !NS.catalog) return <Page title="Checkout"><h1 className="pagetitle">Checkout</h1><p className="muted" style={{ marginTop: 20 }}>Loading…</p></Page>;
  if (!NS.user) return <Page title="Checkout"><div className="empty" style={{ marginTop: 30 }}><h2>Sign in to place your order</h2><p className="muted">Your bag is kept — sign in and you’ll come straight back here.</p><Link className="btn" to="/login?next=/checkout">Sign in or create account</Link></div></Page>;
  const lines = NS.cart.map((c) => ({ c, p: NS.product(c.product_id) })).filter((x) => x.p && x.p.active !== false);
  if (!lines.length) return <Page title="Checkout"><div className="empty" style={{ marginTop: 30 }}><h2>Your bag is empty</h2><Link className="btn" to="/">Browse silks</Link></div></Page>;
  let mrp = 0, total = 0;
  lines.forEach(({ c, p }) => { mrp += p.price * c.qty; total += NS.effective(p).price * c.qty; });

  async function place(e) {
    e.preventDefault();
    const pp = phoneProblem(iso, local);
    if (pp) { setErr(pp); return; }
    const ship = Object.fromEntries(Object.entries({ ...a, phone: joinPhone(iso, local) }).filter(([k]) => !k.startsWith('_')).map(([k, v]) => [k, String(v || '').trim()]));
    for (const [k, label] of [['name', 'your name'], ['phone', 'a mobile number'], ['country', 'the country'], ['line1', 'the address'], ['city', 'the city'], ['state', 'the state'], ['pincode', 'the PIN / postal code']]) {
      if (!ship[k]) { setErr(`Please enter ${label}.`); return; }
    }
    if (inIndia && !/^[1-9][0-9]{5}$/.test(ship.pincode)) { setErr('Enter a valid 6-digit PIN code.'); return; }
    ship.line2 = '';  // single "Address" box
    setErr(''); setBusy(true);
    const r = await NS.sb.rpc('place_order', { p_ship: ship, p_note: note, p_payment: pay });
    if (r.error) { setBusy(false); setErr(r.error.message); return; }
    try { localStorage.setItem('ns_addr', JSON.stringify(ship)); } catch { /* ignore */ }
    await NS.reloadCart();
    nav('/orders?placed=' + encodeURIComponent(r.data.order_number));
  }
  const F = ({ id, label, ...rest }) => <div className="field"><label htmlFor={id}>{label}</label><input id={id} value={a[id] || ''} onChange={set(id)} {...rest} /></div>;
  return (
    <Page title="Checkout">
      <div className="eyebrow">Checkout</div>
      <h1 className="pagetitle">Where should we send it?</h1>
      <form className="cogrid" onSubmit={place} noValidate>
        <div className="box">
          <h2 style={{ fontSize: 24 }}>Delivery address</h2>
          <div className="two" style={{ marginTop: 14 }}>
            {F({ id: 'name', label: 'Full name', autoComplete: 'name' })}
            <PhoneInput id="phone" label="Mobile number (for delivery & WhatsApp)" iso={iso} local={local} onChange={setPhone} />
          </div>
          <div className="field"><label htmlFor="country">Country</label>
            <input id="country" list="ns-countries" value={a.country || ''} onChange={(e) => setA({ ...a, country: e.target.value, state: e.target.value.trim().toLowerCase() === 'india' ? a.state : '' })} autoComplete="country-name" />
            <datalist id="ns-countries">{COUNTRY_NAMES.map((c) => <option key={c} value={c} />)}</datalist></div>
          {F({ id: 'line1', label: 'Address (house / flat, street, area, landmark)', autoComplete: 'street-address' })}
          <div className="two">
            {F({ id: 'city', label: 'City / town', autoComplete: 'address-level2' })}
            {F({ id: 'pincode', label: inIndia ? 'PIN code' : 'Postal code', inputMode: inIndia ? 'numeric' : 'text', autoComplete: 'postal-code', maxLength: inIndia ? 6 : 12 })}
          </div>
          {inIndia
            ? <div className="field"><label htmlFor="state">State</label><select id="state" value={a.state} onChange={set('state')}><option value="">Choose state</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></div>
            : F({ id: 'state', label: 'State / region' })}
          <div className="field"><label htmlFor="note">Note for the atelier (optional)</label><textarea id="note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Blouse measurements, delivery time, gift note…" /></div>
          <h2 style={{ fontSize: 24, marginTop: 10 }}>Payment</h2>
          <div className="paychoice">
            <label><input type="radio" name="pay" checked={pay === 'cod'} onChange={() => setPay('cod')} /><span><b>Cash on delivery</b><small>Pay when the parcel arrives.</small></span></label>
            <label><input type="radio" name="pay" checked={pay === 'upi_on_confirmation'} onChange={() => setPay('upi_on_confirmation')} /><span><b>UPI after confirmation</b><small>We call to confirm, then share a UPI request.</small></span></label>
          </div>
        </div>
        <aside className="box sum">
          <h2 style={{ fontSize: 24 }}>Order summary</h2>
          <div style={{ marginTop: 10 }}>{lines.map(({ c, p }) => (
            <div className="it" key={p.id + c.size}><img src={p.image} alt="" /><div><b>{p.name}</b><br /><span className="muted">Qty {c.qty}{c.size ? ` · Size ${c.size}` : ''}</span></div><span className="price">{NS.fmt(NS.effective(p).price * c.qty)}</span></div>))}</div>
          <div className="row" style={{ marginTop: 10 }}><span>Items (MRP)</span><span>{NS.fmt(mrp)}</span></div>
          {mrp - total > 0 && <div className="row" style={{ color: 'var(--ok)' }}><span>Discount</span><span>− {NS.fmt(mrp - total)}</span></div>}
          <div className="row"><span>Delivery</span><span>Free</span></div>
          <div className="row tot"><span>Total</span><span>{NS.fmt(total)}</span></div>
          <div className="err" role="alert">{err}</div>
          <button className="btn" type="submit" disabled={busy} style={{ width: '100%', marginTop: 12 }}>{busy ? 'Placing order…' : 'Place order'}</button>
          <p className="muted" style={{ fontSize: 12, margin: '10px 0 0' }}>Expected delivery in about 7 days. You can request a cancellation until the order ships, and raise a complaint within 2 days of delivery.</p>
        </aside>
      </form>
    </Page>
  );
}
