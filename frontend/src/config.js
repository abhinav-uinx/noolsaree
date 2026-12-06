// Public Supabase settings (safe to ship to the browser; row-level security protects the data).
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://hhndxhyxphmrvfdfrzon.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_BmGkSCiopzf0zM3Z0ejZww_i8ycJrOv';
if (/^sb_secret_|service_role/.test(SUPABASE_KEY)) throw new Error('Never put the Supabase SECRET key in the frontend.');
