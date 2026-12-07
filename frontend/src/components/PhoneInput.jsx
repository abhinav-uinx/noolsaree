import React from 'react';
import { COUNTRIES, byIso, cleanLocal, maxDigits } from '../lib/phone';

/** Country code picker + number box (digits only, limited per country).
 *  Shows the expected format in small text under the field, except for India. */
export default function PhoneInput({ id, label, iso, local, onChange, autoComplete = 'tel-national' }) {
  const c = byIso(iso);
  const showHint = c.showHint !== false;
  return (
    <div className="field phonef">
      <label htmlFor={id}>{label}</label>
      <div className="phonef-row">
        <select aria-label="Country code" value={c.iso} onChange={(e) => onChange(e.target.value, cleanLocal(e.target.value, local))}>
          {COUNTRIES.map((x) => <option key={x.iso} value={x.iso}>{x.flag} +{x.code} {x.name}</option>)}
        </select>
        <span className="phonef-code" aria-hidden="true">{c.flag} +{c.code}</span>
        <input id={id} type="tel" inputMode="numeric" pattern="[0-9]*" autoComplete={autoComplete}
          value={cleanLocal(c.iso, local)} maxLength={maxDigits(c.iso)} placeholder={c.hint}
          onKeyDown={(e) => { if (e.key.length === 1 && !/[0-9]/.test(e.key) && !e.ctrlKey && !e.metaKey) e.preventDefault(); }}
          onChange={(e) => onChange(c.iso, cleanLocal(c.iso, e.target.value))}
          aria-describedby={showHint ? `${id}-hint` : undefined} />
      </div>
      {showHint && <small id={`${id}-hint`} className="phonef-hint">Format: +{c.code} {c.hint}</small>}
    </div>
  );
}
