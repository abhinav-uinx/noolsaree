import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import useLoad from '../components/useLoad';
import { PageHead, State, fmt } from '../components/ui';
import { toast } from '../../components/Toast';
import { KINDS, img } from '../sarees/SareeList';

export default function PricesDiscounts() {
  const { data, error, loading, reload } = useLoad('/api/admin/products');
  const [rows, setRows] = useState({}); const [q, setQ] = useState(''); const [bulk, setBulk] = useState('');
  const [sale, setSale] = useState({ pct: 0, label: '' });
  useEffect(() => { api('/api/admin/settings').then((s) => setSale(s.sale || { pct: 0, label: '' })).catch(() => {}); }, []);
  useEffect(() => { if (data) setRows(Object.fromEntries(data.map((p) => [p.id, { price: p.price, discount_pct: p.discount_pct }]))); }, [data]);
  const list = useMemo(() => (data || []).filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const changed = (data || []).filter((p) => rows[p.id] && (+rows[p.id].price !== p.price || +rows[p.id].discount_pct !== p.discount_pct));
  const set = (pid, k, v) => setRows({ ...rows, [pid]: { ...rows[pid], [k]: v } });
  async function saveAll() {
    try {
      await api('/api/admin/products/prices/bulk', { method: 'PATCH', body: changed.map((p) => ({ id: p.id, price: Math.max(0, Math.round(+rows[p.id].price || 0)), discount_pct: Math.min(90, Math.max(0, Math.round(+rows[p.id].discount_pct || 0))) })) });
      toast(`Saved ${changed.length} price${changed.length === 1 ? '' : 's'}`); reload();
    } catch (e) { toast(e.message); }
  }
  function applyBulk() {
    const v = Math.min(90, Math.max(0, Math.round(+bulk || 0)));
    setRows(Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, list.some((p) => String(p.id) === k) ? { ...r, discount_pct: v } : r])));
  }
  async function saveSale() {
    try { await api('/api/admin/settings/sale', { method: 'PUT', body: { pct: Math.min(90, Math.max(0, +sale.pct || 0)), label: sale.label } }); toast('Site-wide sale saved'); } catch (e) { toast(e.message); }
  }
  return (
    <>
      <PageHead title="Prices & discounts" sub="Edit prices and discounts in one place, then save.">
        <button className="btn" type="button" disabled={!changed.length} onClick={saveAll}>Save {changed.length || ''} change{changed.length === 1 ? '' : 's'}</button>
      </PageHead>
      <section className="adm-card">
        <h2>Site-wide sale</h2>
        <p className="muted">Applies to every product. A product’s own discount wins when it is bigger. 0 = off.</p>
        <div className="adm-bar">
          <label className="inline">Sale % <input type="number" min="0" max="90" value={sale.pct} onChange={(e) => setSale({ ...sale, pct: e.target.value })} style={{ width: 90 }} /></label>
          <input value={sale.label} onChange={(e) => setSale({ ...sale, label: e.target.value })} placeholder="Banner text, e.g. FESTIVE SALE · 15% OFF" aria-label="Sale banner text" style={{ flex: 1, maxWidth: 420 }} />
          <button className="btn sm" type="button" onClick={saveSale}>Save sale</button>
        </div>
      </section>
      <div className="adm-bar">
        <input type="search" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
        <label className="inline">Set discount for the {list.length} shown to <input type="number" min="0" max="90" value={bulk} onChange={(e) => setBulk(e.target.value)} style={{ width: 80 }} />%</label>
        <button type="button" className="btn ghost sm" onClick={applyBulk}>Apply</button>
      </div>
      <State loading={loading} error={error}>
        <div className="scroll"><table className="adm-table">
          <thead><tr><th /><th>Product</th><th>Kind</th><th>Price (₹)</th><th>Discount %</th><th>Customer pays</th></tr></thead>
          <tbody>{list.map((p) => { const r = rows[p.id] || p; const pay = Math.round((+r.price || 0) * (100 - (+r.discount_pct || 0)) / 100); const dirty = changed.includes(p); return (
            <tr key={p.id} className={dirty ? 'dirty' : ''}>
              <td><img className="thumb" src={img(p.image)} alt="" /></td><td><b>{p.name}</b></td><td>{KINDS[p.kind]}</td>
              <td><input type="number" min="0" value={r.price} onChange={(e) => set(p.id, 'price', e.target.value)} aria-label={`Price of ${p.name}`} style={{ width: 120 }} /></td>
              <td><input type="number" min="0" max="90" value={r.discount_pct} onChange={(e) => set(p.id, 'discount_pct', e.target.value)} aria-label={`Discount of ${p.name}`} style={{ width: 80 }} /></td>
              <td className="price">{fmt(pay)}</td>
            </tr>); })}</tbody>
        </table></div>
      </State>
    </>
  );
}
