import React, { useEffect, useRef } from 'react';

/** Accessible dialog: Esc or the ✕ closes it, focus moves inside. */
export default function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    const onCancel = (e) => { e.preventDefault(); onClose(); };
    el.addEventListener('cancel', onCancel);
    return () => el.removeEventListener('cancel', onCancel);
  }, [onClose]);
  return (
    <dialog ref={ref} className={`modal${wide ? ' wide' : ''}`} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="modal-in">
        <header><h2>{title}</h2><button type="button" className="ibtn" aria-label="Close" onClick={onClose}>✕</button></header>
        {children}
      </div>
    </dialog>
  );
}
