import React from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/AccountPage';
import Price from '../components/Price';
import { toast } from '../components/Toast';
import useStore from '../lib/useStore';

export default function Liked() {
  const NS = useStore();
  const items = NS.catalog ? NS.wish.map(NS.product).filter(Boolean) : [];
  return (
    <Page title="Liked">
      <div className="eyebrow">Liked</div>
      <h1 className="pagetitle">Silks you kept an eye on.</h1>
      {!NS.catalog ? <p className="muted" style={{ marginTop: 30 }}>Loading…</p> : !items.length ? (
        <div className="empty" style={{ marginTop: 30 }}><h2>Nothing liked yet</h2><p className="muted">Tap the heart on any silk to keep it here.</p><Link className="btn" to="/">Browse silks</Link></div>
      ) : (
        <>
          <p className="muted" style={{ marginTop: 12 }}>{items.length} {items.length === 1 ? 'piece' : 'pieces'}{!NS.user && <> · saved in this browser — <Link to="/login">sign in</Link> to keep them everywhere</>}</p>
          <div className="lgrid">
            {items.map((p) => { const inBag = NS.inCart(p.id); return (
              <article className="card" key={p.id}>
                <div className="ph"><img src={p.image} alt={p.name} />
                  <button className="un" type="button" aria-label={`Unlike ${p.name}`} onClick={async () => { await NS.toggleWish(p.id); toast('Removed from liked'); }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.1 3.3 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.7 0 6 3.6 4.5 7.3C19.5 16.4 12 21 12 21z" /></svg>
                  </button></div>
                <div className="bd">
                  <div className="muted kicker">{p.type_label || p.kind}</div>
                  <h3>{p.name}</h3>
                  <div><Price product={p} /></div>
                  <button className={`btn sm ${inBag ? 'ghost' : ''}`} type="button" aria-pressed={inBag} onClick={async () => { const on = await NS.toggleCart(p.id); toast(on === 'soldout' ? 'Sorry, no more pieces in stock' : on ? 'Added to bag' : 'Removed from bag'); }}>{inBag ? 'In bag · remove' : 'Move to bag'}</button>
                </div>
              </article>); })}
          </div>
        </>
      )}
    </Page>
  );
}
