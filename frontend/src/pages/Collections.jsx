import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Page from '../components/Layout';
import Price from '../components/Price';
import { toast } from '../components/Toast';
import useStore from '../lib/useStore';
import { categories, categoryOf, imgSrc, needsSize, productUrl, shopProducts } from '../lib/catalog';

const PRICE = { u10: 'Under ₹10,000', '10-50': '₹10,000 – ₹50,000', '50-100': '₹50,000 – ₹1,00,000', o100: 'Above ₹1,00,000' };
const SORT = { featured: 'Featured', new: 'Newest', low: 'Price: low to high', high: 'Price: high to low', offer: 'Biggest offer' };
const inPrice = (v, r) => (r === 'u10' ? v < 10000 : r === '10-50' ? v >= 10000 && v <= 50000 : r === '50-100' ? v > 50000 && v <= 100000 : r === 'o100' ? v > 100000 : true);
const MAIN = ['sarees', 'blouses', 'half-sarees'];

const Icon = {
  heart: (on) => <svg width="16" height="16" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>,
  filter: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>,
  search: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>,
};

export default function Collections() {
  const NS = useStore();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const get = (k) => params.get(k) || '';
  const set = (patch) => {
    const p = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => { if (v) p.set(k, v); else p.delete(k); });
    setParams(p, { replace: true });
  };

  const all = shopProducts();
  const cats = useMemo(() => categories(all), [all]);
  const ornTypes = cats.filter((c) => c.ornament);
  // old links like ?cat=jhumkas still work: they mean Ornaments → Jhumkas
  let cat = get('cat'), type = get('type');
  if (cat && !MAIN.includes(cat) && cat !== 'ornaments') { type = cat; cat = 'ornaments'; }
  const col = get('col'), price = get('price'), sort = get('sort') || 'featured', q = get('q'), sale = get('sale') === '1';
  const cols = (NS.catalog?.collections || []).filter((c) => c.visible && all.some((p) => p.collection_id === c.id));
  const colRow = cols.find((c) => String(c.id) === col);

  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const out = all.filter((p) => {
      const c = categoryOf(p), e = NS.effective(p);
      if (cat === 'ornaments' ? !c.ornament || (type && c.key !== type) : cat && c.key !== cat) return false;
      return (!col || String(p.collection_id) === col) && inPrice(e.price, price) && (!sale || e.pct > 0)
        && (!ql || `${p.name} ${p.type_label} ${(p.tags || []).join(' ')}`.toLowerCase().includes(ql));
    });
    const pr = (p) => NS.effective(p).price;
    if (sort === 'low') out.sort((a, b) => pr(a) - pr(b));
    else if (sort === 'high') out.sort((a, b) => pr(b) - pr(a));
    else if (sort === 'offer') out.sort((a, b) => NS.effective(b).pct - NS.effective(a).pct);
    else if (sort === 'new') out.sort((a, b) => b.id - a.id);
    return out;
  }, [all, cat, type, col, price, sale, q, sort, NS]);

  const tabs = [{ key: '', label: 'All', count: all.length }, ...cats.filter((c) => MAIN.includes(c.key)),
    ...(ornTypes.length ? [{ key: 'ornaments', label: 'Ornaments', count: ornTypes.reduce((s, c) => s + c.count, 0) }] : [])];
  const activeFilters = [
    type && { k: 'type', label: ornTypes.find((c) => c.key === type)?.label || type, clear: { type: '', cat: 'ornaments' } },
    col && { k: 'col', label: colRow?.name || 'Collection', clear: { col: '' } },
    price && { k: 'price', label: PRICE[price], clear: { price: '' } },
    sale && { k: 'sale', label: 'On offer', clear: { sale: '' } },
  ].filter(Boolean);
  const title = colRow ? colRow.name : type ? ornTypes.find((c) => c.key === type)?.label : cat ? tabs.find((t) => t.key === cat)?.label : 'The collection';

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open]);

  return (
    <Page title="Collections">
      <div className="shophead">
        <div>
          <div className="eyebrow">Noolsaree collection</div>
          <h1 className="shoptitle">{title}</h1>
          {colRow?.note && <p className="muted" style={{ margin: '4px 0 0' }}>{colRow.note}</p>}
        </div>
        <label className="shopsearch">{Icon.search}<input type="search" placeholder="Search sarees, jhumkas, colours…" value={q} onChange={(e) => set({ q: e.target.value })} aria-label="Search the collection" /></label>
      </div>

      {!NS.catalog ? <p className="muted" style={{ marginTop: 24 }}>Loading the collection…</p> : (
        <>
          <div className="shoptools">
            <div className="tabs2" role="tablist" aria-label="Category">
              {tabs.map((t) => <button key={t.key || 'all'} type="button" role="tab" aria-selected={cat === t.key} className={cat === t.key ? 'on' : ''} onClick={() => set({ cat: t.key, type: '' })}>{t.label}</button>)}
            </div>
            <div className="toolsright">
              <span className="muted count">{list.length} {list.length === 1 ? 'piece' : 'pieces'}</span>
              <select className="sortsel" value={sort} onChange={(e) => set({ sort: e.target.value === 'featured' ? '' : e.target.value })} aria-label="Sort">
                {Object.entries(SORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button type="button" className="filterbtn" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
                {Icon.filter}Filters{activeFilters.length > 0 && <span className="fcount">{activeFilters.length}</span>}
              </button>
            </div>
          </div>

          {cat === 'ornaments' && ornTypes.length > 1 && (
            <div className="subtypes">
              <button type="button" className={!type ? 'on' : ''} onClick={() => set({ type: '' })}>All ornaments</button>
              {ornTypes.map((c) => <button key={c.key} type="button" className={type === c.key ? 'on' : ''} onClick={() => set({ cat: 'ornaments', type: c.key })}>{c.label}</button>)}
            </div>
          )}

          {activeFilters.length > 0 && (
            <div className="activef">
              {activeFilters.map((f) => <button key={f.k} type="button" onClick={() => set(f.clear)} aria-label={`Remove filter ${f.label}`}>{f.label} <span aria-hidden="true">×</span></button>)}
              <button type="button" className="clearall" onClick={() => set({ type: '', col: '', price: '', sale: '' })}>Clear all</button>
            </div>
          )}

          {!list.length ? (
            <div className="empty" style={{ marginTop: 30 }}><h2>Nothing matches</h2><p className="muted">Try another category or clear the filters.</p><button className="btn" type="button" onClick={() => setParams({})}>Show everything</button></div>
          ) : (
            <div className="grid5">
              {list.map((p) => <Card key={p.id} p={p} NS={NS} />)}
            </div>
          )}
        </>
      )}

      {open && (
        <div className="drawer-wrap" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <aside className="drawer" role="dialog" aria-modal="true" aria-label="Filters">
            <header><h2>Filters</h2><button type="button" className="ibtn" aria-label="Close filters" onClick={() => setOpen(false)}>✕</button></header>
            <div className="drawer-body">
              {ornTypes.length > 0 && (
                <section><h3>Ornament type</h3><div className="optgrid">
                  {ornTypes.map((c) => <button key={c.key} type="button" className={type === c.key ? 'on' : ''} onClick={() => set(type === c.key ? { type: '' } : { cat: 'ornaments', type: c.key })}>{c.label} <span>{c.count}</span></button>)}
                </div></section>
              )}
              <section><h3>Price</h3><div className="optlist">
                {Object.entries(PRICE).map(([k, v]) => <label key={k}><input type="radio" name="price" checked={price === k} onChange={() => set({ price: k })} />{v}</label>)}
                <label><input type="radio" name="price" checked={!price} onChange={() => set({ price: '' })} />Any price</label>
              </div></section>
              {cols.length > 0 && (
                <section><h3>Collection</h3><div className="optlist">
                  <label><input type="radio" name="col" checked={!col} onChange={() => set({ col: '' })} />All collections</label>
                  {cols.map((c) => <label key={c.id}><input type="radio" name="col" checked={col === String(c.id)} onChange={() => set({ col: String(c.id) })} />{c.name}</label>)}
                </div></section>
              )}
              <section><h3>Offers</h3><label className="switch"><input type="checkbox" checked={sale} onChange={(e) => set({ sale: e.target.checked ? '1' : '' })} /><span />Only pieces on offer</label></section>
            </div>
            <footer>
              <button type="button" className="btn ghost" onClick={() => set({ type: '', col: '', price: '', sale: '' })}>Clear</button>
              <button type="button" className="btn" onClick={() => setOpen(false)}>Show {list.length} {list.length === 1 ? 'piece' : 'pieces'}</button>
            </footer>
          </aside>
        </div>
      )}
    </Page>
  );
}

function Card({ p, NS }) {
  const wished = NS.isWished(p.id), inBag = NS.inCart(p.id), e = NS.effective(p);
  const pairs = NS.linked(p.id).filter((x) => x.active !== false).length;
  return (
    <article className="pc2">
      <Link to={productUrl(p)} className="pc2-img" aria-label={p.name}>
        <img src={imgSrc(p.image)} alt="" loading="lazy" />
        {e.pct > 0 && <span className="pc2-off">−{e.pct}%</span>}
        {pairs > 0 && <span className="pc2-pair">+{pairs} to pair</span>}
      </Link>
      <button type="button" className="pc2-heart" aria-pressed={wished} aria-label={wished ? `Remove ${p.name} from liked` : `Save ${p.name} to liked`}
        onClick={async () => { const on = await NS.toggleWish(p.id); toast(on ? 'Saved to liked' : 'Removed from liked'); }}>{Icon.heart(wished)}</button>
      <div className="pc2-body">
        <span className="pc2-type">{p.type_label || categoryOf(p).label}</span>
        <Link to={productUrl(p)} className="pc2-name">{p.name}</Link>
        <div className="pc2-row">
          <Price product={p} />
          {needsSize(p) ? <Link className="pc2-add" to={productUrl(p)} aria-label={`Choose a size for ${p.name}`}>Size</Link> : (
            <button type="button" className={`pc2-add${inBag ? ' in' : ''}`} aria-pressed={inBag} aria-label={inBag ? `Remove ${p.name} from bag` : `Add ${p.name} to bag`}
              onClick={async () => { const on = await NS.toggleCart(p.id); toast(on === 'soldout' ? 'Sorry, no more pieces in stock' : on ? 'Added to bag' : 'Removed from bag'); }}>{inBag ? '✓' : '+'}</button>
          )}
        </div>
      </div>
    </article>
  );
}
