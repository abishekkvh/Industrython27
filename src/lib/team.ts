import { isRegistrationWindowOpen } from './format';
import { deriveYearFromRoll, isAllowedMepcoEmail } from './validation';
import type { EventSettings, ProblemStatement, Team, TeamMemberView } from '../types/database';

export const REGISTRATION_DECLARATION = 'We confirm that all team members are bonafide 2nd or 3rd year (or 1st year MCA) students of Mepco Schlenk Engineering College, each student belongs to only this team, and our submission will adhere to all Mepco TechSprint originality, safety, and AI disclosure guidelines.';

export function registrationReadiness(team: Team, members: TeamMemberView[], problem: ProblemStatement | null,
  settings: EventSettings | null, userId?: string) {
  const window = isRegistrationWindowOpen(settings);
  return [
    { label: 'Registration window', ready: window.open, reason: window.reason },
    { label: 'Team leader', ready: team.leader_id === userId && members.filter(m => m.role === 'leader').length === 1 && members.some(m => m.student_id === team.leader_id && m.role === 'leader'), reason: 'Only the assigned team leader can finalize registration.' },
    { label: `${members.length} confirmed members`, ready: members.length >= 4 && members.length <= 6, reason: 'Confirm 4–6 members, including the leader.' },
    { label: 'Eligible student profiles', ready: members.length > 0 && members.every(m => Boolean(m.full_name && m.department_code && m.section_code) && m.is_suspended === false && isAllowedMepcoEmail(m.email) && deriveYearFromRoll(m.roll_number, m.department_code) === m.year_of_study), reason: 'Every member needs a complete, eligible, unsuspended college profile.' },
    { label: 'Active challenge selected', ready: Boolean(problem && problem.is_active !== false), reason: 'Select an active problem statement.' },
  ];
}
