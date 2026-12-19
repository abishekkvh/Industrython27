import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { CompleteProfilePage } from '../pages/CompleteProfilePage';
import { DEFAULT_DEPARTMENTS, DEFAULT_SECTIONS } from '../config/constants';
import { profileSchema, rollNumberSchema, teamNameSchema } from '../lib/validation';

const mock = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn(), departments: vi.fn(), sections: vi.fn() }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({
  user: { email: 'student@mepcoeng.ac.in', user_metadata: { full_name: 'Synthetic Student' } },
  profile: null, refreshUserState: mock.refresh,
}) }));
vi.mock('../components/layout/PortalLayout', () => ({ PortalLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock('../lib/supabase', () => ({ isSupabaseConfigured: false }));
vi.mock('../services/api', () => ({ completeStudentProfile: mock.save, fetchDepartments: mock.departments, fetchSections: mock.sections }));

beforeEach(() => {
  vi.clearAllMocks();
  mock.save.mockResolvedValue(undefined);
  mock.refresh.mockResolvedValue(undefined);
  mock.departments.mockResolvedValue(DEFAULT_DEPARTMENTS);
  mock.sections.mockResolvedValue(DEFAULT_SECTIONS);
});
function form() {
  render(<MemoryRouter initialEntries={['/complete-profile']}><Routes>
    <Route path="/complete-profile" element={<CompleteProfilePage />} />
    <Route path="/dashboard" element={<p>Workspace loaded</p>} />
  </Routes></MemoryRouter>);
}
function fill(roll = ' 25 cs001 ') {
  fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: "  Synthetic O'Brien  " } });
  fireEvent.change(screen.getByLabelText(/Roll Number/), { target: { value: roll } });
  fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'CSE' } });
  fireEvent.change(screen.getByLabelText('Section'), { target: { value: 'A' } });
}
describe('patched Zod and React Hook Form onboarding integration', () => {
  it('submits normalized schema output and completes onboarding', async () => {
    form(); fill(); fireEvent.click(screen.getByRole('button', { name: 'Continue to Workspace' }));
    expect(await screen.findByText('Workspace loaded')).toBeInTheDocument();
    expect(mock.save).toHaveBeenCalledExactlyOnceWith({ full_name: "Synthetic O'Brien", roll_number: '25CS001', department_code: 'CSE', section_code: 'A', avatar_url: null });
    expect(mock.refresh).toHaveBeenCalledTimes(1);
  });
  it('maps Zod issues into field errors and does not call the API for ineligible rolls', async () => {
    form(); fill('23CS001'); fireEvent.click(screen.getByRole('button', { name: 'Continue to Workspace' }));
    expect(await screen.findByText('Roll number must start with 24 (3rd Year), 25 (2nd Year), or 26 (1st Year MCA) followed by alphanumeric characters.')).toBeInTheDocument();
    expect(mock.save).not.toHaveBeenCalled();
  });
  it('preserves backend ownership errors and allows a corrected retry', async () => {
    mock.save.mockRejectedValueOnce({ message: 'Roster roll number belongs to another account.' });
    form(); fill(); fireEvent.click(screen.getByRole('button', { name: 'Continue to Workspace' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Roster roll number belongs to another account.');
    expect(mock.refresh).not.toHaveBeenCalled();
    fill('24CS002'); fireEvent.click(screen.getByRole('button', { name: 'Continue to Workspace' }));
    await waitFor(() => expect(mock.refresh).toHaveBeenCalledTimes(1));
  });
  it('retains transformed values, issue paths and strict scalar boundaries', () => {
    expect(rollNumberSchema.parse(' 24 cs001 ')).toBe('24CS001');
    expect(teamNameSchema.parse({ team_name: '  Flight Crew  ' })).toEqual({ team_name: 'Flight Crew' });
    for (const roll of ['24', '24CS00000', '23CS001', [], {}, null]) expect(rollNumberSchema.safeParse(roll).success).toBe(false);
    expect(profileSchema.safeParse({ full_name: 'Student One', roll_number: '26CS001', department_code: 'CSE', section_code: 'A' }).success).toBe(false);
    expect(profileSchema.safeParse({ full_name: 'Student MCA', roll_number: '26MCA001', department_code: 'MCA', section_code: 'A' }).success).toBe(true);
    const result = profileSchema.safeParse({ full_name: 'A', roll_number: '23CS001', department_code: '', section_code: '' });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.map(issue => issue.path[0])).toEqual(expect.arrayContaining(['full_name', 'roll_number', 'department_code', 'section_code']));
  });
});
