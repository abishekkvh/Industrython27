import { useDialogViewport } from '../../hooks/useDialogViewport';
import { useEffect, useId, useRef, type ReactNode } from 'react';

export function WorkspaceDialog({ title, children, onClose, busy = false, className = '' }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useDialogViewport(ref, true);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus({preventScroll:true});
    };
  }, []);
  return <dialog ref={ref} className={`workspace-dialog ${className}`} aria-labelledby={titleId}
    onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const controls = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]') ?? []);
      const first=controls[0], last=controls[controls.length-1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}
    onClick={event => {
      const rect = ref.current?.getBoundingClientRect();
      if (!busy && event.target === ref.current && rect && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) onClose();
    }}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="portal-card-head"><h2 id={titleId}>{title}</h2>
      <button type="button" className="btn-soft" aria-label="Close dialog" disabled={busy} onClick={onClose}>×</button>
    </div><div className="workspace-dialog-body">{children}</div>
  </dialog>;
}
