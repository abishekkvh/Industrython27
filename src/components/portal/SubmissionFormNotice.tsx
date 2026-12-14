import { buildSubmissionGFormUrl } from '../../lib/submissionForm';
import type { ProblemStatement, StudentProfile, Team, TeamMemberView } from '../../types/database';

interface SubmissionFormNoticeProps {
  team: Team | null;
  members: TeamMemberView[];
  profile: StudentProfile | null;
  problem: ProblemStatement | null;
  compact?: boolean;
}

export function SubmissionFormNotice({
  team,
  members,
  profile,
  problem,
  compact = false,
}: SubmissionFormNoticeProps) {
  const leaderMember =
    members.find((m) => m.student_id === team?.leader_id) ??
    members.find((m) => m.role === 'leader') ??
    null;

  const isRegistered = team?.status === 'registered';
  const isLeader = Boolean(team && profile && team.leader_id === profile.id);

  if (isRegistered && isLeader && team) {
    const leaderInfo = leaderMember ?? profile;
    const formUrl = buildSubmissionGFormUrl(team, problem, leaderInfo);

    return (
      <div
        className={`alert-banner alert-info gform-notice-box${compact ? ' is-compact' : ''}`}
      >
        <p className="gform-notice-copy">
          <strong>Document Submission (Team Leader Only):</strong> PPT and PDF files are not
          collected on this portal — upload them through your pre-filled G-Form. Your Team Code,
          Team Name, Problem Statement, and Leader details are auto-filled; please do not edit them.
        </p>
        <div className="gform-notice-actions">
          <a
            href={formUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary-blue"
          >
            Open Pre-filled G-Form &rarr;
          </a>
        </div>
      </div>
    );
  }

  if (isRegistered) {
    return (
      <p className={`alert-banner alert-info${compact ? ' gform-notice-compact' : ''}`}>
        <strong>Submission Note:</strong> PPT and PDF files are not collected on this portal —
        these documents will be collected separately through a G-Form. Only your Team Leader (
        {leaderMember?.full_name ?? 'Team Leader'}) has access to the pre-filled G-Form link.
      </p>
    );
  }

  return (
    <p className={`alert-banner alert-info${compact ? ' gform-notice-compact' : ''}`}>
      <strong>Note:</strong> PPT and PDF files are not collected on this portal — these documents
      will be collected separately through a G-Form. The pre-filled G-Form link will unlock for
      your Team Leader once final registration is confirmed.
    </p>
  );
}
