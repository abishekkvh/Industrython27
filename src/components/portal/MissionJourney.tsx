import { Link } from 'react-router-dom';
import { TEAM_RULES } from '../../config/constants';
import type { StudentProfile, Team, TeamMemberView } from '../../types/database';

interface MissionJourneyProps {
  profile: StudentProfile | null;
  team: Team | null;
  members: TeamMemberView[];
}

export function MissionJourney({ profile, team, members }: MissionJourneyProps) {
  const profileDone = Boolean(profile?.roll_number);
  const teamDone = Boolean(team && members.length >= TEAM_RULES.minConfirmedMembers);
  const challengeDone = Boolean(team?.selected_ps_id);
  const registeredDone = team?.status === 'registered';

  const steps = [
    {
      num: '1',
      title: 'Complete Profile',
      subtitle: profile?.roll_number ? `${profile.roll_number} profile complete` : 'Academic details',
      done: profileDone,
      current: !profileDone,
      to: '/complete-profile',
    },
    {
      num: '2',
      title: 'Assemble Your Team',
      subtitle: team
        ? `${members.length} / ${TEAM_RULES.maxConfirmedMembers} confirmed`
        : `${TEAM_RULES.minConfirmedMembers}–${TEAM_RULES.maxConfirmedMembers} members`,
      done: teamDone,
      current: profileDone && !teamDone,
      to: team ? '/team' : '/dashboard',
    },
    {
      num: '3',
      title: 'Choose Your Challenge',
      subtitle: team?.selected_ps_id
        ? `#${String(team.selected_ps_id).padStart(2, '0')} locked in`
        : '22 problem statements',
      done: challengeDone,
      current: Boolean(team) && !challengeDone,
      to: team ? '/team' : '/#domains',
    },
    {
      num: '4',
      title: 'Final Registration',
      subtitle: registeredDone ? team?.team_code ?? 'Confirmed' : 'Review & lock entry',
      done: registeredDone,
      current: teamDone && challengeDone && !registeredDone,
      to: '/team#registration',
    },
  ];

  return (
    <nav className="journey-strip" aria-label="Registration journey">
      {steps.map((step) => (
        <Link
          key={step.num}
          to={step.to}
          className={`journey-step${step.done ? ' is-done' : step.current ? ' is-current' : ''}`}
        >
          <span className="journey-num" aria-hidden="true">
            {step.done ? '✓' : step.num}
          </span>
          <div>
            <strong>{step.title}</strong>
            <span>{step.subtitle}</span>
          </div>
        </Link>
      ))}
    </nav>
  );
}
