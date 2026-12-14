import { useDialogViewport } from '../../hooks/useDialogViewport';
import { useEffect, useRef } from 'react';
import { SCHEDULE_SLOTS } from '../../data/problems';
import type { ProblemStatement } from '../../types/database';

interface ChallengeDetailModalProps {
  problem: ProblemStatement | null;
  onClose: () => void;
}

export function ChallengeDetailModal({ problem, onClose }: ChallengeDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogViewport(dialogRef, Boolean(problem));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (problem) {
      if (!dialog.open && typeof dialog.showModal === 'function') {
        dialog.showModal();
      }
    } else if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    }
  }, [problem]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="challenge-detail-dialog"
      className="modal-dialog modal-dialog-wide"
      aria-labelledby="challenge-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="dialog-shell">
        <div className="dialog-head">
          <div className="dialog-badges">
            <span className="ps-badge" id="challenge-dialog-domain">
              {problem?.domain ?? 'Domain'}
            </span>
            <span className="challenge-num-badge" id="challenge-dialog-num">
              #{problem ? String(problem.id).padStart(2, '0') : '01'}
            </span>
          </div>
          <button
            type="button"
            className="dialog-close-btn"
            aria-label="Close challenge details"
            onClick={onClose}
          >
            &times;
          </button>
        </div>

        <h1 id="challenge-dialog-title" className="dialog-title">
          {problem?.title ?? 'Challenge Title'}
        </h1>

        <div className="dialog-block">
          <h2>Industry Context &amp; Problem</h2>
          <p id="challenge-dialog-context">{problem?.context ?? ''}</p>
        </div>

        <div className="dialog-block">
          <h2>Challenge for Student Teams</h2>
          <p id="challenge-dialog-task">{problem?.challenge ?? ''}</p>
        </div>

        <div className="dialog-block dialog-block-gold">
          <h2>Expected Demonstration</h2>
          <p id="challenge-dialog-demo">{problem?.demo ?? ''}</p>
        </div>

        {problem?.mix && !/suggested\s*stack/i.test(problem.mix) && (
          <div className="dialog-meta-foot" id="challenge-dialog-mix">
            {problem.mix}
          </div>
        )}

        <div className="dialog-actions">
          <button type="button" className="cta-yellow cta-compact" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}

interface ScheduleModalProps {
  open: boolean;
  onClose: () => void;
}

export function ScheduleModal({ open, onClose }: ScheduleModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogViewport(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open && typeof dialog.showModal === 'function') {
        dialog.showModal();
      }
    } else if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    }
  }, [open]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="schedule-dialog"
      className="modal-dialog modal-dialog-wide"
      aria-labelledby="schedule-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="dialog-shell">
        <div className="dialog-head">
          <span className="ps-badge">24-Hour Schedule &bull; Event Flow</span>
          <button
            type="button"
            className="dialog-close-btn"
            aria-label="Close schedule"
            onClick={onClose}
          >
            &times;
          </button>
        </div>
        <h1 id="schedule-dialog-title" className="dialog-title">
          24-Hour Hackathon Schedule
        </h1>
        <div className="schedule-scroll">
          <table className="data-table schedule-table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Activity</th>
              </tr>
            </thead>
            <tbody>
              {SCHEDULE_SLOTS.map((slot) => (
                <tr key={slot.time}>
                  <th scope="row">{slot.time}</th>
                  <td>{slot.activity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="dialog-actions">
          <button type="button" className="cta-yellow cta-compact" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}
