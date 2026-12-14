import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SubmissionFormNotice } from '../components/portal/SubmissionFormNotice';
import { ALL_PROBLEMS } from '../data/problems';
import {
  buildSubmissionGFormUrl,
  SUBMISSION_GFORM_BASE_URL,
  SUBMISSION_GFORM_ENTRIES,
} from '../lib/submissionForm';
import { member, profile, team } from './fixtures';

describe('submission G-Form link and TL gating', () => {
  it('builds a pre-filled Google Form URL with #PSID - Statement format', () => {
    const url = new URL(buildSubmissionGFormUrl(team, ALL_PROBLEMS[0], member(1)));

    expect(`${url.origin}${url.pathname}`).toBe(SUBMISSION_GFORM_BASE_URL);
    expect(url.searchParams.get('usp')).toBe('pp_url');
    expect(url.searchParams.get(SUBMISSION_GFORM_ENTRIES.teamCode)).toBe(team.team_code);
    expect(url.searchParams.get(SUBMISSION_GFORM_ENTRIES.teamName)).toBe(team.team_name);
    expect(url.searchParams.get(SUBMISSION_GFORM_ENTRIES.problemStatement)).toBe(
      `#01 - ${ALL_PROBLEMS[0].title}`
    );
    expect(url.searchParams.get(SUBMISSION_GFORM_ENTRIES.leaderName)).toBe('Student 1');
    expect(url.searchParams.get(SUBMISSION_GFORM_ENTRIES.leaderRoll)).toBe('25T001');
  });

  it('shows the pre-filled G-Form link only to the registered Team Leader', () => {
    const registeredTeam = { ...team, status: 'registered' as const };
    const roster = [1, 2, 3, 4].map(member);

    const { rerender } = render(
      <SubmissionFormNotice
        team={registeredTeam}
        members={roster}
        profile={profile}
        problem={ALL_PROBLEMS[0]}
      />
    );

    const link = screen.getByRole('link', { name: /Open Pre-filled G-Form/i });
    expect(link).toHaveAttribute(
      'href',
      buildSubmissionGFormUrl(registeredTeam, ALL_PROBLEMS[0], roster[0])
    );

    // Non-leader teammate should not see the link
    rerender(
      <SubmissionFormNotice
        team={registeredTeam}
        members={roster}
        profile={{ ...profile, id: 'u2', full_name: 'Student Two', roll_number: '25T002' }}
        problem={ALL_PROBLEMS[0]}
      />
    );
    expect(screen.queryByRole('link', { name: /Open Pre-filled G-Form/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Only your Team Leader \(Student 1\)/i)).toBeInTheDocument();

    // Draft team should not see the link even for the leader
    rerender(
      <SubmissionFormNotice
        team={team}
        members={roster}
        profile={profile}
        problem={ALL_PROBLEMS[0]}
      />
    );
    expect(screen.queryByRole('link', { name: /Open Pre-filled G-Form/i })).not.toBeInTheDocument();
    expect(screen.getByText(/will unlock for your Team Leader once final registration is confirmed/i)).toBeInTheDocument();
  });
});
