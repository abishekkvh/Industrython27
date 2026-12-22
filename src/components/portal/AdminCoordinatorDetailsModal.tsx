import { useEffect, useId, useRef } from 'react';
import { useDialogViewport } from '../../hooks/useDialogViewport';
import { normalizeEmail } from '../../lib/validation';
import type { CoordinatorRecord } from '../../types/database';

interface AdminCoordinatorDetailsModalProps {
  coordinator: CoordinatorRecord | null;
  currentUserEmail?: string | null;
  busy?: boolean;
  onRevoke?: (email: string, fullName: string) => void;
  onClose: () => void;
}

function getCoordinatorInitials(fullName: string): string {
  const words = fullName
    .replace(/\b(dr|mr|mrs|ms|prof)\.?\b/gi, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'C';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ''}${words[words.length - 1][0] ?? ''}`.toUpperCase();
}

export function AdminCoordinatorDetailsModal({
  coordinator,
  currentUserEmail,
  busy = false,
  onRevoke,
  onClose,
}: AdminCoordinatorDetailsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogViewport(dialogRef, Boolean(coordinator));
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!coordinator || !dialog) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [coordinator]);

  if (!coordinator) return null;

  const isSelf =
    Boolean(currentUserEmail) &&
    normalizeEmail(currentUserEmail ?? '') === normalizeEmail(coordinator.email);
  const isStudentAdmin = Boolean(coordinator.student_roll_number);
  const roleLabel = coordinator.role === 'super_admin' ? 'Super Admin' : 'Organizer';
  const initials = getCoordinatorInitials(coordinator.full_name);

  const subtitle = isStudentAdmin
    ? `Student Coordinator (${coordinator.student_roll_number}) · ${roleLabel}`
    : [coordinator.designation, 'Faculty Coordinator'].filter(Boolean).join(' · ');

  const stats = isStudentAdmin
    ? [
        { label: 'Roll No.', value: coordinator.student_roll_number ?? '—' },
        { label: 'Role', value: roleLabel },
        { label: 'Status', value: coordinator.is_active ? 'Active' : 'Pending' },
      ]
    : [
        { label: 'Qualification', value: coordinator.qualification || 'Faculty' },
        { label: 'Experience', value: coordinator.experience || '—' },
        { label: 'Contact', value: coordinator.phone || '—' },
      ];

  return (
    <dialog
      ref={dialogRef}
      className="workspace-dialog coordinator-profile-dialog"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = Array.from(
          dialogRef.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'
          ) ?? []
        );
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onClick={(event) => {
        const rect = dialogRef.current?.getBoundingClientRect();
        if (
          !busy &&
          event.target === dialogRef.current &&
          rect &&
          (event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom)
        ) {
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="coordinator-sky-banner">
        <svg className="coordinator-sky-clouds" viewBox="0 0 420 130" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M-10 105C25 70 72 72 105 95C142 52 215 56 248 94C284 68 345 72 378 98C398 86 415 88 430 98V135H-10V105Z"
            fill="rgba(255,255,255,0.45)"
          />
          <path
            d="M40 120C82 94 135 98 168 118C205 88 265 92 298 116C335 98 380 102 425 118V135H40V120Z"
            fill="rgba(255,255,255,0.72)"
          />
        </svg>
        <button
          type="button"
          className="coordinator-banner-close"
          aria-label="Close dialog"
          disabled={busy}
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <div className="coordinator-card-body">
        <div className="coordinator-avatar-ring" aria-hidden="true">
          <div className="coordinator-avatar-inner">{initials}</div>
        </div>

        <h2 id={titleId} className="coordinator-card-name">
          {coordinator.full_name}
        </h2>
        <p className="coordinator-card-sub">{subtitle}</p>

        <div className="coordinator-pill-row">
          <span className={`status-badge ${coordinator.is_active ? 'badge-registered' : 'badge-pending'}`}>
            {coordinator.is_active ? 'Active' : 'Pending 1st Login'}
          </span>
          <span className="status-badge badge-draft">{roleLabel}</span>
        </div>

        <div className="coordinator-stats-capsule" role="group" aria-label="Coordinator details">
          {stats.map((item) => (
            <div key={item.label} className="coordinator-stat-cell">
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </div>
          ))}
        </div>

        <div className="coordinator-email-chip">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="2" y="4" width="20" height="16" rx="2" />
            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
          </svg>
          <span>{coordinator.email}</span>
        </div>

        <div className="coordinator-modal-actions">
          <button type="button" className="btn-soft" disabled={busy} onClick={onClose}>
            Close
          </button>
          {onRevoke && !isSelf && (
            <button
              type="button"
              className="btn-danger-soft"
              disabled={busy}
              onClick={() => onRevoke(coordinator.email, coordinator.full_name)}
            >
              Revoke Access
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
