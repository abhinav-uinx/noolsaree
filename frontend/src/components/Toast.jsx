import React, { useEffect, useState } from 'react';

let push = () => {};
/** toast('Saved') from anywhere. */
export function toast(msg) { push(msg); }

export default function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    push = (msg) => {
      const id = Math.random();
      setItems((x) => [...x, { id, msg }]);
      setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 2600);
    };
    return () => { push = () => {}; };
  }, []);
  return items.map((t, i) => <div key={t.id} className="toast" role="status" style={{ bottom: 24 + i * 56 }}>{t.msg}</div>);
}
