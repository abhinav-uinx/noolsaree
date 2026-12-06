import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { PageHead } from '../components/ui';
import { toast } from '../../components/Toast';

const SECTIONS = { moods: 'Six Moods (collections)', looks: 'Try the Look', pick: 'Pick a Silk', rack: 'The Rack', film: 'Muse Film', reels: 'Silk, in motion (reels)', bridal: 'Bridal collection' };

export default function Homepage() {
  const [s, setS] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api('/api/admin/settings').then(setS).catch((e) => setErr(e.message)); }, []);
  if (!s) return <><PageHead title="Homepage" />{err ? <div className="adm-error">{err}</div> : <p className="muted">Loading…</p>}</>;
  const hero = s.hero || {}, sec = s.sections || {};
  const setHero = (k) => (e) => setS({ ...s, hero: { ...hero, [k]: e.target.value } });
  const put = async (key, value, label) => { try { const r = await api(`/api/admin/settings/${key}`, { method: 'PUT', body: value }); setS({ ...s, [key]: r.value }); toast(`${label} saved`); } catch (e) { toast(e.message); } };
  return (
    <>
      <PageHead title="Homepage" sub="Text, ticker and which sections appear. Changes show the next time the shop page is opened."><a className="btn ghost sm" href="/" target="_blank" rel="noopener noreferrer">Open the shop</a></PageHead>
      <section className="adm-card">
        <h2>Hero (top of the page)</h2>
        <div className="field"><label htmlFor="he">Small line above the title</label><input id="he" value={hero.eyebrow || ''} onChange={setHero('eyebrow')} maxLength={120} /></div>
        <div className="field"><label htmlFor="ht">Title</label><input id="ht" value={hero.title || ''} onChange={setHero('title')} maxLength={120} /></div>
        <div className="field"><label htmlFor="hs">Subtitle</label><textarea id="hs" rows={2} value={hero.subtitle || ''} onChange={setHero('subtitle')} maxLength={400} /></div>
        <button className="btn sm" type="button" onClick={() => put('hero', s.hero || {}, 'Hero')}>Save hero</button>
      </section>
      <section className="adm-card">
        <h2>Ticker words</h2>
        <div className="field"><label htmlFor="tk">Comma separated</label><input id="tk" value={(s.ticker || []).join(', ')} onChange={(e) => setS({ ...s, ticker: e.target.value.split(',').map((w) => w.trimStart()) })} /></div>
        <button className="btn sm" type="button" onClick={() => put('ticker', (s.ticker || []).map((w) => w.trim()).filter(Boolean), 'Ticker')}>Save ticker</button>
      </section>
      <section className="adm-card">
        <h2>Sections on the page</h2>
        <div className="checks">{Object.entries(SECTIONS).map(([k, v]) => <label key={k}><input type="checkbox" checked={sec[k] !== false} onChange={(e) => setS({ ...s, sections: { ...sec, [k]: e.target.checked } })} /><span>{v}</span></label>)}</div>
        <button className="btn sm" type="button" style={{ marginTop: 14 }} onClick={() => put('sections', { ...Object.fromEntries(Object.keys(SECTIONS).map((k) => [k, sec[k] !== false])) }, 'Sections')}>Save sections</button>
        <p className="muted small">What appears inside each section is chosen per product (“Show it in”) on <Link to="/admin/sarees">Sarees &amp; products</Link>. The site-wide sale is under <Link to="/admin/prices">Prices &amp; discounts</Link>.</p>
      </section>
    </>
  );
}
