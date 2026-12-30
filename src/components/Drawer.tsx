import { useEffect, useRef, type ReactNode } from 'react';

interface Props { reference: string; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }

export function Drawer({ reference, title, onClose, children, footer }: Props) {
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    close.current?.focus();
    return () => previous?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div className="scrim on" onClick={onClose} />
      <aside className="drawer open" role="dialog" aria-label={title}>
        <div className="dh">
          <div className="t"><div className="ref">{reference}</div><h2>{title}</h2></div>
          <button ref={close} className="btn sm ghost" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div className="db">{children}</div>
        {footer && <div className="df">{footer}</div>}
      </aside>
    </>
  );
}
