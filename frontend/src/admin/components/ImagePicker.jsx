import React, { useRef, useState } from 'react';
import { api } from '../api';
import { toast } from '../../components/Toast';

/** Shows the current image/video, lets the admin upload a new one (sent to Supabase Storage) or paste a path. */
export default function ImagePicker({ label, value, onChange, folder = 'sarees', accept = 'image/*', video = false }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  async function upload(file) {
    if (!file) return;
    const form = new FormData();
    form.append('file', file); form.append('folder', folder);
    setBusy(true);
    try { const r = await api('/api/admin/uploads', { method: 'POST', form }); onChange(r.url); toast('Uploaded'); }
    catch (e) { toast(e.message); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  const src = value && !value.startsWith('http') && !value.startsWith('/') ? '/' + value : value;
  return (
    <div className="picker">
      <div className="picker-label">{label}</div>
      <div className="picker-row">
        <div className="picker-prev">{value ? (video ? <video src={src} muted /> : <img src={src} alt="" />) : <span>No {video ? 'video' : 'image'}</span>}</div>
        <div className="picker-ctl">
          <button type="button" className="btn sm" disabled={busy} onClick={() => input.current.click()}>{busy ? 'Uploading…' : `Upload ${video ? 'video' : 'image'}`}</button>
          <input ref={input} type="file" accept={accept} hidden onChange={(e) => upload(e.target.files[0])} />
          <input className="picker-url" value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="or a path, e.g. assets/images/rack/…" aria-label={`${label} path`} />
          {value && <button type="button" className="linkbtn" onClick={() => onChange('')}>Remove</button>}
        </div>
      </div>
    </div>
  );
}
