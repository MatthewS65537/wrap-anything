import { useEffect, useId, useRef } from 'react';
import { IconClose } from './icons';

/** A modal: a centred card on a desktop, a sheet from the bottom edge on a phone. */
export function Sheet({ title, onClose, children, wide, busy }: {
  title: string; onClose: () => void; children: React.ReactNode; wide?: boolean;
  /** Work is under way, so a stray tap outside must not close it. */
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { 
    const d = ref.current!;
    d.showModal();
    // The browser focuses the first control, which is Close. Start at the sheet itself unless a field asked for focus.
    if (!document.activeElement?.matches('input')) d.focus();
  }, []);
  return (
    <dialog
      ref={ref} tabIndex={-1} className="sheet" data-wide={wide || undefined} aria-labelledby={id}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onPointerDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}
    >
      <header className="sheet-head">
        <h2 id={id}>{title}</h2>
        <button className="icon-btn" onClick={onClose} aria-label={'Close ' + title.toLowerCase()}><IconClose /></button>
      </header>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
