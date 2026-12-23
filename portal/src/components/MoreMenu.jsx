import { useEffect, useRef, useState } from 'react';

// The less used buttons of a page behind one button. The buttons stay on the page while the list is
// closed, because some of them hold the dialog they open.
export default function MoreMenu({ label, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className={`more${open ? ' is-open' : ''}`} ref={ref}>
      <button type="button" className="btn btn--ghost" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>{label} <span aria-hidden="true">▾</span></button>
      <div className="more__list" onClick={(e) => { if (e.target.closest('.more__list > .btn')) setOpen(false); }}>{children}</div>
    </div>
  );
}
