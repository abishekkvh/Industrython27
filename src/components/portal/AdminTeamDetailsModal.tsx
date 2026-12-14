import { formatISTDateTime } from '../../lib/format';
import type { ProblemStatement, Team, TeamMemberView } from '../../types/database';
import { WorkspaceDialog } from './WorkspaceDialog';

interface AdminTeamDetailsModalProps {
  team: (Team & { member_count: number }) | null;
  members: TeamMemberView[];
  problem: ProblemStatement | null;
  busy: boolean;
  errorMsg: string | null;
  onToggleGFormStatus: (team: Team, nextSubmitted: boolean) => Promise<void>;
  onClose: () => void;
}

export function AdminTeamDetailsModal({
  team,
  members,
  problem,
  busy,
  errorMsg,
  onToggleGFormStatus,
  onClose,
}: AdminTeamDetailsModalProps) {
  if (!team) return null;

  const sortedMembers = [...members].sort((a, b) => {
    if (a.role === b.role) return a.roll_number.localeCompare(b.roll_number);
    return a.role === 'leader' ? -1 : 1;
  });
  const leader = sortedMembers.find((m) => m.role === 'leader') ?? null;
  const gformSubmitted = Boolean(team.gform_submitted);

  return (
    <WorkspaceDialog
      title={`${team.team_code} · ${team.team_name}`}
      busy={busy}
      onClose={onClose}
    >
      <div className="admin-team-meta-row">
        <span
          className={`status-badge ${
            team.status === 'registered'
              ? 'badge-registered'
              : team.status === 'cancelled'
              ? 'badge-rejected'
              : 'badge-draft'
          }`}
        >
          {team.status}
        </span>
        <span className="field-hint">
          {team.registered_at
            ? `Registered ${formatISTDateTime(team.registered_at)} IST`
            : `Created ${formatISTDateTime(team.created_at)} IST`}
        </span>
      </div>

      <div className="admin-team-detail-section">
        <div className="admin-team-section-head">
          <h3>Selected Problem Statement</h3>
        </div>
        {problem ? (
          <div className="admin-team-ps-box">
            <strong>
              #{String(problem.id).padStart(2, '0')} &middot; {problem.domain}
            </strong>
            <span>{problem.title}</span>
          </div>
        ) : (
          <p className="field-hint">No problem statement selected.</p>
        )}
      </div>

      <div className="admin-team-detail-section">
        <div className="admin-team-section-head">
          <h3>G-Form Document Submission</h3>
          <span className={`status-badge ${gformSubmitted ? 'badge-registered' : 'badge-pending'}`}>
            {gformSubmitted ? 'Submitted' : 'Not Submitted'}
          </span>
        </div>

        <div className="admin-team-gform-box">
          <div className="member-info">
            {gformSubmitted ? (
              <>
                <strong>Idea Doc &amp; PPT received via G-Form</strong>
                <span>
                  {team.gform_submitted_at
                    ? `Recorded ${formatISTDateTime(team.gform_submitted_at)} IST`
                    : 'Marked as submitted'}
                  {team.gform_submitted_by_email ? ` · ${team.gform_submitted_by_email}` : ''}
                </span>
              </>
            ) : (
              <>
                <strong>Awaiting G-Form submission</strong>
                <span>
                  {team.status === 'registered'
                    ? `Expected from Team Leader (${leader?.email ?? 'Leader'}).`
                    : 'Only registered teams submit documents via G-Form.'}
                </span>
              </>
            )}
          </div>
          {team.status === 'registered' && (
            <button
              type="button"
              className={gformSubmitted ? 'btn-soft' : 'btn-primary-blue'}
              disabled={busy}
              onClick={() => void onToggleGFormStatus(team, !gformSubmitted)}
            >
              {busy
                ? 'Saving…'
                : gformSubmitted
                ? 'Mark Not Submitted'
                : 'Mark Submitted'}
            </button>
          )}
        </div>
      </div>

      <div className="admin-team-detail-section">
        <div className="admin-team-section-head">
          <h3>Team Members ({sortedMembers.length})</h3>
        </div>
        {sortedMembers.length === 0 ? (
          <p className="field-hint">No active members in this team.</p>
        ) : (
          <div className="member-list">
            {sortedMembers.map((m) => (
              <div key={m.id} className="member-row">
                <div className="member-info">
                  <strong>
                    {m.full_name} ({m.roll_number})
                  </strong>
                  <span>
                    {m.department_code}-{m.section_code} &bull;{' '}
                    {m.year_of_study === 3 ? '3rd' : '2nd'} Year &bull; {m.email}
                  </span>
                </div>
                <span className={`status-badge ${m.role === 'leader' ? 'badge-draft' : 'badge-pending'}`}>
                  {m.role === 'leader' ? '★ Leader' : 'Member'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {errorMsg && (
        <p className="alert-banner alert-error" role="alert" style={{ marginTop: '0.75rem' }}>
          {errorMsg}
        </p>
      )}

      <div className="workspace-dialog-actions">
        <button type="button" className="btn-soft" disabled={busy} onClick={onClose}>
          Close
        </button>
      </div>
    </WorkspaceDialog>
  );
}
