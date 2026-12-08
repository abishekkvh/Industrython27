import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../lib/format';
import { rollNumberSchema, teamNameSchema } from '../../lib/validation';
import { submitChangeRequest } from '../../services/api';
import type { ChangeRequestType, ProblemStatement } from '../../types/database';

export function ChangeRequestForm({ problems }: { problems: ProblemStatement[] }) {
  const { team, profile, members, refreshUserState } = useAuth();
  const [type, setType] = useState<ChangeRequestType>('problem_statement');
  const [value, setValue] = useState('');
  const [outgoing, setOutgoing] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  if (!team || team.status !== 'registered' || team.leader_id !== profile?.id) return null;
  const others = members.filter(m => m.student_id !== team.leader_id);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(null); setSuccess(false);
    try {
      let payload: Record<string, unknown> = {};
      if (type === 'team_name') payload = { new_team_name: teamNameSchema.parse({ team_name: value }).team_name };
      if (type === 'problem_statement') {
        if (!problems.some(p => p.id === Number(value) && p.is_active !== false && p.id !== team.selected_ps_id)) throw new Error('Select a different active challenge.');
        payload = { new_ps_id: Number(value) };
      }
      if (type === 'leadership_change') {
        if (!others.some(m => m.student_id === value)) throw new Error('Select a confirmed member.');
        payload = { new_leader_id: value };
      }
      if (type === 'member_replacement') {
        if (!others.some(m => m.student_id === outgoing)) throw new Error('Select an outgoing member.');
        payload = { old_student_id: outgoing, new_member_roll_number: rollNumberSchema.parse(value) };
      }
      if (reason.trim().length < 5) throw new Error('Explain the requested change in at least five characters.');
      await submitChangeRequest(team.id, type, payload, reason.trim());
      await refreshUserState(); setSuccess(true); setValue(''); setReason(''); setOutgoing('');
    } catch (err) { setError(getErrorMessage(err, 'Unable to submit change request.')); }
    finally { inFlight.current = false; setBusy(false); }
  };
  return <section className="portal-card dash-col-12"><div className="portal-card-head"><h2>Request a registration change</h2><span className="status-badge badge-registered">Admin approval required</span></div>
    <form onSubmit={e => void submit(e)}>
      <div className="change-request-grid">
        <label className="field-label">Request type<select className="field-select" disabled={busy} value={type} onChange={e => { setType(e.target.value as ChangeRequestType); setValue(''); setOutgoing(''); }}>
          <option value="problem_statement">Problem statement</option><option value="team_name">Team name</option><option value="member_replacement">Member replacement</option><option value="leadership_change">Leadership change</option><option value="cancellation">Team cancellation</option>
        </select></label>
        {type === 'problem_statement' && <label className="field-label">New challenge<select className="field-select" value={value} disabled={busy} required onChange={e => setValue(e.target.value)}><option value="">Select a different challenge</option>{problems.filter(p => p.is_active !== false && p.id !== team.selected_ps_id).map(p => <option key={p.id} value={p.id}>#{p.id} · {p.title}</option>)}</select></label>}
        {type === 'leadership_change' && <label className="field-label">New leader<select className="field-select" value={value} disabled={busy} required onChange={e => setValue(e.target.value)}><option value="">Select a member</option>{others.map(m => <option key={m.student_id} value={m.student_id}>{m.full_name} ({m.roll_number})</option>)}</select></label>}
        {type === 'member_replacement' && <label className="field-label">Outgoing member<select className="field-select" value={outgoing} disabled={busy} required onChange={e => setOutgoing(e.target.value)}><option value="">Select a member</option>{others.map(m => <option key={m.student_id} value={m.student_id}>{m.full_name} ({m.roll_number})</option>)}</select></label>}
        {(type === 'team_name' || type === 'member_replacement') && <label className="field-label">{type === 'team_name' ? 'New team name' : 'Replacement student roll number'}<input className="field-input" value={value} disabled={busy} required maxLength={type === 'team_name' ? 50 : 8} onChange={e => setValue(e.target.value)} /></label>}
      </div>
      {type === 'cancellation' && <p className="alert-banner alert-error">Approval will cancel registration and release all members.</p>}
      <label className="field-label">Reason<textarea className="field-input" value={reason} required minLength={5} disabled={busy} onChange={e => setReason(e.target.value)} /></label>
      {error && <p className="alert-banner alert-error" role="alert">{error}</p>}{success && <p role="status">Request submitted for admin review.</p>}
      <button className="btn-primary-blue" disabled={busy}>{busy ? 'Submitting…' : 'Submit change request'}</button>
    </form>
  </section>;
}
