import React from 'react';
import { Link } from 'react-router-dom';
import AccountPage from '../../components/AccountPage';
import useStore from '../../lib/useStore';

const FAQ = [
  ['How do I track my order?', <>Open <Link to="/orders">My orders</Link> and press <b>Track order</b>. You’ll see each step, the courier and the tracking number once it ships.</>],
  ['Can I cancel?', 'Yes — until the order ships. Use “Cancel order” or “Cancel this item” on My orders. We reply to every request, and you can ask again if needed.'],
  ['Something is wrong with my parcel', 'Raise a complaint on that item within 2 days of delivery — add a photo if you can. We’ll replace, refund or fix it.'],
  ['How do I pay?', 'Cash on delivery, or UPI after we confirm your order by phone.'],
  ['How long does delivery take?', 'Most orders arrive in 5–8 days. Your expected date is shown on the order once it’s confirmed.'],
  ['Caring for Kanchipuram silk', 'Dry clean only. Store folded in a muslin cloth, refold every few months, and keep away from direct sunlight and perfume.'],
];

/** /account/help — contact options and common questions. Guests can open it too. */
export default function Help() {
  const NS = useStore();
  const c = NS.contact();
  const wa = NS.whatsapp('Hello Noolsaree, I need help with');
  return (
    <AccountPage title="Help & support">
      <div className="eyebrow">Help &amp; support</div>
      <h1 className="pagetitle">How can we help?</h1>
      <div className="acc-quick" style={{ marginTop: 18 }}>
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer"><b>WhatsApp us</b><span>Fastest reply{c.hours ? ` · ${c.hours}` : ''}</span></a>}
        {c.email && <a href={`mailto:${c.email}`}><b>Email</b><span>{c.email}</span></a>}
        <Link to="/orders"><b>My orders</b><span>Track, cancel or raise a complaint</span></Link>
      </div>
      <section className="acc-card">
        <div className="acc-card-h"><h2>Common questions</h2></div>
        <div className="faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
    </AccountPage>
  );
}
