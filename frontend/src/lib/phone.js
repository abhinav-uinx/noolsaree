// Mobile numbers with a country code. Stored as "+<code> <number>", e.g. "+966 512345678".
// Rules match public.valid_phone() in the database.
// max = how many digits the number box accepts; showHint = show the small "Format:" line under the box.
export const COUNTRIES = [
  { iso: 'IN', name: 'India', code: '91', flag: '🇮🇳', hint: '9876543210', max: 10, showHint: false, re: /^[6-9]\d{9}$/ },
  { iso: 'SA', name: 'Saudi Arabia', code: '966', flag: '🇸🇦', hint: '5xxxxxxxx', max: 10, re: /^5\d{8}$/ },   // 10 allows the usual leading 0 (05xxxxxxxx)
  { iso: 'AE', name: 'UAE', code: '971', flag: '🇦🇪', hint: '5xxxxxxxx', max: 10, re: /^5\d{8}$/ },
  { iso: 'QA', name: 'Qatar', code: '974', flag: '🇶🇦', hint: '3xxxxxxx', max: 8, re: /^[3567]\d{7}$/ },
  { iso: 'KW', name: 'Kuwait', code: '965', flag: '🇰🇼', hint: '5xxxxxxx', max: 8, re: /^[569]\d{7}$/ },
  { iso: 'OM', name: 'Oman', code: '968', flag: '🇴🇲', hint: '9xxxxxxx', max: 8, re: /^[79]\d{7}$/ },
  { iso: 'BH', name: 'Bahrain', code: '973', flag: '🇧🇭', hint: '3xxxxxxx', max: 8, re: /^[36]\d{7}$/ },
  { iso: 'SG', name: 'Singapore', code: '65', flag: '🇸🇬', hint: '8xxxxxxx', max: 8, re: /^[89]\d{7}$/ },
  { iso: 'MY', name: 'Malaysia', code: '60', flag: '🇲🇾', hint: '1xxxxxxxx', max: 11, re: /^1\d{8,9}$/ },
  { iso: 'GB', name: 'United Kingdom', code: '44', flag: '🇬🇧', hint: '7xxxxxxxxx', max: 11, re: /^7\d{9}$/ },
  { iso: 'US', name: 'USA / Canada', code: '1', flag: '🇺🇸', hint: '2015550123', max: 10, re: /^[2-9]\d{9}$/ },
  { iso: 'AU', name: 'Australia', code: '61', flag: '🇦🇺', hint: '4xxxxxxxx', max: 10, re: /^4\d{8}$/ },
];
export const byIso = (iso) => COUNTRIES.find((c) => c.iso === iso) || COUNTRIES[0];
export const maxDigits = (iso) => byIso(iso).max || 12;

/** Keeps digits only and cuts to the country's length. */
export const cleanLocal = (iso, v) => String(v || '').replace(/\D/g, '').slice(0, maxDigits(iso));

/** "+966 512345678" | "9876543210" | "+91 98765 43210" → { iso, local } */
export function splitPhone(value) {
  const v = String(value || '').trim();
  const d = v.replace(/\D/g, '');
  if (!v) return { iso: 'IN', local: '' };
  if (v.startsWith('+')) {
    const c = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length).find((x) => d.startsWith(x.code));
    if (c) return { iso: c.iso, local: d.slice(c.code.length) };
  }
  if (d.length === 12 && d.startsWith('91')) return { iso: 'IN', local: d.slice(2) };
  return { iso: 'IN', local: d.slice(-10) };
}

export const joinPhone = (iso, local) => {
  const d = String(local || '').replace(/\D/g, '').replace(/^0+/, '');   // drop a leading trunk 0 (e.g. 05x in Saudi)
  return d ? `+${byIso(iso).code} ${d}` : '';
};

export function phoneProblem(iso, local) {
  const c = byIso(iso);
  const d = String(local || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!d) return 'Please enter a mobile number.';
  if (!c.re.test(d)) return c.iso === 'IN' ? 'Enter a valid 10-digit mobile number.' : `Enter a valid ${c.name} mobile number, like +${c.code} ${c.hint}.`;
  return null;
}
