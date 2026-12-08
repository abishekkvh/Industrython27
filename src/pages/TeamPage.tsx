import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChallengeDetailModal } from '../components/landing/LandingModals';
import { PortalLayout } from '../components/layout/PortalLayout';
import { ChallengePickerModal } from '../components/portal/ChallengePickerModal';
import { InviteTeammateModal } from '../components/portal/InviteTeammateModal';
import { MissionJourney } from '../components/portal/MissionJourney';
import { EVENT_INFO, TEAM_RULES } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { ALL_PROBLEMS, DOMAIN_THEME_MAP } from '../data/problems';
import { formatRelativeTime, getErrorMessage, isRegistrationWindowOpen } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  cancelTeamInvitation,
  fetchProblemStatements,
  leaveTeam,
  removeTeamMember,
  selectTeamProblemStatement,
  submitChangeRequest,
  transferLeadership,
} from '../services/api';
import type { ChangeRequestType, ProblemStatement } from '../types/database';

interface ActivityEvent {
  id: string;
  icon: string;
  title: string;
  detail: string;
  timestamp: string;
}

export function TeamPage() {
  const { profile, eventSettings, team, members, teamInvitations, changeRequests, refreshUserState } =
    useAuth();

  const [problems, setProblems] = useState<ProblemStatement[]>(ALL_PROBLEMS);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [inspectedProblem, setInspectedProblem] = useState<ProblemStatement | null>(null);
  const [selectingPsId, setSelectingPsId] = useState<number | null>(null);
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

  const activityFeed = useMemo<ActivityEvent[]>(() => {
    if (!team) return [];
    const events: ActivityEvent[] = [
      {
        id: `team-created-${team.id}`,
        icon: '🚀',
        title: 'Team Created',
        detail: `${team.team_name} (${team.team_code}) launched`,
        timestamp: team.created_at,
      },
    ];

    members.forEach((m) => {
      if (m.role !== 'leader') {
        events.push({
          id: `member-joined-${m.id}`,
          icon: '🤝',
          title: 'Member Joined',
          detail: `${m.full_name} (${m.roll_number}) joined the crew`,
          timestamp: m.joined_at,
        });
      }
    });

    teamInvitations.forEach((inv) => {
      const targetLabel = inv.invited_student_name
        ? `${inv.invited_student_name} (${inv.invited_roll_number})`
        : inv.invited_roll_number;
      events.push({
        id: `inv-sent-${inv.id}`,
        icon: '✉️',
        title: 'Invitation Sent',
        detail: `Invited ${targetLabel}`,
        timestamp: inv.created_at,
      });
      if (inv.responded_at && inv.status !== 'pending') {
        events.push({
          id: `inv-resp-${inv.id}`,
          icon: inv.status === 'accepted' ? '✓' : inv.status === 'rejected' ? '✕' : '⊘',
          title: `Invitation ${inv.status}`,
          detail: `${targetLabel} — ${inv.status}`,
          timestamp: inv.responded_at,
        });
      }
    });

    if (team.registered_at) {
      events.push({
        id: `team-reg-${team.id}`,
        icon: '🎉',
        title: 'Registration Confirmed',
        detail: `${team.team_code} locked for ${EVENT_INFO.eventDateShort}`,
        timestamp: team.registered_at,
      });
    }

    changeRequests.forEach((req) => {
      events.push({
        id: `cr-${req.id}`,
        icon: '📝',
        title: `Change Request (${req.status})`,
        detail: req.reason,
        timestamp: req.reviewed_at || req.created_at,
      });
    });

    return events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [team, members, teamInvitations, changeRequests]);

  if (!team) {
    return (
      <PortalLayout>
        <div className="portal-card" style={{ maxWidth: 560, marginInline: 'auto', textAlign: 'center' }}>
          <span className="status-badge badge-draft">No Team Yet</span>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, margin: '0.6rem 0 0.4rem' }}>
            Ready for takeoff?
          </h1>
          <p className="field-hint" style={{ fontSize: '0.92rem', marginBottom: '1.25rem' }}>
            Start a new team or accept a pending invitation from your Dashboard to unlock Mission Control.
          </p>
          <Link to="/dashboard" className="cta-yellow cta-compact">
            Go to Dashboard
          </Link>
        </div>
      </PortalLayout>
    );
  }

  const isLeader = Boolean(profile && team.leader_id === profile.id);
  const isDraft = team.status === 'draft';
  const regStatus = isRegistrationWindowOpen(eventSettings);
  const selectedProblem = team.selected_ps_id
    ? problems.find((p) => p.id === team.selected_ps_id) ?? null
    : null;
  const leaderMember = members.find((m) => m.student_id === team.leader_id);
  const progressPct = Math.min(100, Math.round((members.length / TEAM_RULES.maxConfirmedMembers) * 100));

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

  const handleSelectPs = async (problem: ProblemStatement) => {
    setErrorMsg(null);
    setSelectingPsId(problem.id);
    try {
      await selectTeamProblemStatement(team.id, problem.id);
      await refreshUserState();
      setInfoMsg(`Selected #${String(problem.id).padStart(2, '0')} — ${problem.title}`);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to update problem statement.'));
    } finally {
      setSelectingPsId(null);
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

  const memberCountValid =
    members.length >= TEAM_RULES.minConfirmedMembers &&
    members.length <= TEAM_RULES.maxConfirmedMembers;
  const canProceedRegister =
    isLeader && isDraft && memberCountValid && Boolean(selectedProblem) && regStatus.open;

  return (
    <PortalLayout>
      {/* A. Mission Header */}
      <section className="mission-header">
        <svg className="mission-cloud-decor" viewBox="0 0 260 120" fill="none" aria-hidden="true">
          <path
            d="M20 96C8 96 0 86 2 74C4 62 15 54 27 56C35 38 55 28 75 34C88 20 112 18 128 30C148 24 170 36 174 56C190 58 202 72 198 88C194 98 184 104 172 104H20V96Z"
            fill="rgba(255,255,255,0.16)"
          />
        </svg>

        <div className="mission-header-main">
          <div className="mission-kicker-row">
            <span className="mission-code-badge">{team.team_code}</span>
            <span className={`status-badge ${isDraft ? 'badge-draft' : 'badge-registered'}`}>
              {isDraft ? 'Draft Team' : 'Officially Registered'}
            </span>
            <span className="mission-date-pill">📅 {EVENT_INFO.eventDateLabel}</span>
          </div>

          <p className="mission-tagline">Great ideas take flight.</p>
          <h1>{team.team_name}</h1>
          <p className="mission-subline">
            Led by <strong>{leaderMember?.full_name ?? 'Team Leader'}</strong>
            {leaderMember?.roll_number ? ` (${leaderMember.roll_number})` : ''} &bull;{' '}
            {isLeader ? 'You have Team Leader controls' : 'Confirmed Crew Member'}
          </p>
        </div>

        <div className="mission-progress-card">
          <div className="mission-progress-top">
            <span>Crew Readiness</span>
            <strong>
              {members.length} / {TEAM_RULES.maxConfirmedMembers}
            </strong>
          </div>
          <div className="mission-progress-track" aria-hidden="true">
            <div className="mission-progress-fill" style={{ inlineSize: `${progressPct}%` }} />
          </div>
          <span className="mission-progress-note">
            {members.length < TEAM_RULES.minConfirmedMembers
              ? `${TEAM_RULES.minConfirmedMembers - members.length} more required to register`
              : 'Minimum 4-member requirement met'}
          </span>
        </div>
      </section>

      {/* B. 4-Stage Registration Journey */}
      <MissionJourney profile={profile} team={team} members={members} />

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

      {/* C. Confirmed Crew Grid (6 Slots) */}
      <section className="portal-card" style={{ marginBottom: '1.25rem' }}>
        <div className="portal-card-head">
          <div>
            <h2>Team Crew ({members.length} / {TEAM_RULES.maxConfirmedMembers} Confirmed)</h2>
            <span className="field-hint">
              Only accepted members count toward the 4&ndash;6 member requirement.
            </span>
          </div>
          <div className="row-actions">
            {isLeader && isDraft && members.length < TEAM_RULES.maxConfirmedMembers && (
              <button
                type="button"
                className="btn-primary-blue"
                onClick={() => setInviteModalOpen(true)}
              >
                + Invite Teammate
              </button>
            )}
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
        </div>

        <div className="crew-grid">
          {members.map((m) => {
            const memberIsLeader = m.student_id === team.leader_id;
            const initials = m.full_name
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() ?? '')
              .join('');

            return (
              <article
                key={m.id}
                className={`crew-card${memberIsLeader ? ' is-leader' : ''}`}
              >
                <div className="crew-card-top">
                  {m.avatar_url ? (
                    <img
                      src={m.avatar_url}
                      alt=""
                      className="crew-avatar-img"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="crew-avatar-fallback" aria-hidden="true">
                      {initials || 'M'}
                    </span>
                  )}
                  <span className={`status-badge ${memberIsLeader ? 'badge-draft' : 'badge-pending'}`}>
                    {memberIsLeader ? '★ Leader' : 'Member'}
                  </span>
                </div>

                <strong className="crew-name">{m.full_name}</strong>
                <span className="crew-roll">{m.roll_number}</span>
                <span className="crew-meta">
                  {m.department_code} &bull; {m.year_of_study === 3 ? '3rd Year' : '2nd Year'}
                  {m.section_code ? ` · Sec ${m.section_code}` : ''}
                </span>

                {isLeader && isDraft && !memberIsLeader && (
                  <div className="crew-actions">
                    <button
                      type="button"
                      className="btn-soft notif-mini-btn"
                      disabled={busyAction === `transfer-${m.student_id}`}
                      onClick={() => handleTransferLeader(m.student_id, m.full_name)}
                    >
                      Make Leader
                    </button>
                    <button
                      type="button"
                      className="btn-danger-soft notif-mini-btn"
                      disabled={busyAction === `remove-${m.student_id}`}
                      onClick={() => handleRemoveMember(m.student_id, m.full_name)}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </article>
            );
          })}

          {isDraft &&
            Array.from({ length: Math.max(0, TEAM_RULES.maxConfirmedMembers - members.length) }).map(
              (_, idx) => {
                const slotNum = members.length + idx + 1;
                const isRequired = slotNum <= TEAM_RULES.minConfirmedMembers;
                return (
                  <button
                    key={`empty-slot-${slotNum}`}
                    type="button"
                    className={`crew-slot-empty${isLeader ? ' is-clickable' : ''}`}
                    disabled={!isLeader}
                    onClick={() => isLeader && setInviteModalOpen(true)}
                  >
                    <span className="crew-slot-plus" aria-hidden="true">
                      {isLeader ? '+' : '○'}
                    </span>
                    <strong>Open Slot {slotNum}</strong>
                    <span className={`status-badge ${isRequired ? 'badge-draft' : 'badge-pending'}`}>
                      {isRequired ? 'Required (Min 4)' : 'Optional (Up to 6)'}
                    </span>
                    {isLeader && <span className="crew-slot-hint">Click to invite</span>}
                  </button>
                );
              }
            )}
        </div>
      </section>

      <div className="dash-grid">
        {/* E. Selected Problem Statement Card */}
        <section className="portal-card dash-col-7">
          <div className="portal-card-head">
            <h2>Selected Challenge</h2>
            {isLeader && isDraft && (
              <button
                type="button"
                className="btn-primary-blue"
                onClick={() => setPickerOpen(true)}
              >
                {selectedProblem ? 'Change Challenge' : 'Browse 22 Challenges'}
              </button>
            )}
          </div>

          {selectedProblem ? (
            <div
              className="selected-ps-showcase"
              data-domain-theme={DOMAIN_THEME_MAP[selectedProblem.domain]}
            >
              <div className="selected-ps-head">
                <span className="ps-badge">{selectedProblem.domain}</span>
                <span className="challenge-num-badge">
                  #{String(selectedProblem.id).padStart(2, '0')}
                </span>
              </div>
              <h3>{selectedProblem.title}</h3>
              <p>{selectedProblem.context}</p>
              <div className="selected-ps-foot">
                <span>
                  <strong>Expected Demo:</strong> {selectedProblem.demo}
                </span>
                <button
                  type="button"
                  className="btn-soft"
                  onClick={() => setInspectedProblem(selectedProblem)}
                >
                  Full Brief &rarr;
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-sky-state">
              <strong>No challenge selected yet</strong>
              <span>
                {isLeader
                  ? 'Click "Browse 22 Challenges" above to pick any problem statement across all 7 domains.'
                  : 'Your Team Leader will select 1 of the 22 challenges before final registration.'}
              </span>
            </div>
          )}
        </section>

        {/* G. Final Registration Readiness */}
        <section className="portal-card dash-col-5">
          <div className="portal-card-head">
            <h2>Registration Readiness</h2>
          </div>

          <div className="readiness-list">
            <div className="readiness-row">
              <span>Team Leader Assigned</span>
              <span className="status-badge badge-registered">Ready</span>
            </div>
            <div className="readiness-row">
              <span>
                Team Size ({members.length} / {TEAM_RULES.minConfirmedMembers}&ndash;
                {TEAM_RULES.maxConfirmedMembers})
              </span>
              <span className={`status-badge ${memberCountValid ? 'badge-registered' : 'badge-draft'}`}>
                {memberCountValid ? 'Ready' : 'Need 4–6'}
              </span>
            </div>
            <div className="readiness-row">
              <span>Challenge Selected</span>
              <span className={`status-badge ${selectedProblem ? 'badge-registered' : 'badge-draft'}`}>
                {selectedProblem ? `#${String(selectedProblem.id).padStart(2, '0')}` : 'Pending'}
              </span>
            </div>
            <div className="readiness-row">
              <span>Registration Window</span>
              <span className={`status-badge ${regStatus.open ? 'badge-registered' : 'badge-rejected'}`}>
                {regStatus.open ? 'Open' : 'Closed'}
              </span>
            </div>
          </div>

          <div style={{ marginTop: '1.1rem' }}>
            {!isDraft ? (
              <Link to="/registration-success" className="cta-yellow btn-full" style={{ textAlign: 'center' }}>
                View Confirmation Pass
              </Link>
            ) : canProceedRegister ? (
              <Link to="/register" className="cta-yellow btn-full" style={{ textAlign: 'center' }}>
                Review &amp; Finalize Registration &rarr;
              </Link>
            ) : (
              <div className="alert-banner alert-info" style={{ marginBottom: 0 }}>
                {!regStatus.open
                  ? regStatus.reason
                  : !isLeader
                  ? 'Only the Team Leader can finalize registration.'
                  : !memberCountValid
                  ? `Confirm at least ${TEAM_RULES.minConfirmedMembers} members to unlock final registration.`
                  : 'Select a problem statement to unlock final registration.'}
              </div>
            )}
          </div>
        </section>

        {/* D. Compact Invitations Tracker */}
        <section className="portal-card dash-col-6">
          <div className="portal-card-head">
            <h2>Invitations ({teamInvitations.length})</h2>
            {isLeader && isDraft && (
              <button type="button" className="btn-soft" onClick={() => setInviteModalOpen(true)}>
                + New Invite
              </button>
            )}
          </div>

          {teamInvitations.length === 0 ? (
            <div className="empty-sky-state">
              <strong>No invitations sent yet</strong>
              <span>Invite teammates by roll number to fill your 4&ndash;6 member crew.</span>
            </div>
          ) : (
            <div className="invite-list">
              {teamInvitations.map((inv) => (
                <div key={inv.id} className="invite-row">
                  <div className="member-info">
                    <strong>
                      {inv.invited_student_name ?? inv.invited_roll_number} ({inv.invited_roll_number})
                    </strong>
                    <span>
                      {inv.invited_department ?? 'MEPCO'} &bull;{' '}
                      {inv.invited_year ? `${inv.invited_year === 3 ? '3rd' : '2nd'} Year` : 'Student'}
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
                    {isLeader && isDraft && inv.status === 'pending' && (
                      <button
                        type="button"
                        className="btn-danger-soft notif-mini-btn"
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
          )}
        </section>

        {/* F. Crew Activity Feed */}
        <section className="portal-card dash-col-6">
          <div className="portal-card-head">
            <h2>Crew Activity</h2>
          </div>

          <div className="activity-feed">
            {activityFeed.map((ev) => (
              <div key={ev.id} className="activity-row">
                <span className="activity-icon" aria-hidden="true">
                  {ev.icon}
                </span>
                <div className="activity-body">
                  <strong>{ev.title}</strong>
                  <span>{ev.detail}</span>
                </div>
                <span className="activity-time">{formatRelativeTime(ev.timestamp)}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Post-Registration Change Requests */}
        {!isDraft && (
          <section className="portal-card dash-col-12">
            <div className="portal-card-head">
              <h2>Request Post-Registration Change</h2>
              <span className="status-badge badge-registered">Locked Registration</span>
            </div>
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
                    placeholder="e.g., Switch PS to #19"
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
                  rows={2}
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
          </section>
        )}
      </div>

      <InviteTeammateModal
        open={inviteModalOpen}
        teamId={team.id}
        teamName={team.team_name}
        confirmedCount={members.length}
        onInvited={refreshUserState}
        onClose={() => setInviteModalOpen(false)}
      />

      <ChallengePickerModal
        open={pickerOpen}
        problems={problems}
        selectedPsId={team.selected_ps_id}
        selectingPsId={selectingPsId}
        onSelectProblem={handleSelectPs}
        onInspectProblem={setInspectedProblem}
        onClose={() => setPickerOpen(false)}
      />

      <ChallengeDetailModal
        problem={inspectedProblem}
        onClose={() => setInspectedProblem(null)}
      />
    </PortalLayout>
  );
}
