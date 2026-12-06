import React, { useRef, useState } from 'react';
import { api } from '../api';
import useLoad from '../components/useLoad';
import { PageHead, State } from '../components/ui';
import { toast } from '../../components/Toast';

const FOLDERS = { sarees: 'Sarees', rack: 'The Rack (hanging)', bridal: 'Bridal', models: 'Model cut-outs', ornaments: 'Ornaments', collections: 'Collections', reels: 'Reel videos', site: 'Other site images' };

export default function MediaLibrary() {
  const [folder, setFolder] = useState('sarees');
  const { data, error, loading, reload } = useLoad(`/api/admin/uploads?folder=${folder}`);
  const input = useRef(null);
  const [busy, setBusy] = useState(0);
  const [drag, setDrag] = useState(false);
  async function upload(files) {
    const list = [...files];
    setBusy(list.length);
    for (const f of list) {
      const form = new FormData(); form.append('file', f); form.append('folder', folder);
      try { await api('/api/admin/uploads', { method: 'POST', form }); } catch (e) { toast(`${f.name}: ${e.message}`); }
      setBusy((n) => n - 1);
    }
    toast('Upload finished'); reload();
  }
  async function remove(path) {
    if (!window.confirm('Delete this file? Products still using it will show an empty image.')) return;
    try { await api(`/api/admin/uploads?path=${encodeURIComponent(path)}`, { method: 'DELETE' }); toast('Deleted'); reload(); } catch (e) { toast(e.message); }
  }
  return (
    <>
      <PageHead title="Upload images" sub="Saree photos, ornaments, model cut-outs and reel videos. Images are resized, cleaned of hidden data (EXIF/GPS) and saved as WebP." />
      <div className="adm-bar">
        {Object.entries(FOLDERS).map(([k, v]) => <button key={k} type="button" className="chip" aria-pressed={folder === k} onClick={() => setFolder(k)}>{v}</button>)}
      </div>
      <div className={`drop${drag ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}>
        <p><b>Drop images here</b> or</p>
        <button type="button" className="btn" onClick={() => input.current.click()} disabled={busy > 0}>{busy ? `Uploading ${busy}…` : 'Choose files'}</button>
        <input ref={input} type="file" multiple hidden accept={folder === 'reels' ? 'video/mp4,video/webm,image/*' : 'image/*'} onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        <p className="muted small">JPG, PNG or WebP up to 12 MB · MP4/WebM videos up to 80 MB · saved to “{FOLDERS[folder]}”</p>
      </div>
      <State loading={loading} error={error} empty={data && !data.length && 'Nothing uploaded in this folder yet.'}>
        <div className="media-grid">{(data || []).map((f) => (
          <figure key={f.path}>
            {String(f.type || '').startsWith('video') ? <video src={f.url} muted controls preload="metadata" /> : <img src={f.url} alt="" loading="lazy" />}
            <figcaption>
              <button type="button" className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(f.url); toast('Link copied — paste it into a product'); }}>Copy link</button>
              <button type="button" className="linkbtn danger" onClick={() => remove(f.path)}>Delete</button>
            </figcaption>
          </figure>))}
        </div>
      </State>
    </>
  );
}
