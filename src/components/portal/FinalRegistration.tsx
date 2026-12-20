import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatISTDateTime, getErrorMessage } from '../../lib/format';
import { REGISTRATION_DECLARATION, registrationReadiness } from '../../lib/team';
import { submitFinalRegistration } from '../../services/api';
import type { ProblemStatement } from '../../types/database';
import { SubmissionFormNotice } from './SubmissionFormNotice';
import { WorkspaceDialog } from './WorkspaceDialog';

export function FinalRegistration({ problem }: { problem: ProblemStatement | null }) {
  const { team, profile, members, eventSettings, teamInvitations, refreshUserState } = useAuth();
  const [review, setReview] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [cancelInvites, setCancelInvites] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const { showSuccess, showError } = useToast();
  if (!team) return null;
  const pending = teamInvitations.filter(i => i.status === 'pending').length;
  const checks = registrationReadiness(team, members, problem, eventSettings, profile?.id);
  const ready = checks.every(c => c.ready);
  const finalize = async () => {
    if (inFlight.current || !ready || !accepted || (pending > 0 && !cancelInvites)) return;
    inFlight.current = true; setBusy(true); setError(null);
    try {
      await submitFinalRegistration(team.id, REGISTRATION_DECLARATION, cancelInvites);
      await refreshUserState();
      setReview(false);
      showSuccess('Registration Confirmed!', `${team.team_name} is officially registered and locked.`);
    } catch (err) {
      const message = getErrorMessage(err, 'Unable to finalize registration.');
      setError(message);
      showError('Registration Failed', message);
    }
    finally { inFlight.current = false; setBusy(false); }
  };
  if (team.status === 'registered') return <section className="portal-card dash-col-5 registration-confirmed" role="status">
    <span className="status-badge badge-registered">Registration confirmed · Locked</span>
    <h2>Registration Confirmed</h2><strong className="mission-code-badge">{team.team_code}</strong>
    <p>Registered {formatISTDateTime(team.registered_at)} IST</p>
    <p className="field-hint">Registration is locked. Any changes require admin approval — contact the organizing committee for assistance.</p>
    <SubmissionFormNotice team={team} members={members} profile={profile} problem={problem} />
  </section>;
  return <section className="portal-card dash-col-5" id="registration">
    <div className="portal-card-head">
      <h2>Finalize Registration</h2>
      <span className={`status-badge ${ready ? 'badge-registered' : 'badge-draft'}`}>
        {ready ? 'Ready' : 'In Progress'}
      </span>
    </div>
    <div className="readiness-list">{checks.map(c => <div className="readiness-row" key={c.label}>
      <span>{c.label}</span><span className={`status-badge ${c.ready ? 'badge-registered' : 'badge-draft'}`}>{c.ready ? 'Ready' : 'Pending'}</span>
    </div>)}</div>
    {!ready && <ul className="readiness-reasons">{checks.filter(c => !c.ready).map(c => <li key={c.label}>{c.reason}</li>)}</ul>}
    <SubmissionFormNotice team={team} members={members} profile={profile} problem={problem} compact />
    <p className="field-hint">Review your crew and accept the declaration before locking your entry.</p>
    <button className="cta-yellow btn-full" disabled={!ready} onClick={() => { setReview(true); setAccepted(false); setCancelInvites(false); setError(null); }}>Finalize Registration</button>
    {review && <WorkspaceDialog title="Confirm Final Registration" busy={busy} onClose={() => setReview(false)}>
      <h3>{team.team_name} <span className="mission-code-badge">{team.team_code}</span></h3>
      <ul className="review-crew">{members.map(m => <li key={m.student_id}><strong>{m.full_name}</strong> · {m.roll_number}<br />{m.department_code} · Year {m.year_of_study} · {m.role}</li>)}</ul>
      <p><strong>Challenge #{problem?.id}</strong> · {problem?.title}</p>
      <p className="alert-banner alert-info">Registration confirms automatically. After submission, changes require admin approval.</p>
      <label className="workspace-check"><input type="checkbox" checked={accepted} disabled={busy} onChange={e => setAccepted(e.target.checked)} />{REGISTRATION_DECLARATION}</label>
      {pending > 0 && <label className="workspace-check"><input type="checkbox" checked={cancelInvites} disabled={busy} onChange={e => setCancelInvites(e.target.checked)} />Cancel {pending} outstanding invitation(s) when finalizing.</label>}
      {!ready && <p role="alert">Team readiness changed. Close this review and check the workspace.</p>}
      {error && <p role="alert" className="alert-banner alert-error">{error}</p>}
      <div className="workspace-dialog-actions"><button className="btn-soft" disabled={busy} onClick={() => setReview(false)}>Keep editing</button>
        <button className="cta-yellow" disabled={busy || !ready || !accepted || (pending > 0 && !cancelInvites)} onClick={() => void finalize()}>{busy ? 'Registering…' : 'Confirm & lock registration'}</button></div>
    </WorkspaceDialog>}
  </section>;
}
