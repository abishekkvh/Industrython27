import { useEffect, useId, useRef, type ReactNode } from 'react';

export function WorkspaceDialog({ title, children, onClose, busy = false }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className="workspace-dialog" aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="portal-card-head"><h2 id={titleId}>{title}</h2>
      <button type="button" className="btn-soft" aria-label="Close dialog" disabled={busy} onClick={onClose}>×</button>
    </div><div className="workspace-dialog-body">{children}</div>
  </dialog>;
}
