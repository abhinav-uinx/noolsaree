import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import ImagePicker from '../components/ImagePicker';
import { PageHead, fmt } from '../components/ui';
import { toast } from '../../components/Toast';
import { KINDS, SECTIONS, img } from './SareeList';

const EMPTY = { sku: '', name: '', type_label: '', kind: 'saree', price: 0, discount_pct: 0, image: '', image_back: '', model_image: '', tags: [], sections: [], collection_id: null, sort: 100, active: true, stock: 10, meta: {}, linked_ids: [] };

export default function SareeEditor() {
  const { id } = useParams();
  const isNew = !id;
  const nav = useNavigate();
  const [p, setP] = useState(null);
  const [all, setAll] = useState([]); const [cols, setCols] = useState([]);
  const [meta, setMeta] = useState('{}'); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [lq, setLq] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [list, c] = await Promise.all([api('/api/admin/products'), api('/api/admin/collections')]);
        setAll(list); setCols(c);
        const cur = isNew ? EMPTY : list.find((x) => String(x.id) === id);
        if (!cur) { setErr('Product not found.'); return; }
        setP({ ...EMPTY, ...cur, linked_ids: (cur.links || []).sort((a, b) => a.sort - b.sort).map((l) => l.linked_id) });
        setMeta(JSON.stringify(cur.meta || {}, null, 1));
      } catch (e) { setErr(e.message); }
    })();
  }, [id, isNew]);

  const candidates = useMemo(() => all.filter((x) => String(x.id) !== id && (!lq || x.name.toLowerCase().includes(lq.toLowerCase())))
    .sort((a, b) => (a.kind === 'ornament' ? -1 : 0) - (b.kind === 'ornament' ? -1 : 0)), [all, id, lq]);
  if (!p) return <><PageHead title={isNew ? 'Add product' : 'Edit product'} />{err ? <div className="adm-error">{err}</div> : <p className="muted">Loading…</p>}</>;
  const set = (k) => (e) => setP({ ...p, [k]: e && e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e });
  const toggleArr = (k, v) => setP({ ...p, [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] });
  const sale = Math.round(p.price * (100 - (+p.discount_pct || 0)) / 100);

  async function save(e) {
    e.preventDefault(); setErr('');
    let m; try { m = JSON.parse(meta || '{}'); } catch { setErr('Display details must be valid JSON.'); return; }
    const body = { ...p, price: Math.round(+p.price || 0), discount_pct: Math.round(+p.discount_pct || 0), sort: +p.sort || 0, stock: Math.max(0, Math.round(+p.stock || 0)), meta: m,
      collection_id: p.collection_id ? +p.collection_id : null, tags: typeof p.tags === 'string' ? p.tags.split(',') : p.tags };
    delete body.id; delete body.links; delete body.updated_at;
    setBusy(true);
    try {
      const r = await api(isNew ? '/api/admin/products' : `/api/admin/products/${id}`, { method: isNew ? 'POST' : 'PUT', body });
      toast(isNew ? 'Product created' : 'Saved'); if (isNew) nav(`/admin/sarees/${r.id}`, { replace: true });
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm(`Delete “${p.name}”? This can’t be undone. To keep order history, untick “Live” instead.`)) return;
    try { await api(`/api/admin/products/${id}`, { method: 'DELETE' }); toast('Deleted'); nav('/admin/sarees'); } catch (x) { setErr(x.message); }
  }
  const folder = p.kind === 'ornament' ? 'ornaments' : p.sections.includes('bridal') ? 'bridal' : p.sections.includes('rack') ? 'rack' : 'sarees';
  return (
    <form onSubmit={save}>
      <PageHead title={isNew ? 'Add product' : p.name} sub={<Link to="/admin/sarees">← All products</Link>}>
        {!isNew && <button type="button" className="btn ghost danger" onClick={remove}>Delete</button>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Create product' : 'Save changes'}</button>
      </PageHead>
      {err && <div className="adm-error" role="alert">{err}</div>}
      <div className="adm-cols">
        <section className="adm-card">
          <h2>Details</h2>
          <div className="grid2">
            <div className="field"><label htmlFor="name">Name</label><input id="name" value={p.name} onChange={set('name')} required /></div>
            <div className="field"><label htmlFor="sku">Code (unique, lowercase-with-dashes)</label><input id="sku" value={p.sku} onChange={set('sku')} required placeholder="rack-peacock-blue" /></div>
            <div className="field"><label htmlFor="kind">Kind</label><select id="kind" value={p.kind} onChange={set('kind')}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="field"><label htmlFor="type">Label on the card {p.kind === 'ornament' && <span className="muted">(also the shop filter: Jhumkas, Rings, Necklace…)</span>}</label><input id="type" value={p.type_label} onChange={set('type_label')} placeholder="Kanchipuram silk saree" /></div>
            <div className="field"><label htmlFor="coll">Collection</label><select id="coll" value={p.collection_id || ''} onChange={set('collection_id')}><option value="">None</option>{cols.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="field"><label htmlFor="sort">Order (lower shows first)</label><input id="sort" type="number" value={p.sort} onChange={set('sort')} /></div>
          </div>
          <div className="field"><label>Show it in</label><div className="checks">{Object.entries(SECTIONS).map(([k, v]) => <label key={k}><input type="checkbox" checked={p.sections.includes(k)} onChange={() => toggleArr('sections', k)} /><span>{v}</span></label>)}</div></div>
          <div className="field"><label htmlFor="tags">Tags (comma separated — used by the rack filters: silk, zari, check, half, blouse)</label><input id="tags" value={Array.isArray(p.tags) ? p.tags.join(', ') : p.tags} onChange={set('tags')} /></div>
          <label className="checkline"><input type="checkbox" checked={p.active} onChange={set('active')} /> Live in the shop</label>
        </section>
        <section className="adm-card">
          <h2>Price</h2>
          <div className="grid2">
            <div className="field"><label htmlFor="price">Price (₹ MRP)</label><input id="price" type="number" min="0" value={p.price} onChange={set('price')} /></div>
            <div className="field"><label htmlFor="disc">Discount % (0–90)</label><input id="disc" type="number" min="0" max="90" value={p.discount_pct} onChange={set('discount_pct')} /></div>
            <div className="field"><label htmlFor="stock">Pieces in stock</label><input id="stock" type="number" min="0" max="100000" value={p.stock} onChange={set('stock')} /></div>
          </div>
          <p className="muted small">Orders reduce this automatically and cancellations give it back. Change it here whenever new pieces arrive.</p>
          <p className="muted">Customers pay <b className="price">{fmt(sale)}</b>{p.discount_pct > 0 && <> instead of {fmt(p.price)}</>}. A bigger site-wide sale overrides this.</p>
          <h2 style={{ marginTop: 18 }}>Photos</h2>
          <ImagePicker label="Main photo" value={p.image} onChange={set('image')} folder={folder} />
          {['saree', 'blouse', 'half'].includes(p.kind) && <ImagePicker label="Back photo (The Rack)" value={p.image_back} onChange={set('image_back')} folder="rack" />}
          {p.kind === 'look' && <ImagePicker label="Model cut-out, transparent background (Try the Look)" value={p.model_image} onChange={set('model_image')} folder="models" />}
        </section>
      </div>
      <section className="adm-card">
        <h2>Linked ornaments &amp; blouse</h2>
        <p className="muted">When a customer opens this dress, these pieces appear under “Pairs with” so they can add them too.</p>
        <input className="adm-search" type="search" placeholder="Filter pieces" value={lq} onChange={(e) => setLq(e.target.value)} aria-label="Filter linked pieces" />
        <div className="linkbox">{candidates.map((x) => (
          <label key={x.id} className={p.linked_ids.includes(x.id) ? 'on' : ''}><input type="checkbox" checked={p.linked_ids.includes(x.id)} onChange={() => toggleArr('linked_ids', x.id)} /><img src={img(x.image)} alt="" /><span>{x.name}<small>{KINDS[x.kind]}</small></span></label>))}
        </div>
      </section>
      <details className="adm-card"><summary>Display details (advanced)</summary>
        <p className="muted">Colours and photo position used by the home page, e.g. {'{"bg":"#F2C230","pos":"50% 20%"}'} for Pick a Silk, or {'{"fabric":"…","pallu":"…"}'} for Bridal.</p>
        <textarea className="mono" rows={5} value={meta} onChange={(e) => setMeta(e.target.value)} aria-label="Display details JSON" />
      </details>
    </form>
  );
}
