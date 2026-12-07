import React from 'react';
import { COUNTRIES, byIso } from '../lib/phone';

/** Country code picker + number box. Shows the expected format in small text under the field. */
export default function PhoneInput({ id, label, iso, local, onChange, autoComplete = 'tel-national' }) {
  const c = byIso(iso);
  return (
    <div className="field phonef">
      <label htmlFor={id}>{label}</label>
      <div className="phonef-row">
        <select aria-label="Country code" value={c.iso} onChange={(e) => onChange(e.target.value, local)}>
          {COUNTRIES.map((x) => <option key={x.iso} value={x.iso}>{x.flag} +{x.code} {x.name}</option>)}
        </select>
        <span className="phonef-code" aria-hidden="true">{c.flag} +{c.code}</span>
        <input id={id} type="tel" inputMode="tel" autoComplete={autoComplete} value={local} maxLength={16}
          placeholder={c.hint} onChange={(e) => onChange(c.iso, e.target.value.replace(/[^\d ]/g, ''))} aria-describedby={`${id}-hint`} />
      </div>
      <small id={`${id}-hint`} className="phonef-hint">Format: +{c.code} {c.hint}</small>
    </div>
  );
}
