import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { MissionJourney } from '../components/portal/MissionJourney';
import { fromISTDateTimeLocal, toISTDateTimeLocal } from '../lib/format';
import type { StudentProfile, Team, TeamMemberView } from '../types/database';

const mockProfile: StudentProfile = {
  id: 'u1',
  email: '24bcs161@mepcoeng.ac.in',
  full_name: 'Abishek V H',
  roll_number: '24BCS161',
  department_code: 'CSE',
  section_code: 'C',
  year_of_study: 3,
  roster_verified: false,
  is_suspended: false,
  avatar_url: null,
  created_at: '',
  updated_at: '',
};

const mockTeam: Team = {
  id: 't1',
  team_code: 'IND27-0003',
  team_name: 'Quantum Builders',
  leader_id: 'u1',
  selected_ps_id: 8,
  status: 'draft',
  declaration_accepted_at: null,
  registered_at: null,
  created_at: '',
  updated_at: '',
};

function makeMember(i: number): TeamMemberView {
  return {
    id: `m${i}`,
    team_id: 't1',
    student_id: `u${i}`,
    role: i === 1 ? 'leader' : 'member',
    joined_at: '',
    full_name: `Student ${i}`,
    roll_number: `24BCS10${i}`,
    email: `24bcs10${i}@mepcoeng.ac.in`,
    department_code: 'CSE',
    section_code: 'C',
    year_of_study: 3,
  };
}

describe('Mission Journey & Admin IST Helpers', () => {
  it('tracks 4-stage registration progress from confirmed member count and selected PS', () => {
    render(
      <MemoryRouter>
        <MissionJourney
          profile={mockProfile}
          team={mockTeam}
          members={[makeMember(1), makeMember(2), makeMember(3), makeMember(4)]}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('24BCS161 profile complete')).toBeInTheDocument();
    expect(screen.getByText('4 / 6 confirmed')).toBeInTheDocument();
    expect(screen.getByText('#08 locked in')).toBeInTheDocument();
    expect(screen.getByText('Review & lock entry')).toBeInTheDocument();
  });

  it('converts ISO timestamps cleanly to and from Asia/Kolkata datetime-local format', () => {
    const iso = '2027-02-01T03:30:00.000Z'; // 09:00 IST
    const local = toISTDateTimeLocal(iso);
    expect(local).toBe('2027-02-01T09:00');
    expect(fromISTDateTimeLocal(local)).toBe('2027-02-01T03:30:00.000Z');
    expect(fromISTDateTimeLocal('')).toBeNull();
  });
});
