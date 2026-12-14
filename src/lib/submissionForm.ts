import type { ProblemStatement, StudentProfile, Team, TeamMemberView } from '../types/database';

export const SUBMISSION_GFORM_BASE_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfbpbFSwQlZCoh7_NLQSJv6X1O-zZO9EoFUWg0lr_ouYtvzgw/viewform';

export const SUBMISSION_GFORM_ENTRIES = {
  teamCode: 'entry.400670943',
  teamName: 'entry.930976659',
  problemStatement: 'entry.1822455092',
  leaderName: 'entry.1909931752',
  leaderRoll: 'entry.1897396966',
} as const;

export function formatProblemStatementForGForm(problem: ProblemStatement | null): string {
  if (!problem) return '';
  return `#${String(problem.id).padStart(2, '0')} - ${problem.title}`;
}

export function buildSubmissionGFormUrl(
  team: Pick<Team, 'team_code' | 'team_name'>,
  problem: ProblemStatement | null,
  leader: Pick<StudentProfile | TeamMemberView, 'full_name' | 'roll_number'> | null | undefined
): string {
  const url = new URL(SUBMISSION_GFORM_BASE_URL);
  url.searchParams.set('usp', 'pp_url');
  url.searchParams.set(SUBMISSION_GFORM_ENTRIES.teamCode, team.team_code);
  url.searchParams.set(SUBMISSION_GFORM_ENTRIES.teamName, team.team_name);
  url.searchParams.set(
    SUBMISSION_GFORM_ENTRIES.problemStatement,
    formatProblemStatementForGForm(problem)
  );
  url.searchParams.set(SUBMISSION_GFORM_ENTRIES.leaderName, leader?.full_name ?? '');
  url.searchParams.set(SUBMISSION_GFORM_ENTRIES.leaderRoll, leader?.roll_number ?? '');
  return url.toString();
}
