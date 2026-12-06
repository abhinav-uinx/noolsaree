import React, { useState } from 'react';
import { api } from '../api';
import useLoad from '../components/useLoad';
import { PageHead, Pill, State, fmt, when } from '../components/ui';
import { toast } from '../../components/Toast';

export default function Cancellations() {
  const [status, setStatus] = useState('pending');
  const { data, error, loading, reload } = useLoad(`/api/admin/cancellations?status=${status}`);
  const [notes, setNotes] = useState({});
  async function decide(r, approve) {
    if (approve && !window.confirm('Approve this cancellation? The item(s) will be marked cancelled and the order total updated.')) return;
    try { await api(`/api/admin/cancellations/${r.id}/decide`, { method: 'POST', body: { approve, note: notes[r.id] || '' } }); toast(approve ? 'Cancellation approved' : 'Request rejected'); reload(); }
    catch (e) { toast(e.message); }
  }
  return (
    <>
      <PageHead title="Cancellation requests" sub="Customers can ask to cancel an item or a whole order until it ships." />
      <div className="adm-bar">{[['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']].map(([k, v]) => <button key={k} type="button" className="chip" aria-pressed={status === k} onClick={() => setStatus(k)}>{v}</button>)}</div>
      <State loading={loading} error={error} empty={data && !data.length && 'No requests here.'}>
        <div className="scroll"><table className="adm-table">
          <thead><tr><th>Requested</th><th>Order</th><th>Item</th><th>Customer</th><th>Reason</th><th>Decision</th></tr></thead>
          <tbody>{(data || []).map((r) => (
            <tr key={r.id}>
              <td>{when(r.created_at)}</td><td><b>{r.order_number}</b><br /><Pill s={r.order_status} /></td>
              <td>{r.product_name}{r.line_total ? <><br /><span className="muted small">{fmt(r.line_total)}</span></> : null}</td>
              <td>{r.customer_name}<br /><span className="muted small">{r.ship_phone}</span></td>
              <td><b>{r.reason}</b><br /><span className="small">{r.details}</span></td>
              <td style={{ minWidth: 240 }}>{r.status === 'pending' ? (
                <><input value={notes[r.id] || ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} placeholder="Note to customer (optional)" aria-label="Note" style={{ width: '100%' }} />
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}><button className="btn sm" type="button" onClick={() => decide(r, true)}>Approve</button><button className="btn ghost sm" type="button" onClick={() => decide(r, false)}>Reject</button></div></>
              ) : <><Pill s={r.status} />{r.admin_note && <><br /><span className="small">{r.admin_note}</span></>}</>}</td>
            </tr>))}</tbody>
        </table></div>
      </State>
    </>
  );
}
