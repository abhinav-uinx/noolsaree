import React, { useEffect, useState } from 'react';
import { api } from '../api';
import ImagePicker from '../components/ImagePicker';
import { PageHead } from '../components/ui';
import { toast } from '../../components/Toast';

export default function Reels() {
  const [reels, setReels] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api('/api/admin/settings').then((s) => setReels(s.reels || [])).catch((e) => setErr(e.message)); }, []);
  if (!reels) return <><PageHead title="Reel videos" />{err ? <div className="adm-error">{err}</div> : <p className="muted">Loading…</p>}</>;
  const set = (i, k, v) => setReels(reels.map((r, j) => (j === i ? { ...r, [k]: v, ...(k === 'video' ? { secs: undefined } : {}) } : r)));
  const move = (i, d) => { const r = [...reels]; const [x] = r.splice(i, 1); r.splice(i + d, 0, x); setReels(r); };
  async function save() {
    const clean = reels.filter((r) => r.video).map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && v !== null)));
    try { const r = await api('/api/admin/settings/reels', { method: 'PUT', body: clean }); setReels(r.value); toast('Videos saved'); } catch (e) { toast(e.message); }
  }
  return (
    <>
      <PageHead title="Reel videos" sub="“Silk, in motion” on the home page. MP4 works best (under 80 MB). The middle card plays muted; opening it plays with sound.">
        <button className="btn ghost" type="button" onClick={() => setReels([...reels, { title: '', place: '', fabric: '', video: '', poster: '' }])}>+ Add video</button>
        <button className="btn" type="button" onClick={save}>Save videos</button>
      </PageHead>
      {reels.map((r, i) => (
        <section className="adm-card reel-card" key={i}>
          <div className="reel-top"><b>Reel {String(i + 1).padStart(2, '0')}</b>
            <span><button type="button" className="btn ghost sm" disabled={i === 0} onClick={() => move(i, -1)}>↑</button> <button type="button" className="btn ghost sm" disabled={i === reels.length - 1} onClick={() => move(i, 1)}>↓</button> <button type="button" className="btn ghost sm danger" onClick={() => setReels(reels.filter((_, j) => j !== i))}>Remove</button></span></div>
          <div className="grid3">
            <div className="field"><label>Title</label><input value={r.title || ''} onChange={(e) => set(i, 'title', e.target.value)} /></div>
            <div className="field"><label>Place</label><input value={r.place || ''} onChange={(e) => set(i, 'place', e.target.value)} /></div>
            <div className="field"><label>Fabric</label><input value={r.fabric || ''} onChange={(e) => set(i, 'fabric', e.target.value)} /></div>
          </div>
          <div className="grid2">
            <ImagePicker label="Video" video accept="video/mp4,video/webm" folder="reels" value={r.video} onChange={(v) => set(i, 'video', v)} />
            <ImagePicker label="Poster image (shown before the video loads)" folder="reels" value={r.poster} onChange={(v) => set(i, 'poster', v)} />
          </div>
        </section>
      ))}
    </>
  );
}
