/* Shop store: Supabase auth (customers), catalogue, bag and liked items.
   Guests keep bag/likes in this browser; on sign-in they merge into the account. */
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from '../config';

const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
let subs = [];
const NS = { sb: null, user: null, profile: null, catalog: null, cart: LS.get('ns_cart', []), wish: LS.get('ns_wish', []), online: false };
const emit = () => subs.slice().forEach((f) => { try { f(NS); } catch (e) { console.error(e); } });
NS.onChange = (f) => { subs.push(f); return () => { subs = subs.filter((g) => g !== f); }; };

/* ---------- prices & helpers ---------- */
NS.effective = (p) => {
  if (!p) return { price: 0, was: 0, pct: 0 };
  const sale = +(NS.catalog?.settings?.sale?.pct) || 0;
  const pct = Math.max(+p.discount_pct || 0, sale);
  return { price: Math.round(p.price * (100 - pct) / 100), was: pct ? p.price : 0, pct };
};
NS.fmt = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
NS.contact = () => NS.catalog?.settings?.contact || {};
NS.whatsapp = (text) => { const n = String(NS.contact().whatsapp || '').replace(/[^0-9]/g, ''); return n ? `https://wa.me/${n}?text=${encodeURIComponent(text || '')}` : ''; };
NS.product = (id) => NS.catalog?.byId[id] || null;
NS.linked = (id) => (NS.catalog?.links[id] || []).map(NS.product).filter(Boolean);

/* ---------- catalogue ---------- */
NS.loadCatalog = async () => {
  const sb = NS.sb;
  const r = await Promise.all([
    sb.from('products').select('*').order('sort').order('id'),
    sb.from('product_links').select('*').order('sort'),
    sb.from('collections').select('*').order('sort'),
    sb.from('site_settings').select('*'),
  ]);
  r.forEach((x) => { if (x.error) throw x.error; });
  const byId = {}, links = {}, settings = {};
  r[0].data.forEach((p) => { byId[p.id] = p; });
  r[1].data.forEach((l) => { (links[l.product_id] = links[l.product_id] || []).push(l.linked_id); });
  r[3].data.forEach((s) => { settings[s.key] = s.value; });
  NS.catalog = { products: r[0].data, byId, links, collections: r[2].data, settings };
  NS.online = true;
  return NS.catalog;
};

/* ---------- bag & likes ---------- */
const same = (a, pid, size) => a.product_id === pid && (size == null || (a.size || '') === (size || ''));
NS.inCart = (pid, size) => NS.cart.some((c) => same(c, pid, size));
NS.cartCount = () => NS.cart.reduce((s, c) => s + (c.qty || 1), 0);
NS.isWished = (pid) => NS.wish.includes(pid);
const saveGuest = () => { if (!NS.user) { LS.set('ns_cart', NS.cart); LS.set('ns_wish', NS.wish); } };
const report = (r) => { if (r?.error) console.error(r.error); return r; };

const stockOf = (pid) => { const p = NS.product(pid); return p && p.stock != null ? +p.stock : Infinity; };
NS.soldOut = (pid) => stockOf(pid) <= 0;
/** How many of this piece are in the bag across all sizes. */
const inBagCount = (pid) => NS.cart.filter((c) => c.product_id === pid).reduce((n, c) => n + (c.qty || 1), 0);
NS.addToCart = async (pid, size = '', qty = 1) => {
  const left = stockOf(pid) - inBagCount(pid);
  if (left < qty) return false;                       // sold out, or the bag already holds every piece
  const line = NS.cart.find((c) => same(c, pid, size));
  if (line) line.qty = Math.min(20, line.qty + qty); else NS.cart = [...NS.cart, { product_id: pid, size, qty }];
  saveGuest(); emit();
  if (NS.user) report(await NS.sb.from('cart_items').upsert({ user_id: NS.user.id, product_id: pid, size, qty: line ? line.qty : qty }, { onConflict: 'user_id,product_id,size' }));
  return true;
};
NS.removeFromCart = async (pid, size) => {
  NS.cart = NS.cart.filter((c) => !same(c, pid, size));
  saveGuest(); emit();
  if (NS.user) {
    let q = NS.sb.from('cart_items').delete().eq('user_id', NS.user.id).eq('product_id', pid);
    if (size != null) q = q.eq('size', size || '');
    report(await q);
  }
};
NS.toggleCart = async (pid, size) => { if (NS.inCart(pid, size)) { await NS.removeFromCart(pid, size); return false; } if (!(await NS.addToCart(pid, size))) return 'soldout'; return true; };
NS.setQty = async (pid, size, qty) => {
  if (qty < 1) return NS.removeFromCart(pid, size);
  const others = inBagCount(pid) - ((NS.cart.find((c) => same(c, pid, size)) || {}).qty || 0);
  qty = Math.min(qty, Math.max(1, stockOf(pid) - others));   // never more than what is in stock
  NS.cart = NS.cart.map((c) => (same(c, pid, size) ? { ...c, qty: Math.min(20, qty) } : c));
  saveGuest(); emit();
  if (NS.user) report(await NS.sb.from('cart_items').update({ qty: Math.min(20, qty) }).eq('user_id', NS.user.id).eq('product_id', pid).eq('size', size || ''));
};
NS.toggleWish = async (pid) => {
  const on = !NS.isWished(pid);
  NS.wish = on ? [...NS.wish, pid] : NS.wish.filter((x) => x !== pid);
  saveGuest(); emit();
  if (NS.user) report(await (on ? NS.sb.from('wishlist').upsert({ user_id: NS.user.id, product_id: pid }) : NS.sb.from('wishlist').delete().eq('user_id', NS.user.id).eq('product_id', pid)));
  return on;
};
NS.reloadCart = async () => {
  if (!NS.user) return;
  const r = await NS.sb.from('cart_items').select('product_id,size,qty').eq('user_id', NS.user.id).order('created_at');
  NS.cart = (r.data || []).map((c) => ({ product_id: c.product_id, size: c.size || '', qty: c.qty }));
  emit();
};

/* ---------- customer auth ---------- */
async function loadUserData() {
  const sb = NS.sb, uid = NS.user.id;
  const gc = LS.get('ns_cart', []), gw = LS.get('ns_wish', []);
  if (gc.length || gw.length) {
    await Promise.all([
      gc.length ? sb.from('cart_items').upsert(gc.map((c) => ({ user_id: uid, product_id: c.product_id, size: c.size || '', qty: c.qty || 1 })), { onConflict: 'user_id,product_id,size' }) : null,
      gw.length ? sb.from('wishlist').upsert(gw.map((p) => ({ user_id: uid, product_id: p }))) : null,
    ]);
    LS.set('ns_cart', []); LS.set('ns_wish', []);
  }
  const [c, cart, wish] = await Promise.all([
    sb.from('customers').select('uuid,name,email,phone').eq('uuid', uid).maybeSingle(),
    sb.from('cart_items').select('product_id,size,qty').eq('user_id', uid).order('created_at'),
    sb.from('wishlist').select('product_id').eq('user_id', uid).order('created_at'),
  ]);
  const p = c.data || { name: '', email: NS.user.email, phone: '' };
  NS.profile = { name: p.name || '', email: p.email, phone: p.phone || '' };
  NS.cart = (cart.data || []).map((x) => ({ product_id: x.product_id, size: x.size || '', qty: x.qty }));
  NS.wish = (wish.data || []).map((w) => w.product_id);
  emit();
}
async function setSession(session) {
  const u = session ? session.user : null;
  if ((u && u.id) === (NS.user && NS.user.id)) return;
  NS.user = u;
  if (u) return loadUserData();
  NS.profile = null; NS.cart = LS.get('ns_cart', []); NS.wish = LS.get('ns_wish', []); emit();
}
const here = (path) => `${location.origin}${path}`;
NS.signIn = (email, password) => NS.sb.auth.signInWithPassword({ email, password });
NS.signUp = (email, password, name) => NS.sb.auth.signUp({ email, password, options: { data: { full_name: name || '' }, emailRedirectTo: here('/login') } });
NS.resendConfirm = (email) => NS.sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: here('/login') } });
NS.resetPassword = (email) => NS.sb.auth.resetPasswordForEmail(email, { redirectTo: here('/login') });
NS.signOut = () => NS.sb.auth.signOut();
NS.saveProfile = async (upd) => {
  const r = await NS.sb.from('customers').update(upd).eq('uuid', NS.user.id);
  if (!r.error) { NS.profile = { ...NS.profile, ...upd }; emit(); }
  return r;
};
NS.displayName = () => {
  if (!NS.user) return '';
  const n = NS.profile?.name || NS.user.user_metadata?.full_name || NS.user.email || '';
  return n.split(/[\s@]/)[0];
};

/* ---------- start ---------- */
NS.ready = (async () => {
  try {
    NS.sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    await NS.loadCatalog().catch((e) => console.warn('Catalogue offline', e));
    const { data } = await NS.sb.auth.getSession();
    await setSession(data?.session || null);
    NS.authReady = true;   // we now know whether someone is signed in
    NS.sb.auth.onAuthStateChange((_e, s) => { setSession(s); });
  } catch (e) { console.warn(e); }
  NS.authReady = true;
  emit();
  return NS;
})();

window.NS = NS;   // the home page reads the store through window.NS
export default NS;
