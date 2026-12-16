import { formatISTDateTime, formatStudyYear } from '../../lib/format';
import type { ProblemStatement, Team, TeamMemberView } from '../../types/database';
import { WorkspaceDialog } from './WorkspaceDialog';

interface AdminTeamDetailsModalProps {
  team: (Team & { member_count: number }) | null;
  members: TeamMemberView[];
  problem: ProblemStatement | null;
  onClose: () => void;
}

export function AdminTeamDetailsModal({
  team,
  members,
  problem,
  onClose,
}: AdminTeamDetailsModalProps) {
  if (!team) return null;

  const sortedMembers = [...members].sort((a, b) => {
    if (a.role === b.role) return a.roll_number.localeCompare(b.roll_number);
    return a.role === 'leader' ? -1 : 1;
  });

  return (
    <WorkspaceDialog
      title={`${team.team_code} · ${team.team_name}`}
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
                    {formatStudyYear(m.year_of_study)} &bull; {m.email}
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

      <div className="workspace-dialog-actions">
        <button type="button" className="btn-soft" onClick={onClose}>
          Close
        </button>
      </div>
    </WorkspaceDialog>
  );
}
