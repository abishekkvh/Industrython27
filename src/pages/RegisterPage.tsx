import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { PortalLayout } from '../components/layout/PortalLayout';
import { TEAM_RULES } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { ALL_PROBLEMS } from '../data/problems';
import { formatISTDateTime, isRegistrationWindowOpen } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';
import { fetchProblemStatements, submitFinalRegistration } from '../services/api';
import type { ProblemStatement } from '../types/database';

const DECLARATION_TEXT =
  'We confirm that all team members are bonafide 2nd or 3rd year students of Mepco Schlenk Engineering College, each student belongs to only this team, and our submission will adhere to all MEPCO INDUSTRYTHON 2027 originality, safety, and AI disclosure guidelines.';

export function RegisterPage() {
  const { profile, eventSettings, team, members, teamInvitations, refreshUserState } = useAuth();
  const navigate = useNavigate();

  const [problems, setProblems] = useState<ProblemStatement[]>(ALL_PROBLEMS);
  const [cancelPendingInvites, setCancelPendingInvites] = useState(true);
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
          <h2>No Team Found</h2>
          <p className="field-hint" style={{ fontSize: '0.92rem', margin: '0.65rem 0 1.25rem' }}>
            Create or join a team before submitting final hackathon registration.
          </p>
          <Link to="/dashboard" className="btn-primary-blue">
            Go to Dashboard
          </Link>
        </div>
      </PortalLayout>
    );
  }

  if (team.status === 'registered') {
    return <Navigate to="/registration-success" replace />;
  }

  const isLeader = Boolean(profile && team.leader_id === profile.id);
  const regOpen = isRegistrationWindowOpen(eventSettings);
  const memberCountValid =
    members.length >= TEAM_RULES.minConfirmedMembers &&
    members.length <= TEAM_RULES.maxConfirmedMembers;
  const selectedProblem = team.selected_ps_id
    ? problems.find((p) => p.id === team.selected_ps_id) ?? null
    : null;
  const pendingInvites = teamInvitations.filter((inv) => inv.status === 'pending');

  const canSubmit = isLeader && regOpen && memberCountValid && Boolean(selectedProblem) && declarationAccepted;

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!canSubmit) {
      setErrorMsg('Please satisfy all registration checklist items and accept the declaration.');
      return;
    }

    setSubmitting(true);
    try {
      await submitFinalRegistration(team.id, DECLARATION_TEXT, cancelPendingInvites);
      await refreshUserState();
      navigate('/registration-success', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalLayout>
      <section className="portal-hero-banner">
        <div>
          <span className="status-badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
            {team.team_code} &bull; Final Review
          </span>
          <h1>Final Registration Submission</h1>
          <p>Review your confirmed roster and selected problem statement before locking registration.</p>
        </div>
        <div>
          <span className={`status-badge ${regOpen ? 'badge-registered' : 'badge-rejected'}`}>
            {regOpen ? 'Window Open' : 'Window Closed'}
          </span>
        </div>
      </section>

      {errorMsg && (
        <div className="alert-banner alert-error" role="alert">
          {errorMsg}
        </div>
      )}

      {!regOpen && (
        <div className="alert-banner alert-warning" role="status">
          Registration is currently closed by the organizing committee.
          {eventSettings?.registration_opens_at
            ? ` Opens: ${formatISTDateTime(eventSettings.registration_opens_at)} IST.`
            : ''}
        </div>
      )}

      {!isLeader && (
        <div className="alert-banner alert-info" role="status">
          Only the Team Leader can submit final registration. You can review your team details below.
        </div>
      )}

      <div className="dash-grid">
        <div className="portal-card dash-col-6">
          <div className="portal-card-head">
            <h2>Registration Readiness Checklist</h2>
          </div>

          <div className="member-list">
            <div className="member-row">
              <div className="member-info">
                <strong>Team Leader Authority</strong>
                <span>Only the Team Leader can finalize registration.</span>
              </div>
              <span className={`status-badge ${isLeader ? 'badge-registered' : 'badge-rejected'}`}>
                {isLeader ? 'Ready' : 'Leader Only'}
              </span>
            </div>

            <div className="member-row">
              <div className="member-info">
                <strong>
                  Team Size ({members.length} / {TEAM_RULES.minConfirmedMembers}&ndash;
                  {TEAM_RULES.maxConfirmedMembers})
                </strong>
                <span>Must have 4 to 6 confirmed members.</span>
              </div>
              <span className={`status-badge ${memberCountValid ? 'badge-registered' : 'badge-rejected'}`}>
                {memberCountValid ? 'Valid' : 'Incomplete'}
              </span>
            </div>

            <div className="member-row">
              <div className="member-info">
                <strong>Problem Statement</strong>
                <span>
                  {selectedProblem
                    ? `#${String(selectedProblem.id).padStart(2, '0')} — ${selectedProblem.title}`
                    : 'No problem statement selected'}
                </span>
              </div>
              <span className={`status-badge ${selectedProblem ? 'badge-registered' : 'badge-rejected'}`}>
                {selectedProblem ? 'Selected' : 'Missing'}
              </span>
            </div>

            <div className="member-row">
              <div className="member-info">
                <strong>Registration Window</strong>
                <span>Must be open in Asia/Kolkata (IST).</span>
              </div>
              <span className={`status-badge ${regOpen ? 'badge-registered' : 'badge-rejected'}`}>
                {regOpen ? 'Open' : 'Closed'}
              </span>
            </div>
          </div>
        </div>

        <div className="portal-card dash-col-6">
          <div className="portal-card-head">
            <h2>Confirmed Members ({members.length})</h2>
            <Link to="/team" className="btn-soft">
              Edit Team
            </Link>
          </div>

          <div className="member-list" style={{ marginBottom: '1rem' }}>
            {members.map((m) => (
              <div key={m.id} className="member-row">
                <div className="member-info">
                  <strong>
                    {m.full_name} ({m.roll_number})
                  </strong>
                  <span>
                    {m.department_code}-{m.section_code} &bull; {m.year_of_study} Year &bull;{' '}
                    {m.role.toUpperCase()}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmitRegistration} noValidate>
            {pendingInvites.length > 0 && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.6rem',
                  fontSize: '0.86rem',
                  marginBottom: '0.9rem',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={cancelPendingInvites}
                  onChange={(e) => setCancelPendingInvites(e.target.checked)}
                  style={{ marginTop: 3 }}
                />
                <span>
                  Automatically cancel {pendingInvites.length} pending outgoing invitation(s) upon
                  submission.
                </span>
              </label>
            )}

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.6rem',
                fontSize: '0.86rem',
                marginBottom: '1.1rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={declarationAccepted}
                onChange={(e) => setDeclarationAccepted(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>{DECLARATION_TEXT}</span>
            </label>

            <button
              type="submit"
              className="btn-primary-blue btn-full"
              disabled={!canSubmit || submitting}
            >
              {submitting ? 'Locking Registration...' : 'Lock & Submit Final Registration'}
            </button>
          </form>
        </div>
      </div>
    </PortalLayout>
  );
}
