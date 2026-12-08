import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PortalLayout } from '../components/layout/PortalLayout';
import { TEAM_RULES } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { ALL_PROBLEMS } from '../data/problems';
import { getErrorMessage } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';
import { normalizeRollNumber, rollNumberSchema } from '../lib/validation';
import {
  cancelTeamInvitation,
  fetchProblemStatements,
  leaveTeam,
  lookupStudentByRoll,
  removeTeamMember,
  selectTeamProblemStatement,
  sendTeamInvitation,
  submitChangeRequest,
  transferLeadership,
} from '../services/api';
import type { ChangeRequestType, InviteePreview, ProblemStatement } from '../types/database';

export function TeamPage() {
  const { profile, team, members, teamInvitations, refreshUserState } = useAuth();

  const [problems, setProblems] = useState<ProblemStatement[]>(ALL_PROBLEMS);
  const [rollQuery, setRollQuery] = useState('');
  const [preview, setPreview] = useState<InviteePreview | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [changeType, setChangeType] = useState<ChangeRequestType>('problem_statement');
  const [changeDetails, setChangeDetails] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [submittingChange, setSubmittingChange] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    fetchProblemStatements()
      .then((list) => {
        if (active && list.length > 0) setProblems(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!team) {
    return (
      <PortalLayout>
        <div className="portal-card" style={{ maxWidth: 560, marginInline: 'auto', textAlign: 'center' }}>
          <h2>No Active Team Yet</h2>
          <p className="field-hint" style={{ fontSize: '0.92rem', margin: '0.65rem 0 1.25rem' }}>
            Create a new team or accept a pending invitation from your Student Dashboard.
          </p>
          <Link to="/dashboard" className="btn-primary-blue">
            Go to Dashboard
          </Link>
        </div>
      </PortalLayout>
    );
  }

  const isLeader = Boolean(profile && team.leader_id === profile.id);
  const isDraft = team.status === 'draft';
  const selectedProblem = team.selected_ps_id
    ? problems.find((p) => p.id === team.selected_ps_id) ?? null
    : null;

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setPreview(null);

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
        setErrorMsg(`No completed student profile found for roll number ${clean}.`);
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
    setInfoMsg(null);
    setSendingInvite(true);
    try {
      await sendTeamInvitation(team.id, preview.roll_number);
      await refreshUserState();
      setInfoMsg(`Invitation sent to ${preview.full_name} (${preview.roll_number}).`);
      setPreview(null);
      setRollQuery('');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to send invitation.'));
    } finally {
      setSendingInvite(false);
    }
  };

  const handleCancelInvite = async (inviteId: string) => {
    setErrorMsg(null);
    setBusyAction(inviteId);
    try {
      await cancelTeamInvitation(inviteId);
      await refreshUserState();
      setInfoMsg('Invitation cancelled.');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to cancel invitation.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveMember = async (studentId: string, name: string) => {
    setErrorMsg(null);
    setBusyAction(`remove-${studentId}`);
    try {
      await removeTeamMember(team.id, studentId);
      await refreshUserState();
      setInfoMsg(`Removed ${name} from the team.`);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to remove member.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleTransferLeader = async (studentId: string, name: string) => {
    setErrorMsg(null);
    setBusyAction(`transfer-${studentId}`);
    try {
      await transferLeadership(team.id, studentId);
      await refreshUserState();
      setInfoMsg(`Transferred team leadership to ${name}.`);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to transfer leadership.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeaveTeam = async () => {
    setErrorMsg(null);
    setBusyAction('leave');
    try {
      await leaveTeam(team.id);
      await refreshUserState();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to leave team.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectPs = async (psId: number) => {
    if (!psId) return;
    setErrorMsg(null);
    setBusyAction('ps');
    try {
      await selectTeamProblemStatement(team.id, psId);
      await refreshUserState();
      setInfoMsg('Problem statement updated.');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to update problem statement.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!changeReason.trim()) {
      setErrorMsg('Please enter a reason for your change request.');
      return;
    }

    setSubmittingChange(true);
    try {
      await submitChangeRequest(
        team.id,
        changeType,
        { requested_details: changeDetails.trim() },
        changeReason.trim()
      );
      await refreshUserState();
      setChangeDetails('');
      setChangeReason('');
      setInfoMsg('Change request submitted for admin review.');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to submit change request.'));
    } finally {
      setSubmittingChange(false);
    }
  };

  return (
    <PortalLayout>
      <section className="portal-hero-banner">
        <div>
          <span className="status-badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
            {team.team_code} &bull; {isLeader ? 'Team Leader' : 'Team Member'}
          </span>
          <h1>{team.team_name}</h1>
          <p>
            {members.length} of {TEAM_RULES.maxConfirmedMembers} confirmed members (minimum{' '}
            {TEAM_RULES.minConfirmedMembers} required to register).
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`status-badge ${isDraft ? 'badge-draft' : 'badge-registered'}`}>
            {isDraft ? 'Draft' : 'Registered'}
          </span>
          {isDraft ? (
            <Link to="/register" className="btn-soft">
              Final Registration &rarr;
            </Link>
          ) : (
            <Link to="/registration-success" className="btn-soft">
              View Confirmation &rarr;
            </Link>
          )}
        </div>
      </section>

      {errorMsg && (
        <div className="alert-banner alert-error" role="alert">
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="alert-banner alert-success" role="status">
          {infoMsg}
        </div>
      )}

      <div className="dash-grid">
        <div className="portal-card dash-col-6">
          <div className="portal-card-head">
            <h2>Confirmed Team Roster ({members.length}/{TEAM_RULES.maxConfirmedMembers})</h2>
            {!isLeader && isDraft && (
              <button
                type="button"
                className="btn-danger-soft"
                disabled={busyAction === 'leave'}
                onClick={handleLeaveTeam}
              >
                Leave Team
              </button>
            )}
          </div>

          <div className="member-list">
            {members.map((m) => {
              const memberIsLeader = m.student_id === team.leader_id;
              const initials = m.full_name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() ?? '')
                .join('');
              return (
                <div key={m.id} className="member-row">
                  <div className="member-info-with-avatar">
                    <span className="member-avatar-circle" aria-hidden="true">
                      {initials || 'M'}
                    </span>
                    <div className="member-info">
                      <strong>
                        {m.full_name} {memberIsLeader ? '· Leader' : ''}
                      </strong>
                      <span>
                        {m.roll_number} &bull; {m.department_code} &bull;{' '}
                        {m.year_of_study === 3 ? '3rd Year' : '2nd Year'}
                        {m.section_code ? ` · Sec ${m.section_code}` : ''}
                      </span>
                    </div>
                  </div>

                  {isLeader && isDraft && !memberIsLeader && (
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn-soft"
                        disabled={busyAction === `transfer-${m.student_id}`}
                        onClick={() => handleTransferLeader(m.student_id, m.full_name)}
                      >
                        Make Leader
                      </button>
                      <button
                        type="button"
                        className="btn-danger-soft"
                        disabled={busyAction === `remove-${m.student_id}`}
                        onClick={() => handleRemoveMember(m.student_id, m.full_name)}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {isDraft &&
              Array.from({ length: Math.max(0, TEAM_RULES.maxConfirmedMembers - members.length) }).map(
                (_, idx) => {
                  const slotNum = members.length + idx + 1;
                  const isRequired = slotNum <= TEAM_RULES.minConfirmedMembers;
                  return (
                    <div key={`empty-slot-${slotNum}`} className="member-slot-empty">
                      <span>Open Slot {slotNum} of {TEAM_RULES.maxConfirmedMembers}</span>
                      <span className={`status-badge ${isRequired ? 'badge-draft' : 'badge-pending'}`}>
                        {isRequired ? 'Required' : 'Optional'}
                      </span>
                    </div>
                  );
                }
              )}
          </div>
        </div>

        <div className="portal-card dash-col-6">
          <div className="portal-card-head">
            <h2>Problem Statement</h2>
            <span className={`status-badge ${selectedProblem ? 'badge-registered' : 'badge-draft'}`}>
              {selectedProblem ? `#${String(selectedProblem.id).padStart(2, '0')} Selected` : 'Unselected'}
            </span>
          </div>

          {selectedProblem ? (
            <div style={{ marginBottom: '1rem' }}>
              <strong style={{ display: 'block', fontSize: '1rem', marginBottom: '0.25rem' }}>
                {selectedProblem.title}
              </strong>
              <span className="field-hint">
                Domain: {selectedProblem.domain} &bull; {selectedProblem.demo}
              </span>
            </div>
          ) : (
            <p className="field-hint" style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
              No problem statement selected yet. Teams can pick any of the 22 challenges regardless of
              department.
            </p>
          )}

          {isLeader && isDraft && (
            <div className="field-group" style={{ marginBottom: 0 }}>
              <label htmlFor="team-ps-select" className="field-label">
                Quick Select Problem Statement
              </label>
              <select
                id="team-ps-select"
                className="field-select"
                value={team.selected_ps_id ?? ''}
                disabled={busyAction === 'ps'}
                onChange={(e) => handleSelectPs(Number(e.target.value))}
              >
                <option value="">-- Choose a Problem Statement --</option>
                {problems
                  .filter((p) => p.is_active !== false)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      #{String(p.id).padStart(2, '0')} [{p.domain}] {p.title}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {isLeader && isDraft && (
          <div className="portal-card dash-col-12">
            <div className="portal-card-head">
              <h2>Invite Teammates by Roll Number</h2>
              <span className="status-badge badge-pending">
                {members.length}/{TEAM_RULES.maxConfirmedMembers} Filled
              </span>
            </div>

            <form
              onSubmit={handleLookup}
              style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end' }}
            >
              <div className="field-group" style={{ flex: '1 1 260px', marginBottom: 0 }}>
                <label htmlFor="invite-roll" className="field-label">
                  Teammate Roll Number
                </label>
                <input
                  id="invite-roll"
                  type="text"
                  className="field-input"
                  placeholder="e.g., 24CS042"
                  value={rollQuery}
                  onChange={(e) => setRollQuery(normalizeRollNumber(e.target.value))}
                />
              </div>
              <button type="submit" className="btn-primary-blue" disabled={lookingUp}>
                {lookingUp ? 'Searching...' : 'Lookup Student'}
              </button>
            </form>

            {preview && (
              <div className="member-row" style={{ marginTop: '1rem' }}>
                <div className="member-info">
                  <strong>
                    {preview.full_name} ({preview.roll_number})
                  </strong>
                  <span>
                    {preview.department_code} &bull; {preview.year_of_study} Year
                    {preview.already_in_team ? ' · Already in a team' : ' · Eligible'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-primary-blue"
                  disabled={sendingInvite || preview.already_in_team}
                  onClick={handleSendInvite}
                >
                  {sendingInvite ? 'Sending...' : preview.already_in_team ? 'Unavailable' : 'Send Invite'}
                </button>
              </div>
            )}

            {teamInvitations.length > 0 && (
              <div style={{ marginTop: '1.25rem' }}>
                <h3 style={{ fontSize: '0.95rem', marginBottom: '0.65rem' }}>Outgoing Invitations</h3>
                <div className="invite-list">
                  {teamInvitations.map((inv) => (
                    <div key={inv.id} className="invite-row">
                      <div className="member-info">
                        <strong>
                          {inv.invited_student_name ?? inv.invited_roll_number} ({inv.invited_roll_number})
                        </strong>
                        <span>
                          {inv.invited_department ?? '—'} &bull;{' '}
                          {inv.invited_year ?? '—'} Year
                        </span>
                      </div>
                      <div className="row-actions">
                        <span
                          className={`status-badge ${
                            inv.status === 'accepted'
                              ? 'badge-registered'
                              : inv.status === 'pending'
                              ? 'badge-pending'
                              : 'badge-rejected'
                          }`}
                        >
                          {inv.status}
                        </span>
                        {inv.status === 'pending' && (
                          <button
                            type="button"
                            className="btn-danger-soft"
                            disabled={busyAction === inv.id}
                            onClick={() => handleCancelInvite(inv.id)}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!isDraft && (
          <div className="portal-card dash-col-12">
            <div className="portal-card-head">
              <h2>Request Post-Registration Change</h2>
              <span className="status-badge badge-registered">Locked Registration</span>
            </div>
            <p className="field-hint" style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
              Registered teams are locked. Submit a formal request below if your team needs an admin-approved
              update.
            </p>
            <form onSubmit={handleSubmitChangeRequest} noValidate>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div className="field-group">
                  <label htmlFor="change-type" className="field-label">
                    Request Type
                  </label>
                  <select
                    id="change-type"
                    className="field-select"
                    value={changeType}
                    onChange={(e) => setChangeType(e.target.value as ChangeRequestType)}
                  >
                    <option value="problem_statement">Problem Statement Change</option>
                    <option value="member_replacement">Member Replacement</option>
                    <option value="leadership_change">Leadership Change</option>
                    <option value="team_name">Team Name Change</option>
                    <option value="cancellation">Team Cancellation</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="change-details" className="field-label">
                    Requested Change Details
                  </label>
                  <input
                    id="change-details"
                    type="text"
                    className="field-input"
                    placeholder="e.g., Switch PS from #04 to #19 or swap 24CS010"
                    value={changeDetails}
                    onChange={(e) => setChangeDetails(e.target.value)}
                  />
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="change-reason" className="field-label">
                  Reason / Justification
                </label>
                <textarea
                  id="change-reason"
                  rows={3}
                  className="field-textarea"
                  placeholder="Briefly explain why this change is needed..."
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn-primary-blue" disabled={submittingChange}>
                {submittingChange ? 'Submitting Request...' : 'Submit Change Request'}
              </button>
            </form>
          </div>
        )}
      </div>
    </PortalLayout>
  );
}
