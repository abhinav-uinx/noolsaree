import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import useLoad from '../components/useLoad';
import { PageHead, State, fmt } from '../components/ui';
import { toast } from '../../components/Toast';

export const KINDS = { saree: 'Saree', blouse: 'Blouse', half: 'Half saree', ornament: 'Ornament', look: 'Look (model)' };
export const SECTIONS = { looks: 'Try the Look', pick: 'Pick a Silk', rack: 'The Rack', bridal: 'Bridal' };
export const img = (u) => (u && !u.startsWith('http') && !u.startsWith('/') ? '/' + u : u);

export default function SareeList() {
  const { data, error, loading, setData } = useLoad('/api/admin/products');
  const [q, setQ] = useState(''); const [kind, setKind] = useState(''); const [sec, setSec] = useState('');
  const rows = useMemo(() => (data || []).filter((p) => (!kind || p.kind === kind) && (!sec || (p.sections || []).includes(sec))
    && (!q || `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase()))), [data, q, kind, sec]);
  async function toggleLive(p) {
    try { await api(`/api/admin/products/${p.id}/active`, { method: 'PATCH', body: { active: !p.active } }); setData((d) => d.map((x) => (x.id === p.id ? { ...x, active: !p.active } : x))); toast(p.active ? 'Hidden from the shop' : 'Now live in the shop'); }
    catch (e) { toast(e.message); }
  }
  async function saveStock(p, v) {
    const n = Math.max(0, Math.min(100000, Math.round(+v)));
    if (!Number.isFinite(n) || n === p.stock) return;
    try { await api(`/api/admin/products/${p.id}/stock`, { method: 'PATCH', body: { stock: n } }); setData((d) => d.map((x) => (x.id === p.id ? { ...x, stock: n } : x))); toast(`${p.name}: stock set to ${n}`); }
    catch (e) { toast(e.message); }
  }
  return (
    <>
      <PageHead title="Sarees & products" sub="Everything the shop sells: sarees, blouses, half sarees, ornaments and Try-the-Look outfits."><Link className="btn" to="/admin/sarees/new">+ Add product</Link></PageHead>
      <div className="adm-bar">
        <input type="search" placeholder="Search name or code" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind"><option value="">All kinds</option>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select value={sec} onChange={(e) => setSec(e.target.value)} aria-label="Shown in"><option value="">Shown anywhere</option>{Object.entries(SECTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <span className="muted" style={{ marginLeft: 'auto' }}>{rows.length} of {data?.length || 0}</span>
      </div>
      <State loading={loading} error={error} empty={data && !data.length && 'No products yet.'}>
        <div className="scroll"><table className="adm-table">
          <thead><tr><th /><th>Name</th><th>Kind</th><th>Shown in</th><th>Price</th><th>Discount</th><th>Stock</th><th>Linked</th><th>Live</th><th /></tr></thead>
          <tbody>{rows.map((p) => (
            <tr key={p.id} className={p.active ? '' : 'off'}>
              <td><img className="thumb" src={img(p.image)} alt="" /></td>
              <td><b>{p.name}</b><br /><span className="muted small">{p.sku}</span></td>
              <td>{KINDS[p.kind]}</td>
              <td>{(p.sections || []).map((s) => <span key={s} className="pill">{SECTIONS[s]}</span>)}{!(p.sections || []).length && <span className="muted">—</span>}</td>
              <td className="price">{fmt(p.price)}</td>
              <td>{p.discount_pct ? <span className="tag">−{p.discount_pct}%</span> : '—'}</td>
              <td><input className={`stockin ${p.stock <= 0 ? 'out' : p.stock <= 3 ? 'low' : ''}`} type="number" min="0" max="100000" defaultValue={p.stock} key={p.id + ':' + p.stock} aria-label={`Stock of ${p.name}`}
                onBlur={(e) => saveStock(p, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                {p.stock <= 0 && <span className="muted small"> Sold out</span>}</td>
              <td>{(p.links || []).length || '—'}</td>
              <td><input type="checkbox" checked={p.active} onChange={() => toggleLive(p)} aria-label={`Show ${p.name} in the shop`} /></td>
              <td><Link className="btn ghost sm" to={`/admin/sarees/${p.id}`}>Edit</Link></td>
            </tr>))}</tbody>
        </table></div>
      </State>
    </>
  );
}
