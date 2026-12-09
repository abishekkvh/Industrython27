import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage, isRegistrationWindowOpen } from '../../lib/format';
import { teamNameSchema } from '../../lib/validation';
import { createTeam, respondTeamInvitation } from '../../services/api';

export function NoTeamWorkspace() {
  const { incomingInvitations, eventSettings, refreshUserState } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const window = isRegistrationWindowOpen(eventSettings);
  const run = async (operation: () => Promise<unknown>) => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(null);
    try { await operation(); await refreshUserState(); }
    catch (err) { setError(getErrorMessage(err, 'Unable to update your team.')); }
    finally { inFlight.current = false; setBusy(false); }
  };
  return <section className="portal-card"><span className="status-badge badge-draft">No team yet</span>
    <h1 style={{ fontFamily: 'var(--font-sans)', fontWeight: 800, letterSpacing: '-0.025em' }}>Assemble your flight crew</h1>
    <p className="field-hint">Create a team or accept an invitation. You can complete every registration step here.</p>
    {!window.open && <p className="alert-banner alert-info">{window.reason}</p>}
    {error && <p className="alert-banner alert-error" role="alert">{error}</p>}
    <form className="workspace-create" onSubmit={e => { e.preventDefault(); void run(() => { const parsed = teamNameSchema.parse({ team_name: name }); return createTeam(parsed.team_name); }); }}>
      <label className="field-label">Team name<input className="field-input" value={name} maxLength={50} disabled={busy || !window.open} onChange={e => setName(e.target.value)} required /></label>
      <button className="cta-yellow" disabled={busy || !window.open}>{busy ? 'Working…' : 'Create team'}</button>
    </form>
    <h2>Incoming invitations</h2>
    {incomingInvitations.length === 0 ? <p className="field-hint">No pending invitations. Ask a team leader to invite you using your roll number.</p> : <div className="invite-list">{incomingInvitations.map(i => <div className="invite-row" key={i.id}>
      <div className="member-info"><strong>{i.team_name} · {i.team_code}</strong><span>Invited by {i.leader_name ?? 'Team leader'}</span></div>
      <div className="row-actions"><button className="cta-yellow" disabled={busy || !window.open} onClick={() => void run(() => respondTeamInvitation(i.id, true))}>Accept</button><button className="btn-soft" disabled={busy} onClick={() => void run(() => respondTeamInvitation(i.id, false))}>Decline</button></div>
    </div>)}</div>}
  </section>;
}
