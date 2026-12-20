import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PortalLayout } from '../components/layout/PortalLayout';
import { MissionJourney } from '../components/portal/MissionJourney';
import { SubmissionFormNotice } from '../components/portal/SubmissionFormNotice';
import { EVENT_INFO, TEAM_RULES } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ALL_PROBLEMS, DEFAULT_RESOURCES } from '../data/problems';
import { formatISTDateTime, formatStudyYear, getErrorMessage, isRegistrationWindowOpen } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  getCachedProblems,
  getCachedResources,
  loadProblems,
  loadResources,
} from '../lib/referenceCache';
import { teamNameSchema } from '../lib/validation';
import { createTeam, respondTeamInvitation } from '../services/api';
import type { OfficialResource, ProblemStatement } from '../types/database';

export function DashboardPage() {
  const {
    profile,
    eventSettings,
    team,
    members,
    incomingInvitations,
    changeRequests,
    refreshUserState,
  } = useAuth();
  const { showSuccess, showInfo, showError } = useToast();
  const navigate = useNavigate();

  const [teamName, setTeamName] = useState('');
  const [creating, setCreating] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [problems, setProblems] = useState<ProblemStatement[]>(() =>
    getCachedProblems(ALL_PROBLEMS)
  );
  const [resources, setResources] = useState<OfficialResource[]>(() =>
    getCachedResources(DEFAULT_RESOURCES)
  );

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    Promise.allSettled([loadProblems(), loadResources()]).then(([psRes, resRes]) => {
      if (!active) return;
      if (psRes.status === 'rejected' || resRes.status === 'rejected') {
        setErrorMsg('Unable to load current event data. Please reload to retry.');
      }
      if (psRes.status === 'fulfilled') setProblems(psRes.value);
      if (resRes.status === 'fulfilled') setResources(resRes.value);
    });
    return () => {
      active = false;
    };
  }, []);

  const regStatus = isRegistrationWindowOpen(eventSettings);
  const pendingInvites = incomingInvitations.filter((inv) => inv.status === 'pending');
  const selectedProblem = team?.selected_ps_id
    ? problems.find((p) => p.id === team.selected_ps_id) ?? null
    : null;
  const isLeader = Boolean(profile && team && team.leader_id === profile.id);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = teamNameSchema.safeParse({ team_name: teamName });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid team name (3–50 characters).');
      return;
    }

    setCreating(true);
    try {
      await createTeam(parsed.data.team_name);
      await refreshUserState();
      showSuccess('Team Created!', `"${parsed.data.team_name}" is ready — invite your crew next.`);
      navigate('/team');
    } catch (err) {
      const message = getErrorMessage(err, 'Unable to create team. Please try again.');
      setErrorMsg(message);
      showError('Could Not Create Team', message);
    } finally {
      setCreating(false);
    }
  };

  const handleRespondInvite = async (invitationId: string, accept: boolean) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setRespondingId(invitationId);
    try {
      await respondTeamInvitation(invitationId, accept);
      await refreshUserState();
      const text = accept ? 'Joined team successfully!' : 'Invitation declined.';
      setInfoMsg(text);
      if (accept) {
        showSuccess('Joined Team!', 'You are now a confirmed team member.');
      } else {
        showInfo('Invitation Declined', 'The invitation was declined.');
      }
    } catch (err) {
      const message = getErrorMessage(err, 'Unable to respond to invitation.');
      setErrorMsg(message);
      showError('Invitation Action Failed', message);
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <PortalLayout>
      {/* Compact Personalized Workspace Hero */}
      <section className="workspace-welcome">
        <div className="workspace-student-row">
          {profile?.avatar_url && (
            <img
              src={profile.avatar_url}
              alt=""
              className="workspace-avatar"
              referrerPolicy="no-referrer"
            />
          )}
          <div>
            <span className="workspace-meta-pill">
              {profile?.roll_number} &bull; {profile?.department_code} &bull;{' '}
              {formatStudyYear(profile?.year_of_study)}
              {profile?.section_code ? ` · Sec ${profile.section_code}` : ''}
            </span>
            <h1>Hey, {profile?.full_name}</h1>
          </div>
        </div>

        <div className="workspace-right-meta">
          <span className="event-date-chip">📅 {EVENT_INFO.eventDateShort}</span>
          <span className={`status-badge ${regStatus.open ? 'badge-registered' : 'badge-draft'}`}>
            {regStatus.open ? 'Registration Open' : 'Registration Closed'}
          </span>
          {eventSettings?.registration_closes_at && (
            <span className="event-date-chip">
              Closes {formatISTDateTime(eventSettings.registration_closes_at)} IST
            </span>
          )}
        </div>
      </section>

      {/* 4-Step Flight Journey */}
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

      <div className="dash-grid">
        {!team ? (
          <>
            <div className="portal-card dash-col-6">
              <div className="portal-card-head">
                <h2>Start a New Team</h2>
                <span className="status-badge badge-draft">
                  {TEAM_RULES.minConfirmedMembers}&ndash;{TEAM_RULES.maxConfirmedMembers} Members
                </span>
              </div>

              {!regStatus.open && (
                <div className="alert-banner alert-warning" role="status">
                  {regStatus.reason}
                </div>
              )}

              <form onSubmit={handleCreateTeam} noValidate>
                <div className="field-group">
                  <label htmlFor="create-team-name" className="field-label">
                    Team Name
                  </label>
                  <input
                    id="create-team-name"
                    type="text"
                    className="field-input"
                    placeholder="e.g., SkyBuilders"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    disabled={!regStatus.open || creating}
                    required
                  />
                  <span className="field-hint">
                    You start as Team Leader and can invite teammates next. Mixed-gender teams (boys &amp; girls together) are welcome; forming an interdisciplinary team is optional and subject to the selected problem statement.
                  </span>
                </div>

                <button
                  type="submit"
                  className="btn-primary-blue"
                  disabled={!regStatus.open || creating}
                >
                  {creating ? 'Creating Team...' : 'Create Team & Invite Members'}
                </button>
              </form>
            </div>

            <div className="portal-card dash-col-6">
              <div className="portal-card-head">
                <h2>Incoming Invitations</h2>
                <span className="status-badge badge-pending">{pendingInvites.length} Pending</span>
              </div>

              {pendingInvites.length === 0 ? (
                <div className="empty-sky-state">
                  <strong>No invitations waiting yet</strong>
                  <span>
                    Ask a team leader to invite your roll number (<strong>{profile?.roll_number}</strong>),
                    or start your own team on the left.
                  </span>
                </div>
              ) : (
                <div className="invite-list">
                  {pendingInvites.map((inv) => (
                    <div key={inv.id} className="invite-row">
                      <div className="member-info">
                        <strong>
                          {inv.team_name ?? 'Team'} ({inv.team_code ?? 'IND27'})
                        </strong>
                        <span>Invited by {inv.leader_name ?? 'Team Leader'}</span>
                      </div>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn-primary-blue"
                          disabled={respondingId === inv.id}
                          onClick={() => handleRespondInvite(inv.id, true)}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="btn-danger-soft"
                          disabled={respondingId === inv.id}
                          onClick={() => handleRespondInvite(inv.id, false)}
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="portal-card dash-col-8">
              <div className="portal-card-head">
                <div>
                  <span className="field-hint" style={{ display: 'block' }}>
                    Team ID: <strong>{team.team_code}</strong>
                  </span>
                  <h2>{team.team_name}</h2>
                </div>
                <span
                  className={`status-badge ${
                    team.status === 'registered' ? 'badge-registered' : 'badge-draft'
                  }`}
                >
                  {team.status === 'registered' ? 'Registered' : 'Draft Team'}
                </span>
              </div>

              <div className="member-list" style={{ marginBottom: '1rem' }}>
                <div className="member-row">
                  <div className="member-info">
                    <strong>
                      Roster: {members.length} of {TEAM_RULES.maxConfirmedMembers} Members
                    </strong>
                    <span>
                      {members.length < TEAM_RULES.minConfirmedMembers
                        ? `Invite ${TEAM_RULES.minConfirmedMembers - members.length} more teammate(s) to unlock final registration.`
                        : 'Minimum team size met — ready for final registration.'}
                    </span>
                  </div>
                  <Link to="/team" className="btn-soft">
                    Manage Roster &rarr;
                  </Link>
                </div>

                <div className="member-row">
                  <div className="member-info">
                    <strong>
                      Challenge:{' '}
                      {selectedProblem
                        ? `#${String(selectedProblem.id).padStart(2, '0')} — ${selectedProblem.title}`
                        : 'Not chosen yet'}
                    </strong>
                    <span>
                      {selectedProblem
                        ? `Domain: ${selectedProblem.domain}`
                        : isLeader
                        ? 'Pick any 1 of the 22 industry problem statements.'
                        : 'Your Team Leader will choose a challenge.'}
                    </span>
                  </div>
                  {team.status === 'draft' && isLeader && (
                    <Link to="/team#challenge" className="btn-soft">
                      {selectedProblem ? 'Change Challenge' : 'Browse 22 Challenges'}
                    </Link>
                  )}
                </div>
              </div>

              <div className="row-actions">
                <Link to="/team" className="btn-soft">
                  Team &amp; Invites
                </Link>
                {team.status === 'registered' ? (
                  <Link to="/team" className="btn-primary-blue">
                    View Confirmation Pass
                  </Link>
                ) : (
                  <Link to="/team#registration" className="btn-primary-blue">
                    Review &amp; Submit Registration
                  </Link>
                )}
              </div>
            </div>

            <div className="portal-card dash-col-4">
              <div className="portal-card-head">
                <h2>Starter Kit</h2>
              </div>
              <div className="invite-list">
                {resources.map((res) => (
                  <div key={res.id} className="invite-row">
                    <div className="member-info">
                      <strong>{res.title}</strong>
                      <span>{res.format_label}</span>
                    </div>
                    {res.public_url ? (
                      <a
                        href={res.public_url}
                        download={res.filename}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-soft"
                      >
                        Download
                      </a>
                    ) : (
                      <span className="status-badge badge-draft">Coming Soon</span>
                    )}
                  </div>
                ))}
              </div>
              <SubmissionFormNotice
                team={team}
                members={members}
                profile={profile}
                problem={selectedProblem}
                compact
              />
            </div>

            {changeRequests.length > 0 && (
              <div className="portal-card dash-col-12">
                <div className="portal-card-head">
                  <h2>Change Requests</h2>
                </div>
                <div className="invite-list">
                  {changeRequests.map((req) => (
                    <div key={req.id} className="invite-row">
                      <div className="member-info">
                        <strong>{req.request_type.replace(/_/g, ' ')}</strong>
                        <span>
                          {req.reason}
                          {req.admin_notes ? ` · Note: ${req.admin_notes}` : ''}
                        </span>
                      </div>
                      <span
                        className={`status-badge ${
                          req.status === 'approved'
                            ? 'badge-registered'
                            : req.status === 'rejected'
                            ? 'badge-rejected'
                            : 'badge-pending'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </PortalLayout>
  );
}
