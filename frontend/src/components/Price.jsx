import React from 'react';
import NS from '../lib/store';

/** Price with original price struck through and the discount badge. */
export default function Price({ product, qty = 1 }) {
  const e = NS.effective(product);
  return (
    <span>
      <span className="price">{NS.fmt(e.price * qty)}</span>
      {e.was > 0 && <><span className="was">{NS.fmt(e.was * qty)}</span> <span className="tag">−{e.pct}%</span></>}
    </span>
  );
}
