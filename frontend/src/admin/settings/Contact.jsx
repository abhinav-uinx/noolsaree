import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { PageHead } from '../components/ui';
import { toast } from '../../components/Toast';

export default function Contact() {
  const [c, setC] = useState(null);
  useEffect(() => { api('/api/admin/settings').then((s) => setC(s.contact || {})).catch((e) => toast(e.message)); }, []);
  if (!c) return <><PageHead title="Contact & WhatsApp" /><p className="muted">Loading…</p></>;
  async function save() {
    const n = String(c.whatsapp || '').replace(/[^0-9]/g, '');
    if (n && (n.length < 11 || n.length > 15)) { toast('Add the country code, e.g. 91 98765 43210'); return; }
    const g = (c.gstin || '').trim().toUpperCase();
    if (g && !/^[0-9A-Z]{15}$/.test(g)) { toast('A GSTIN has 15 letters and numbers.'); return; }
    try { await api('/api/admin/settings/contact', { method: 'PUT', body: { whatsapp: n, email: c.email || '', hours: c.hours || '', business_name: (c.business_name || '').trim(), address: (c.address || '').trim(), phone: (c.phone || '').trim(), gstin: (c.gstin || '').trim().toUpperCase() } }); toast('Contact saved'); } catch (e) { toast(e.message); }
  }
  return (
    <>
      <PageHead title="Contact & business details" sub="WhatsApp buttons on the shop, and the business details printed on invoices." />
      <section className="adm-card" style={{ maxWidth: 640 }}>
        <div className="field"><label htmlFor="wa">WhatsApp number with country code</label><input id="wa" type="tel" value={c.whatsapp || ''} onChange={(e) => setC({ ...c, whatsapp: e.target.value })} placeholder="91 98765 43210" /></div>
        <div className="field"><label htmlFor="em">Support email</label><input id="em" type="email" value={c.email || ''} onChange={(e) => setC({ ...c, email: e.target.value })} /></div>
        <div className="field"><label htmlFor="hr">Hours</label><input id="hr" value={c.hours || ''} onChange={(e) => setC({ ...c, hours: e.target.value })} /></div>
        <h2 style={{ fontSize: 20, margin: '22px 0 4px' }}>On invoices</h2>
        <p className="muted small" style={{ margin: '0 0 10px' }}>Printed at the top of every invoice.</p>
        <div className="field"><label htmlFor="bn">Business name</label><input id="bn" value={c.business_name || ''} onChange={(e) => setC({ ...c, business_name: e.target.value })} placeholder="Noolsaree" /></div>
        <div className="field"><label htmlFor="ad">Address</label><textarea id="ad" rows={3} value={c.address || ''} onChange={(e) => setC({ ...c, address: e.target.value })} placeholder="Shop no., street, Kanchipuram, Tamil Nadu 631501" /></div>
        <div className="grid2">
          <div className="field"><label htmlFor="ph">Phone</label><input id="ph" type="tel" value={c.phone || ''} onChange={(e) => setC({ ...c, phone: e.target.value })} placeholder="+91 98765 43210" /></div>
          <div className="field"><label htmlFor="gs">GSTIN (optional)</label><input id="gs" value={c.gstin || ''} onChange={(e) => setC({ ...c, gstin: e.target.value.toUpperCase() })} maxLength={15} placeholder="33ABCDE1234F1Z5" /></div>
        </div>
        <button className="btn" type="button" onClick={save}>Save</button>
      </section>
    </>
  );
}
