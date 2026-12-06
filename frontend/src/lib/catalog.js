/* Shared helpers for browsing the catalogue (Collections page and product page). */
import NS from './store';

const slug = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Which filter group a product belongs to. Ornaments are grouped by their card label (Jhumkas, Rings, Necklace…). */
export function categoryOf(p) {
  if (p.kind === 'saree' || p.kind === 'look') return { key: 'sarees', label: 'Sarees' };
  if (p.kind === 'blouse') return { key: 'blouses', label: 'Blouses' };
  if (p.kind === 'half') return { key: 'half-sarees', label: 'Half sarees' };
  const label = (p.type_label || 'Ornaments').trim();
  return { key: slug(label) || 'ornaments', label, ornament: true };
}

/** Products a shopper can buy (live, no duplicates of the same photo + name). */
export function shopProducts() {
  if (!NS.catalog) return [];
  return NS.catalog.products.filter((p) => p.active !== false && p.image);
}

export function categories(list) {
  const map = new Map();
  list.forEach((p) => {
    const c = categoryOf(p);
    const cur = map.get(c.key) || { ...c, count: 0 };
    cur.count += 1; map.set(c.key, cur);
  });
  const order = ['sarees', 'blouses', 'half-sarees'];
  return [...map.values()].sort((a, b) => {
    const ia = order.indexOf(a.key), ib = order.indexOf(b.key);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.label.localeCompare(b.label);
  });
}

export const productUrl = (p) => `/product/${encodeURIComponent(p.sku)}`;
export const needsSize = (p) => p.kind === 'blouse' || p.kind === 'half';
export const SIZES = ['32', '34', '36', '38', '40', '42', '44'];
export const imgSrc = (u) => (u && !u.startsWith('http') && !u.startsWith('/') ? '/' + u : u || '');
