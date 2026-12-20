import { useDialogViewport } from '../../hooks/useDialogViewport';
import { useEffect, useRef, useState } from 'react';
import { TEAM_RULES } from '../../config/constants';
import { useToast } from '../../context/ToastContext';
import { formatStudyYear, getErrorMessage } from '../../lib/format';
import { normalizeRollNumber, rollNumberSchema } from '../../lib/validation';
import { lookupStudentByRoll, sendTeamInvitation } from '../../services/api';
import type { InviteePreview } from '../../types/database';

interface InviteTeammateModalProps {
  open: boolean;
  teamId: string;
  teamName: string;
  confirmedCount: number;
  onInvited: () => Promise<void>;
  onClose: () => void;
}

export function InviteTeammateModal({
  open,
  teamId,
  teamName,
  confirmedCount,
  onInvited,
  onClose,
}: InviteTeammateModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useDialogViewport(dialogRef, open);
  const [rollQuery, setRollQuery] = useState('');
  const [preview, setPreview] = useState<InviteePreview | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open && typeof dialog.showModal === 'function') {
        dialog.showModal();
      }
    } else {
      if (dialog.open && typeof dialog.close === 'function') {
        dialog.close();
      }
      setErrorMsg(null);
      setSuccessMsg(null);
      setPreview(null);
      setRollQuery('');
    }
  }, [open]);

  const atCapacity = confirmedCount >= TEAM_RULES.maxConfirmedMembers;

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setPreview(null);

    if (atCapacity) {
      setErrorMsg(`Your team already has ${TEAM_RULES.maxConfirmedMembers} confirmed members.`);
      return;
    }

    const clean = normalizeRollNumber(rollQuery);
    const parsed = rollNumberSchema.safeParse(clean);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid roll number.');
      return;
    }

    setLookingUp(true);
    try {
      const result = await lookupStudentByRoll(clean);
      if (!result) {
        setErrorMsg(
          `No completed profile found for ${clean}. Ask your teammate to sign in with Google and complete onboarding first.`
        );
      } else {
        setPreview(result);
      }
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to look up student.'));
    } finally {
      setLookingUp(false);
    }
  };

  const handleSendInvite = async () => {
    if (!preview) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSending(true);
    try {
      await sendTeamInvitation(teamId, preview.roll_number);
      await onInvited();
      setSuccessMsg(`Invitation sent to ${preview.full_name} (${preview.roll_number})!`);
      showSuccess('Invitation Sent!', `${preview.full_name} (${preview.roll_number}) was invited.`);
      setPreview(null);
      setRollQuery('');
    } catch (err) {
      const message = getErrorMessage(err, 'Unable to send invitation.');
      setErrorMsg(message);
      showError('Invitation Failed', message);
    } finally {
      setSending(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby="invite-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!sending && !lookingUp) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) if (!sending && !lookingUp) onClose();
      }}
    >
      <div className="dialog-shell">
        <div className="dialog-head">
          <span className="ps-badge">Invite Teammate</span>
          <button
            type="button"
            className="dialog-close-btn"
            aria-label="Close invite modal"
            onClick={onClose}
          >
            &times;
          </button>
        </div>

        <h1 id="invite-modal-title" className="dialog-title">
          Add a member to {teamName}
        </h1>
        <p className="field-hint" style={{ fontSize: '0.88rem', marginBottom: '1rem' }}>
          Look up a 2nd or 3rd year Mepco teammate by their roll number. They will receive an instant
          in-app notification.
        </p>

        {errorMsg && (
          <div className="alert-banner alert-error" role="alert">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="alert-banner alert-success" role="status">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleLookup} noValidate>
          <div className="field-group">
            <label htmlFor="modal-invite-roll" className="field-label">
              Teammate Roll Number
            </label>
            <div className="invite-lookup-row">
              <input
                id="modal-invite-roll"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={8}
                className="field-input"
                placeholder="e.g., 24BCS173 or 25ECE042"
                value={rollQuery}
                onChange={(e) => setRollQuery(normalizeRollNumber(e.target.value))}
                disabled={atCapacity || lookingUp}
              />
              <button
                type="submit"
                className="btn-primary-blue"
                disabled={atCapacity || lookingUp}
                style={{ flexShrink: 0 }}
              >
                {lookingUp ? 'Searching...' : 'Lookup'}
              </button>
            </div>
          </div>
        </form>

        {preview && (
          <div className="member-row" style={{ marginTop: '0.75rem' }}>
            <div className="member-info">
              <strong>
                {preview.full_name} ({preview.roll_number})
              </strong>
              <span>
                {preview.department_code} &bull; {formatStudyYear(preview.year_of_study)}
                {preview.section_code ? ` · Sec ${preview.section_code}` : ''}
                {preview.already_in_team ? ' · Already in a team' : ' · Available'}
              </span>
            </div>
            <button
              type="button"
              className="cta-yellow cta-compact"
              disabled={sending || preview.already_in_team}
              onClick={handleSendInvite}
            >
              {sending ? 'Sending...' : preview.already_in_team ? 'Unavailable' : 'Send Invite'}
            </button>
          </div>
        )}

        <div className="dialog-actions" style={{ marginTop: '1.25rem' }}>
          <button type="button" className="btn-soft" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}
