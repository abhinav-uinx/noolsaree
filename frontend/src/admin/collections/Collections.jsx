import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import Modal from '../../components/Modal';
import useLoad from '../components/useLoad';
import { PageHead, State } from '../components/ui';
import { toast } from '../../components/Toast';
import { KINDS, img } from '../sarees/SareeList';

const MAX = 6; // the home page "Six Moods" section shows six arches
const slugify = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

export default function Collections() {
  const { data, error, loading, reload } = useLoad('/api/admin/collections');
  const [edit, setEdit] = useState(null);
  const count = (data || []).length;
  return (
    <>
      <PageHead title="Collections" sub="The six arches in “Six Moods. Timeless Drapes” on the home page. Click a card to change its photo, name or note.">
        {count < MAX && <button className="btn" type="button" onClick={() => setEdit({ slug: '', name: '', note: '', image: '', sort: count + 1, visible: true })}>+ New collection</button>}
      </PageHead>
      <State loading={loading} error={error} empty={data && !data.length && 'No collections yet.'}>
        <div className="coll-grid">{(data || []).map((c) => (
          <button type="button" key={c.id} className={`coll${c.visible ? '' : ' off'}`} onClick={() => setEdit(c)}>
            <span className="coll-pic"><img src={img(c.image)} alt="" /><em>✎ Edit</em></span>
            <b>{c.name}</b><span>{c.note}</span>
            <small>Position {c.sort}{c.visible ? '' : ' · hidden'}</small>
          </button>))}</div>
      </State>
      {edit && <Editor c={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

function Editor({ c, onClose, onSaved }) {
  const [f, setF] = useState(c); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState(c.id || null); // after a first save, a retry updates instead of creating again
  const [products, setProducts] = useState(null); const [q, setQ] = useState(''); const [kind, setKind] = useState('');
  const [autoSlug, setAutoSlug] = useState(!c.id);
  useEffect(() => { api('/api/admin/products').then(setProducts).catch((e) => setErr(e.message)); }, []);

  // photo choices = photos of products already in the catalogue (no uploads here)
  const photos = useMemo(() => {
    const out = []; const seen = new Set();
    const add = (src, label, p) => { if (src && !seen.has(src)) { seen.add(src); out.push({ src, label, p }); } };
    if (c.image) add(c.image, 'Current photo', null);
    (products || []).forEach((p) => {
      if (kind && p.kind !== kind) return;
      if (q && !p.name.toLowerCase().includes(q.toLowerCase())) return;
      add(p.image, p.name, p); add(p.model_image, `${p.name} · model`, p); add(p.image_back, `${p.name} · back`, p);
    });
    return out;
  }, [products, q, kind, c.image]);

  const edit = (k) => (e) => {
    const v = e && e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setF((cur) => ({ ...cur, [k]: v, ...(k === 'name' && autoSlug ? { slug: slugify(v) } : {}) }));
    if (k === 'slug') setAutoSlug(false);
  };

  async function save() {
    if (busy) return;
    if (!f.name.trim()) { setErr('Give the collection a name.'); return; }
    if (!(f.slug || slugify(f.name))) { setErr('Add a code (letters and numbers).'); return; }
    setBusy(true); setErr('');
    try {
      const body = { slug: f.slug || slugify(f.name), name: f.name.trim(), note: (f.note || '').trim(), image: f.image || '', sort: +f.sort || 0, visible: !!f.visible };
      const row = await api(savedId ? `/api/admin/collections/${savedId}` : '/api/admin/collections', { method: savedId ? 'PUT' : 'POST', body });
      if (row && row.id) setSavedId(row.id);
      toast(`Saved “${body.name}”`); onSaved();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  async function del() {
    if (!window.confirm(`Delete “${c.name}”? It disappears from the home page. Products are not deleted.`)) return;
    try { await api(`/api/admin/collections/${c.id}`, { method: 'DELETE' }); toast('Deleted'); onSaved(); } catch (e) { setErr(e.message); }
  }

  return (
    <Modal wide title={c.id ? `Edit “${c.name}”` : 'New collection'} onClose={onClose}>
      <div className="ce-top">
        <div className="ce-prev">
          <div className="ce-arch">{f.image ? <img src={img(f.image)} alt="" /> : <span>Photo</span>}</div>
          <b>{f.name || 'Collection name'}</b><span>{f.note || 'Short note'}</span>
          <small>How it looks on the home page</small>
        </div>
        <div className="ce-fields">
          <div className="field"><label htmlFor="cn">Name</label><input id="cn" value={f.name} onChange={edit('name')} placeholder="e.g. Wedding Edit" /></div>
          <div className="field"><label htmlFor="cno">Short note</label><input id="cno" value={f.note || ''} onChange={edit('note')} placeholder="e.g. Reds and golds for the mandapam" /></div>
          <div className="grid3">
            <div className="field"><label htmlFor="cs">Code (web address)</label><input id="cs" value={f.slug} onChange={edit('slug')} placeholder="wedding-edit" /></div>
            <div className="field"><label htmlFor="cso">Position (1 = first)</label><input id="cso" type="number" min="1" max={MAX} value={f.sort} onChange={edit('sort')} /></div>
            <label className="checkline" style={{ alignSelf: 'center' }}><input type="checkbox" checked={!!f.visible} onChange={edit('visible')} /> Show on home page</label>
          </div>
        </div>
      </div>

      <div className="ce-sel">
        <div className="ce-selhead"><h2>Arch photo</h2><span className="muted small">Pick a product photo — clicking this arch on the home page opens that product</span></div>
        <div className="adm-bar">
          <input type="search" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search product photos" />
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind"><option value="">All kinds</option>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
        {!products ? <p className="muted">Loading photos…</p> : (
          <div className="ce-photos big" role="radiogroup" aria-label="Arch photo">{photos.map((ph) => (
            <button type="button" key={ph.src} role="radio" aria-checked={f.image === ph.src} className={f.image === ph.src ? 'on' : ''} onClick={() => edit('image')(ph.src)} title={ph.label}>
              <img src={img(ph.src)} alt="" loading="lazy" /><small>{ph.label}</small>
            </button>))}
            {!photos.length && <p className="muted">No photos match.</p>}
          </div>
        )}
      </div>

      <div className="ce-foot">{err && <div className="err ce-err" role="alert">{err}</div>}
        <button className="btn" type="button" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
        <button className="btn ghost" type="button" onClick={onClose}>Cancel</button>
        {c.id && <button className="btn ghost danger" type="button" onClick={del} style={{ marginLeft: 'auto' }}>Delete</button>}
      </div>
    </Modal>
  );
}
