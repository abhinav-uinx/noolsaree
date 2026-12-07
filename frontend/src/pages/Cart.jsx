import React from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/AccountPage';
import Price from '../components/Price';
import { toast } from '../components/Toast';
import useStore from '../lib/useStore';

export default function Cart() {
  const NS = useStore();
  const body = () => {
    if (!NS.catalog) return <div className="empty" style={{ marginTop: 30 }}><h2>Loading your bag…</h2><p className="muted">If this stays, check your internet connection.</p></div>;
    const lines = NS.cart.map((c) => ({ c, p: NS.product(c.product_id) })).filter((x) => x.p);
    if (!lines.length) return <div className="empty" style={{ marginTop: 30 }}><h2>Your bag is empty</h2><p className="muted">Add a silk from the rack, a look or the bridal room.</p><Link className="btn" to="/">Browse silks</Link></div>;
    let sub = 0, saved = 0;
    lines.forEach(({ c, p }) => { const e = NS.effective(p); sub += e.price * c.qty; if (e.was) saved += (e.was - e.price) * c.qty; });
    const inBag = new Set(NS.cart.map((c) => c.product_id));
    const pairs = [];
    lines.forEach(({ p }) => NS.linked(p.id).forEach((q) => { if (!inBag.has(q.id) && q.active !== false && !pairs.some((x) => x.id === q.id)) pairs.push(q); }));
    return (
      <>
        <div className="cartgrid">
          <div>
            {lines.map(({ c, p }) => (
              <div className="line" key={p.id + c.size}>
                <img src={p.image} alt={p.name} />
                <div>
                  <div className="muted kicker">{p.type_label || p.kind}{c.size ? ` · Size ${c.size}` : ''}</div>
                  <h3>{p.name}</h3>
                  <div className="qty" role="group" aria-label={`Quantity for ${p.name}`}>
                    <button type="button" aria-label="One fewer" onClick={() => NS.setQty(p.id, c.size, c.qty - 1)}>−</button>
                    <span>{c.qty}</span>
                    <button type="button" aria-label="One more" onClick={() => NS.setQty(p.id, c.size, c.qty + 1)}>+</button>
                  </div>
                  <button className="rm" type="button" onClick={async () => { await NS.removeFromCart(p.id, c.size); toast('Removed from bag'); }}>Remove</button>
                </div>
                <div className="p" style={{ textAlign: 'right' }}><Price product={p} /></div>
              </div>
            ))}
          </div>
          <aside className="sum">
            <h2 style={{ fontSize: 26 }}>Summary</h2>
            <div className="row" style={{ marginTop: 12 }}><span>Items</span><span className="price">{NS.cartCount()}</span></div>
            <div className="row"><span>Subtotal</span><span className="price">{NS.fmt(sub)}</span></div>
            {saved > 0 && <div className="row" style={{ color: 'var(--ok)' }}><span>You save</span><span className="price">{NS.fmt(saved)}</span></div>}
            <div className="row"><span>Shipping</span><span>Free in India</span></div>
            <div className="row tot"><span>Total</span><span className="price">{NS.fmt(sub)}</span></div>
            <Link className="btn" to="/checkout" style={{ width: '100%', marginTop: 16 }}>Proceed to checkout</Link>
            <p className="muted" style={{ fontSize: 13, margin: '12px 0 0' }}>Cash on delivery or UPI after the atelier confirms by phone. Online card payment isn’t switched on yet.</p>
          </aside>
        </div>
        {pairs.length > 0 && (
          <section className="pairs">
            <div className="eyebrow">Pairs with your bag</div>
            <h2 style={{ marginTop: 12, fontSize: 32 }}>Ornaments &amp; blouses chosen for these silks</h2>
            <div className="pgrid">
              {pairs.slice(0, 8).map((q) => (
                <div className="pc" key={q.id}><img src={q.image} alt={q.name} /><div><b>{q.name}</b><Price product={q} /><br />
                  <button className="btn sm" type="button" style={{ marginTop: 10 }} onClick={async () => { const ok = await NS.addToCart(q.id); toast(ok ? 'Added to bag' : 'Sorry, no more pieces in stock'); }}>Add</button></div></div>
              ))}
            </div>
          </section>
        )}
      </>
    );
  };
  return <Page title="Your bag"><div className="eyebrow">Your bag</div><h1 className="pagetitle">Chosen with care.</h1>{body()}</Page>;
}
