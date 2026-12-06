import React, { useState } from 'react';
import { api } from '../api';
import useLoad from '../components/useLoad';
import { PageHead, State, day, fmt, waTo, when } from '../components/ui';
import { toast } from '../../components/Toast';
import { img } from '../sarees/SareeList';

const REASON = { damaged: 'Damaged or torn', wrong_item: 'Wrong item', colour_or_size: 'Colour / size', quality: 'Quality', missing_item: 'Missing item', other: 'Other' };

export default function Complaints() {
  const [status, setStatus] = useState('');
  const { data, error, loading, reload } = useLoad(`/api/admin/complaints?status=${status}`);
  const [edits, setEdits] = useState({});
  const ed = (k) => edits[k.id] || { status: k.status, resolution: k.resolution };
  async function save(k) {
    try { await api(`/api/admin/complaints/${k.id}`, { method: 'PATCH', body: ed(k) }); toast('Complaint updated'); reload(); } catch (e) { toast(e.message); }
  }
  return (
    <>
      <PageHead title="Complaints" sub="Customers can raise a complaint per item within 2 days of delivery." />
      <div className="adm-bar">{[['', 'All'], ['open', 'Open'], ['in_review', 'In review'], ['resolved', 'Resolved'], ['rejected', 'Rejected']].map(([k, v]) => <button key={k} type="button" className="chip" aria-pressed={status === k} onClick={() => setStatus(k)}>{v}</button>)}</div>
      <State loading={loading} error={error} empty={data && !data.length && 'No complaints here.'}>
        <div className="scroll"><table className="adm-table">
          <thead><tr><th>Complaint</th><th>Product</th><th>Customer</th><th>Problem</th><th>Status &amp; reply to customer</th><th /></tr></thead>
          <tbody>{(data || []).map((k) => { const e = ed(k); const wa = waTo(k.ship_phone, `Hello ${k.customer_name}, this is Noolsaree about complaint ${k.complaint_number} (${k.product_name}).`); return (
            <tr key={k.id}>
              <td><b>{k.complaint_number}</b><br /><span className="muted small">{when(k.created_at)}<br />Order {k.order_number} · delivered {day(k.delivered_at)}</span></td>
              <td><div className="cell-img"><img className="thumb" src={img(k.image)} alt="" /><span>{k.product_name}<br /><span className="muted small">Qty {k.qty}{k.size ? ` · ${k.size}` : ''} · {fmt(k.line_total)}</span></span></div></td>
              <td>{k.customer_name}<br /><span className="muted small">{k.customer_email}<br />{k.ship_phone}</span></td>
              <td><b>{REASON[k.reason] || k.reason}</b><br /><span className="small">{k.details}</span></td>
              <td style={{ minWidth: 240 }}>
                <select value={e.status} onChange={(x) => setEdits({ ...edits, [k.id]: { ...e, status: x.target.value } })} aria-label="Complaint status">{['open', 'in_review', 'resolved', 'rejected'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</select>
                <input value={e.resolution} onChange={(x) => setEdits({ ...edits, [k.id]: { ...e, resolution: x.target.value } })} placeholder="Resolution shown to the customer" aria-label="Resolution" style={{ marginTop: 6, width: '100%' }} />
              </td>
              <td className="nowrap"><button className="btn sm" type="button" onClick={() => save(k)}>Save</button>{wa && <> <a className="btn ghost sm" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a></>}</td>
            </tr>); })}</tbody>
        </table></div>
      </State>
    </>
  );
}
