// One way to upload media from the admin panel that works on any host, including serverless
// hosts like Vercel that cap each request at ~4.5 MB:
//  • images bigger than ~3.5 MB are shrunk in the browser first (the server shrinks to 2400px anyway)
//  • videos go straight to Supabase Storage through a one-time signed link from our API
import { api, ApiError } from './api';

const LIMIT = 3.5 * 1024 * 1024;
const MAX_SIDE = 2400;

async function shrinkImage(file) {
  if (file.size <= LIMIT || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close && bmp.close();
  const type = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';   // webp keeps transparency
  for (const q of [0.9, 0.82, 0.72]) {
    const blob = await new Promise((res) => canvas.toBlob(res, type, q));
    if (blob && blob.size <= LIMIT) return new File([blob], file.name.replace(/\.\w+$/, type === 'image/webp' ? '.webp' : '.jpg'), { type });
  }
  throw new ApiError(413, 'This image is too large even after shrinking. Please use a smaller photo.');
}

async function uploadVideo(file, folder) {
  const type = file.type === 'video/webm' ? 'video/webm' : file.type === 'video/mp4' ? 'video/mp4' : '';
  if (!type) throw new ApiError(415, 'Use an MP4 or WebM video.');
  const s = await api('/api/admin/uploads/video-url', { method: 'POST', body: { folder, type, size: file.size } });
  let res;
  try { res = await fetch(s.upload_url, { method: 'PUT', headers: { 'Content-Type': s.content_type, 'x-upsert': 'false' }, body: file }); }
  catch { throw new ApiError(0, 'The video upload was interrupted. Please check your connection and try again.'); }
  if (!res.ok) throw new ApiError(res.status, 'Storage refused the video. Please try again.');
  return { url: s.url, path: s.path, type: 'video' };
}

/** Uploads an image or video and returns { url, ... }. */
export async function uploadMedia(file, folder = 'sarees') {
  if (file.type.startsWith('video/')) return uploadVideo(file, folder);
  const f = await shrinkImage(file);
  const form = new FormData();
  form.append('file', f); form.append('folder', folder);
  return api('/api/admin/uploads', { method: 'POST', form });
}
