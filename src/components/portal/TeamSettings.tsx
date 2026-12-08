import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage, isRegistrationWindowOpen } from '../../lib/format';
import { teamNameSchema } from '../../lib/validation';
import { disbandDraftTeam, leaveTeam, removeTeamMember, renameDraftTeam, transferLeadership } from '../../services/api';
import { WorkspaceDialog } from './WorkspaceDialog';

type Action = 'rename' | 'manage' | 'transfer' | 'leave' | 'delete';
export function TeamSettings() {
  const { team, profile, members, eventSettings, refreshUserState } = useAuth();
  const [menu, setMenu] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menu]);
  if (!team || team.status !== 'draft') return null;
  const leader = team.leader_id === profile?.id;
  const editable = isRegistrationWindowOpen(eventSettings).open;
  const others = members.filter(m => m.student_id !== team.leader_id);
  const candidates = action === 'transfer' ? others.filter(m => !m.is_suspended) : others;
  const selected = candidates.find(m => m.student_id === target);
  const open = (next: Action) => { setMenu(false); setAction(next); setName(team.team_name); setTarget(''); setConfirmed(false); setError(null); };
  const run = async () => {
    if (inFlight.current || !editable) return;
    inFlight.current = true; setBusy(true); setError(null);
    try {
      if (action === 'rename') {
        const parsed = teamNameSchema.parse({ team_name: name });
        await renameDraftTeam(team.id, parsed.team_name);
      } else if (action === 'delete' && confirmed) await disbandDraftTeam(team.id);
      else if (action === 'leave' && confirmed) await leaveTeam(team.id);
      else if (action === 'transfer' && selected && confirmed) await transferLeadership(team.id, selected.student_id);
      else if (action === 'manage' && selected && confirmed) await removeTeamMember(team.id, selected.student_id);
      else throw new Error('Select a member and confirm the action.');
      setAction(null);
      await refreshUserState();
    } catch (err) { setError(getErrorMessage(err, 'Unable to update team.')); }
    finally { inFlight.current = false; setBusy(false); }
  };
  const titles: Record<Action, string> = { rename: 'Rename team', manage: 'Manage members', transfer: 'Transfer leadership', leave: 'Leave team', delete: 'Delete draft team' };
  return <div className="team-settings" ref={menuRef} onKeyDown={e => {
    if (e.key === 'Escape') { setMenu(false); menuRef.current?.querySelector<HTMLButtonElement>('.settings-trigger')?.focus(); }
    if (menu && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault(); const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : (index + (e.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    }
  }}>
    <button type="button" className="btn-soft settings-trigger" aria-label="Team settings" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>•••</button>
    {menu && <div className="settings-menu" role="menu" aria-label="Team settings">
      {!editable && <p className="field-hint">Registration window closed</p>}
      {leader ? (['rename', 'manage', 'transfer', 'delete'] as Action[]).map(a => <button key={a} role="menuitem" disabled={!editable || ((a === 'manage' || a === 'transfer') && others.length === 0)} onClick={() => open(a)}>{titles[a]}</button>)
        : <button role="menuitem" disabled={!editable} onClick={() => open('leave')}>Leave team</button>}
    </div>}
    {action && <WorkspaceDialog title={titles[action]} busy={busy} onClose={() => setAction(null)}>
      <form onSubmit={e => { e.preventDefault(); void run(); }}>
        {action === 'rename' && <label className="field-label">Team name<input className="field-input" value={name} maxLength={50} disabled={busy} onChange={e => setName(e.target.value)} required /></label>}
        {(action === 'manage' || action === 'transfer') && <label className="field-label">{action === 'transfer' ? 'Proposed new leader' : 'Member to remove'}
          <select className="field-select" value={target} disabled={busy} onChange={e => { setTarget(e.target.value); setConfirmed(false); }} required>
            <option value="">Select a confirmed member</option>{candidates.map(m => <option key={m.student_id} value={m.student_id}>{m.full_name} ({m.roll_number})</option>)}
          </select></label>}
        {action === 'delete' && <p className="alert-banner alert-error">This will disband {team.team_name}, release all {members.length} members and cancel outstanding invitations. Everyone can create or join another team. Team and audit history will be preserved.</p>}
        {action === 'leave' && <p>You will leave {team.team_name} and can create or join another team. A new invitation is required to return.</p>}
        {action === 'transfer' && <p>{selected ? `${selected.full_name} (${selected.roll_number})` : 'Your selected member'} will become the only team leader. You will become a regular member and may then leave.</p>}
        {action === 'manage' && <p>{selected?.full_name ?? 'The selected member'} will be removed. They may be invited again later.</p>}
        {action !== 'rename' && <label className="workspace-check"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />I confirm this {action === 'delete' ? 'deletion' : 'change'}.</label>}
        {!editable && <p role="alert">Registration window is closed.</p>}
        {error && <p role="alert" className="alert-banner alert-error">{error}</p>}
        <div className="workspace-dialog-actions"><button type="button" className="btn-soft" disabled={busy} onClick={() => setAction(null)}>Cancel</button>
          <button className={action === 'delete' || action === 'manage' || action === 'leave' ? 'btn-danger-soft' : 'cta-yellow'} disabled={busy || !editable || (action !== 'rename' && !confirmed) || ((action === 'manage' || action === 'transfer') && !selected)}>{busy ? 'Saving…' : titles[action]}</button></div>
      </form>
    </WorkspaceDialog>}
  </div>;
}
