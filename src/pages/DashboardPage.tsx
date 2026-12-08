import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PortalLayout } from '../components/layout/PortalLayout';
import { TEAM_RULES } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { ALL_PROBLEMS, DEFAULT_RESOURCES } from '../data/problems';
import { formatISTDateTime, isRegistrationWindowOpen } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';
import { teamNameSchema } from '../lib/validation';
import {
  createTeam,
  fetchOfficialResources,
  fetchProblemStatements,
  respondTeamInvitation,
} from '../services/api';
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
  const navigate = useNavigate();

  const [teamName, setTeamName] = useState('');
  const [creating, setCreating] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [problems, setProblems] = useState<ProblemStatement[]>(ALL_PROBLEMS);
  const [resources, setResources] = useState<OfficialResource[]>(DEFAULT_RESOURCES);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    Promise.allSettled([fetchProblemStatements(), fetchOfficialResources()]).then(([psRes, resRes]) => {
      if (!active) return;
      if (psRes.status === 'fulfilled' && psRes.value.length > 0) setProblems(psRes.value);
      if (resRes.status === 'fulfilled' && resRes.value.length > 0) setResources(resRes.value);
    });
    return () => {
      active = false;
    };
  }, []);

  const regOpen = isRegistrationWindowOpen(eventSettings);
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
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid team name.');
      return;
    }

    setCreating(true);
    try {
      await createTeam(parsed.data.team_name);
      await refreshUserState();
      navigate('/team');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create team.');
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
      setInfoMsg(accept ? 'Joined team successfully!' : 'Invitation declined.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to respond to invitation.');
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <PortalLayout>
      <section className="portal-hero-banner">
        <div>
          <span className="status-badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
            {profile?.roll_number} &bull; {profile?.department_code} &bull; {profile?.year_of_study} Year
            {profile?.section_code ? ` · Sec ${profile.section_code}` : ''}
          </span>
          <h1>Welcome, {profile?.full_name}</h1>
          <p>
            Manage your MEPCO INDUSTRYTHON 2027 team, problem statement selection, and final registration.
          </p>
        </div>

        <div style={{ textAlign: 'right' }}>
          <span className={`status-badge ${regOpen ? 'badge-registered' : 'badge-draft'}`}>
            {regOpen ? 'Registration Open' : 'Registration Closed'}
          </span>
          <p style={{ marginTop: '0.45rem', fontSize: '0.82rem' }}>
            Deadline: {formatISTDateTime(eventSettings?.registration_closes_at)}
          </p>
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
        {!team ? (
          <>
            <div className="portal-card dash-col-6">
              <div className="portal-card-head">
                <h2>Create a New Team</h2>
                <span className="status-badge badge-draft">
                  {TEAM_RULES.minConfirmedMembers}&ndash;{TEAM_RULES.maxConfirmedMembers} Members
                </span>
              </div>
              <p className="field-hint" style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>
                Start a team as Team Leader and invite {TEAM_RULES.minConfirmedMembers - 1} to{' '}
                {TEAM_RULES.maxConfirmedMembers - 1} teammates using their verified roll numbers.
              </p>

              <form onSubmit={handleCreateTeam} noValidate>
                <div className="field-group">
                  <label htmlFor="create-team-name" className="field-label">
                    Team Name
                  </label>
                  <input
                    id="create-team-name"
                    type="text"
                    className="field-input"
                    placeholder="e.g., Quantum Builders"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    required
                  />
                  <span className="field-hint">3&ndash;60 characters. Must be unique across the event.</span>
                </div>

                <button type="submit" className="btn-primary-blue" disabled={creating}>
                  {creating ? 'Creating Team...' : 'Create Team & Invite Members'}
                </button>
              </form>
            </div>

            <div className="portal-card dash-col-6">
              <div className="portal-card-head">
                <h2>Incoming Team Invitations</h2>
                <span className="status-badge badge-pending">{pendingInvites.length} Pending</span>
              </div>

              {pendingInvites.length === 0 ? (
                <p className="field-hint" style={{ fontSize: '0.9rem' }}>
                  No pending team invitations right now. Ask a team leader to invite your roll number (
                  <strong>{profile?.roll_number}</strong>), or create your own team.
                </p>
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
                    Team Code: <strong>{team.team_code}</strong>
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
                      Confirmed Members: {members.length} / {TEAM_RULES.maxConfirmedMembers}
                    </strong>
                    <span>
                      Minimum {TEAM_RULES.minConfirmedMembers} confirmed members required for final registration.
                    </span>
                  </div>
                  <Link to="/team" className="btn-soft">
                    Manage Roster &rarr;
                  </Link>
                </div>

                <div className="member-row">
                  <div className="member-info">
                    <strong>
                      Problem Statement:{' '}
                      {selectedProblem
                        ? `#${String(selectedProblem.id).padStart(2, '0')} — ${selectedProblem.title}`
                        : 'Not selected yet'}
                    </strong>
                    <span>
                      {selectedProblem
                        ? `Domain: ${selectedProblem.domain}`
                        : isLeader
                        ? 'As Team Leader, select 1 of the 22 challenges before final registration.'
                        : 'Your Team Leader will select the Problem Statement.'}
                    </span>
                  </div>
                  {team.status === 'draft' && isLeader && (
                    <Link to="/#domains" className="btn-soft">
                      {selectedProblem ? 'Change PS' : 'Browse 22 PS'}
                    </Link>
                  )}
                </div>
              </div>

              <div className="row-actions">
                <Link to="/team" className="btn-soft">
                  Team &amp; Invites
                </Link>
                {team.status === 'registered' ? (
                  <Link to="/registration-success" className="btn-primary-blue">
                    View Registration Confirmation
                  </Link>
                ) : (
                  <Link to="/register" className="btn-primary-blue">
                    Review &amp; Submit Registration
                  </Link>
                )}
              </div>
            </div>

            <div className="portal-card dash-col-4">
              <div className="portal-card-head">
                <h2>Starter Kit &amp; Docs</h2>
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
            </div>

            {changeRequests.length > 0 && (
              <div className="portal-card dash-col-12">
                <div className="portal-card-head">
                  <h2>Post-Registration Change Requests</h2>
                </div>
                <div className="invite-list">
                  {changeRequests.map((req) => (
                    <div key={req.id} className="invite-row">
                      <div className="member-info">
                        <strong>{req.request_type.replace(/_/g, ' ')}</strong>
                        <span>
                          {req.reason}
                          {req.admin_notes ? ` · Admin note: ${req.admin_notes}` : ''}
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
