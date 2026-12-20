import { useRef, useState } from 'react';
import { TEAM_RULES } from '../../config/constants';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage, isRegistrationWindowOpen } from '../../lib/format';
import { teamNameSchema } from '../../lib/validation';
import { createTeam, respondTeamInvitation } from '../../services/api';

export function NoTeamWorkspace() {
  const { profile, incomingInvitations, eventSettings, refreshUserState } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const windowState = isRegistrationWindowOpen(eventSettings);
  const { showSuccess, showInfo, showError } = useToast();

  const run = async (
    operation: () => Promise<unknown>,
    successToast?: { variant?: 'success' | 'info'; title: string; description: string }
  ) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await operation();
      await refreshUserState();
      if (successToast) {
        if (successToast.variant === 'info') {
          showInfo(successToast.title, successToast.description);
        } else {
          showSuccess(successToast.title, successToast.description);
        }
      }
    } catch (err) {
      const message = getErrorMessage(err, 'Unable to update your team.');
      setError(message);
      showError('Action Failed', message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = teamNameSchema.safeParse({ team_name: name });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid team name (3–50 characters).');
      return;
    }
    void run(() => createTeam(parsed.data.team_name), {
      title: 'Team Created!',
      description: `"${parsed.data.team_name}" is ready — invite your crew next.`,
    });
  };

  return (
    <>
      <section className="portal-hero-banner">
        <div>
          <span className="status-badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
            No Team Yet
          </span>
          <h1 style={{ marginTop: '0.45rem' }}>Assemble your flight crew</h1>
          <p>
            Create a new team as Team Leader or accept an incoming invitation from a classmate.
          </p>
        </div>

        <div className="workspace-right-meta">
          <span className="event-date-chip">
            {TEAM_RULES.minConfirmedMembers}&ndash;{TEAM_RULES.maxConfirmedMembers} Members
          </span>
          <span className={`status-badge ${windowState.open ? 'badge-registered' : 'badge-draft'}`}>
            {windowState.open ? 'Registration Open' : 'Registration Closed'}
          </span>
        </div>
      </section>

      {error && (
        <p className="alert-banner alert-error" role="alert">
          {error}
        </p>
      )}

      <div className="dash-grid">
        <section className="portal-card dash-col-6">
          <div className="portal-card-head">
            <h2>Start a New Team</h2>
            <span className="status-badge badge-draft">
              {TEAM_RULES.minConfirmedMembers}&ndash;{TEAM_RULES.maxConfirmedMembers} Members
            </span>
          </div>

          {!windowState.open && (
            <p className="alert-banner alert-warning" role="status">
              {windowState.reason}
            </p>
          )}

          <form className="workspace-create-form" onSubmit={handleSubmit} noValidate>
            <div className="field-group">
              <label htmlFor="no-team-name" className="field-label">
                Team Name
              </label>
              <input
                id="no-team-name"
                type="text"
                className="field-input"
                placeholder="e.g., SkyBuilders"
                value={name}
                maxLength={TEAM_RULES.teamNameMaxLength}
                disabled={busy || !windowState.open}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <span className="field-hint">
                You start as Team Leader and can invite teammates next. Mixed-gender teams (boys &amp;
                girls together) are welcome; forming an interdisciplinary team is optional and
                subject to the selected problem statement.
              </span>
            </div>

            <button
              type="submit"
              className="btn-primary-blue"
              disabled={busy || !windowState.open}
            >
              {busy ? 'Creating Team…' : 'Create Team & Invite Members'}
            </button>
          </form>
        </section>

        <section className="portal-card dash-col-6">
          <div className="portal-card-head">
            <h2>Incoming Invitations</h2>
            <span className="status-badge badge-pending">{incomingInvitations.length} Pending</span>
          </div>

          {incomingInvitations.length === 0 ? (
            <div className="empty-sky-state">
              <strong>No pending invitations</strong>
              <span>
                Ask a team leader to invite your roll number
                {profile?.roll_number ? ` (${profile.roll_number})` : ''}, or start your own team on
                the left.
              </span>
            </div>
          ) : (
            <div className="invite-list">
              {incomingInvitations.map((i) => (
                <div className="invite-row" key={i.id}>
                  <div className="member-info">
                    <strong>
                      {i.team_name} &middot; {i.team_code}
                    </strong>
                    <span>Invited by {i.leader_name ?? 'Team leader'}</span>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn-primary-blue"
                      disabled={busy || !windowState.open}
                      onClick={() =>
                        void run(() => respondTeamInvitation(i.id, true), {
                          title: 'Joined Team!',
                          description: `You are now a confirmed member of ${i.team_name ?? 'the team'}.`,
                        })
                      }
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className="btn-soft"
                      disabled={busy}
                      onClick={() =>
                        void run(() => respondTeamInvitation(i.id, false), {
                          variant: 'info',
                          title: 'Invitation Declined',
                          description: `Declined invitation from ${i.team_name ?? 'the team'}.`,
                        })
                      }
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
