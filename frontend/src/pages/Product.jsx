import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Page from '../components/Layout';
import Price from '../components/Price';
import { toast } from '../components/Toast';
import useStore from '../lib/useStore';
import { SIZES, categoryOf, imgSrc, needsSize, productUrl } from '../lib/catalog';

export default function Product() {
  const NS = useStore();
  const { sku } = useParams();
  const nav = useNavigate();
  const loc = useLocation();
  const goBack = () => (loc.key !== 'default' ? nav(-1) : nav('/collections'));
  const p = NS.catalog?.products.find((x) => x.sku === sku && x.active !== false);
  const pairs = useMemo(() => (p ? NS.linked(p.id).filter((x) => x.active !== false) : []), [p, NS]);
  const [view, setView] = useState('front');
  const [size, setSize] = useState('');
  const [picked, setPicked] = useState({});      // linked product id -> { on, size }
  const [err, setErr] = useState('');
  useEffect(() => { setView('front'); setSize(''); setPicked({}); setErr(''); window.scrollTo(0, 0); }, [sku]);

  if (!NS.catalog) return <Page title="Loading"><p className="muted">Loading…</p></Page>;
  if (!p) return <Page title="Not found"><div className="empty"><h2>This piece isn’t available</h2><Link className="btn" to="/collections">Back to the collection</Link></div></Page>;

  const cat = categoryOf(p);
  const chosen = pairs.filter((x) => picked[x.id]?.on);
  const total = (NS.effective(p).price) + chosen.reduce((s, x) => s + NS.effective(x).price, 0);
  const wished = NS.isWished(p.id);
  const inBag = NS.inCart(p.id, needsSize(p) ? size : undefined);
  const togglePick = (x) => setPicked({ ...picked, [x.id]: { ...picked[x.id], on: !picked[x.id]?.on } });
  const setPickSize = (x, s) => setPicked({ ...picked, [x.id]: { on: true, size: s } });

  async function addAll() {
    if (needsSize(p) && !size) { setErr(`Choose a size for ${p.name}.`); return; }
    const missing = chosen.find((x) => needsSize(x) && !picked[x.id]?.size);
    if (missing) { setErr(`Choose a size for ${missing.name}.`); return; }
    setErr('');
    if (NS.soldOut(p.id)) { setErr(`${p.name} is sold out.`); return; }
    const gone = [];
    if (!NS.inCart(p.id, needsSize(p) ? size : '') && !(await NS.addToCart(p.id, needsSize(p) ? size : ''))) gone.push(p.name);
    for (const x of chosen) { const s = needsSize(x) ? picked[x.id].size : ''; if (!NS.inCart(x.id, s) && !(await NS.addToCart(x.id, s))) gone.push(x.name); }
    if (gone.length) { setErr(`Sorry, ${gone.join(', ')} ${gone.length > 1 ? 'are' : 'is'} out of stock.`); return; }
    toast(chosen.length ? `${p.name} + ${chosen.length} paired piece${chosen.length > 1 ? 's' : ''} added to bag` : `${p.name} added to bag`);
  }

  return (
    <Page title={p.name}>
      <div className="pdp-top">
        <button type="button" className="backlink" onClick={goBack}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>Back</button>
        <nav className="crumbs" aria-label="Breadcrumb"><Link to="/collections">Collections</Link><span aria-hidden="true">/</span><Link to={`/collections?cat=${cat.ornament ? 'ornaments&type=' + cat.key : cat.key}`}>{cat.label}</Link><span aria-hidden="true">/</span><span className="here">{p.name}</span></nav>
      </div>
      <div className="pdp">
        <div className="pdp-media">
          <div className="pdp-main">
            <img src={imgSrc(view === 'back' && p.image_back ? p.image_back : view === 'model' && p.model_image ? p.model_image : p.image)} alt={p.name} />
          </div>
          {(p.image_back || p.model_image) && (
            <div className="pdp-thumbs" role="tablist" aria-label="Photos">
              <button type="button" role="tab" aria-selected={view === 'front'} onClick={() => setView('front')}><img src={imgSrc(p.image)} alt="Front" /></button>
              {p.image_back && <button type="button" role="tab" aria-selected={view === 'back'} onClick={() => setView('back')}><img src={imgSrc(p.image_back)} alt="Back" /></button>}
              {p.model_image && <button type="button" role="tab" aria-selected={view === 'model'} onClick={() => setView('model')}><img src={imgSrc(p.model_image)} alt="On a model" /></button>}
            </div>
          )}
        </div>
        <div className="pdp-info">
          <div className="eyebrow">{p.type_label || cat.label}</div>
          <h1>{p.name}</h1>
          {NS.soldOut(p.id) ? <p className="err" style={{ margin: '4px 0' }}>Sold out for now — message us on WhatsApp to be told when it is back.</p> : (p.stock > 0 && p.stock <= 3 && <p className="muted small" style={{ margin: '4px 0', color: '#8C6A1E' }}>Only {p.stock} left</p>)}
          <div className="pdp-price"><Price product={p} />{NS.effective(p).pct > 0 && <span className="muted small"> · inclusive of offer</span>}</div>
          {p.meta?.fabric && <p className="muted">{p.meta.fabric}{p.meta.pallu ? ` · Pallu: ${p.meta.pallu}` : ''}</p>}
          {(p.tags || []).length > 0 && <p className="tags">{p.tags.filter((t) => !['look', 'ornament'].includes(t)).map((t) => <span key={t} className="pill">{t}</span>)}</p>}

          {needsSize(p) && (
            <div className="sizes" role="radiogroup" aria-label="Size">
              <div className="ftitle">Size</div>
              {SIZES.map((s) => <button key={s} type="button" role="radio" aria-checked={size === s} className={size === s ? 'on' : ''} onClick={() => setSize(s)}>{s}</button>)}
            </div>
          )}

          {pairs.length > 0 && (
            <section className="pairpick" aria-label="Pairs with">
              <div className="pairhead"><b>Pairs with this {cat.key === 'sarees' ? 'saree' : 'piece'}</b><span className="muted small">Tick what you’d like with it</span></div>
              {pairs.map((x) => { const on = !!picked[x.id]?.on; return (
                <div key={x.id} className={`pairrow${on ? ' on' : ''}`}>
                  <label>
                    <input type="checkbox" checked={on} onChange={() => togglePick(x)} />
                    <img src={imgSrc(x.image)} alt="" />
                    <span><b>{x.name}</b><small>{x.type_label || categoryOf(x).label}</small></span>
                  </label>
                  {needsSize(x) && on && <select value={picked[x.id]?.size || ''} onChange={(e) => setPickSize(x, e.target.value)} aria-label={`Size for ${x.name}`}><option value="">Size</option>{SIZES.map((s) => <option key={s}>{s}</option>)}</select>}
                  <Price product={x} />
                  <Link to={productUrl(x)} className="linkbtn small">View</Link>
                </div>); })}
              <div className="pairfoot">
                <button type="button" className="linkbtn" onClick={() => setPicked(Object.fromEntries(pairs.map((x) => [x.id, { ...picked[x.id], on: true }])))}>Select all</button>
                {chosen.length > 0 && <button type="button" className="linkbtn" onClick={() => setPicked({})}>Clear</button>}
              </div>
            </section>
          )}

          <div className="err" role="alert">{err}</div>
          <div className="pdp-total"><span>{chosen.length ? `${p.name} + ${chosen.length} piece${chosen.length > 1 ? 's' : ''}` : 'Total'}</span><b>{NS.fmt(total)}</b></div>
          <div className="pdp-acts">
            <button type="button" className="btn" onClick={addAll} disabled={NS.soldOut(p.id)}>{NS.soldOut(p.id) ? 'Sold out' : chosen.length ? `Add ${chosen.length + 1} pieces to bag` : 'Add to bag'}</button>
            <button type="button" className="ibtn big" aria-pressed={wished} aria-label={wished ? 'Remove from liked' : 'Save to liked'} onClick={async () => { const on = await NS.toggleWish(p.id); toast(on ? 'Saved to liked' : 'Removed from liked'); }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill={wished ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
            </button>
          </div>
          {inBag && <p className="ok">In your bag · <Link to="/cart">view bag</Link> · <button type="button" className="linkbtn" onClick={async () => { await NS.removeFromCart(p.id, needsSize(p) ? size : undefined); toast('Removed from bag'); }}>remove</button></p>}
          <ul className="pdp-notes">
            <li>Free delivery in India · usually 7 days</li>
            <li>Cancel any time before it ships</li>
            <li>Raise a complaint within 2 days of delivery</li>
          </ul>
        </div>
      </div>
    </Page>
  );
}
