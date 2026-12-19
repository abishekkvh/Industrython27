import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { profile, team, settings, member } from './fixtures';
import { ALL_PROBLEMS } from '../data/problems';
import { registrationReadiness } from '../lib/team';
import { FinalRegistration } from '../components/portal/FinalRegistration';
import { TeamSettings } from '../components/portal/TeamSettings';
import { ChangeRequestForm } from '../components/portal/ChangeRequestForm';
import { NoTeamWorkspace } from '../components/portal/NoTeamWorkspace';
import { TeamPage } from '../pages/TeamPage';
const mock = vi.hoisted(() => ({ auth: {} as Record<string, unknown>, finalize: vi.fn(), refresh: vi.fn(), disband: vi.fn(), transfer: vi.fn(), submitChange: vi.fn(), createTeam: vi.fn() }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => mock.auth }));
vi.mock('../lib/supabase', () => ({ isSupabaseConfigured: false }));
vi.mock('../services/api', () => ({ submitFinalRegistration: mock.finalize, disbandDraftTeam: mock.disband, transferLeadership: mock.transfer, submitChangeRequest: mock.submitChange, createTeam: mock.createTeam, respondTeamInvitation: vi.fn(), renameDraftTeam: vi.fn(), leaveTeam: vi.fn(), removeTeamMember: vi.fn(), fetchProblemStatements: vi.fn(), cancelTeamInvitation: vi.fn() }));
beforeEach(() => {
  vi.clearAllMocks(); mock.refresh.mockResolvedValue(undefined);
  mock.auth = { team: { ...team }, profile, user: { id: 'u1' }, members: [1,2,3,4].map(member), eventSettings: settings, teamInvitations: [], changeRequests: [], incomingInvitations: [], notifications: [], unreadCount: 0, refreshUserState: mock.refresh };
});
describe('unified team workspace', () => {
  it.each([4,5,6])('allows %s eligible members', n => { expect(registrationReadiness(team, Array.from({length:n}, (_,i) => member(i+1)), ALL_PROBLEMS[0], settings, 'u1').every(c=>c.ready)).toBe(true); });
  it.each([1,3,7])('blocks %s members', n => { expect(registrationReadiness(team, Array.from({length:n}, (_,i) => member(i+1)), ALL_PROBLEMS[0], settings, 'u1').every(c=>c.ready)).toBe(false); });
  it('blocks closed windows, members, inactive challenges and suspended/incomplete profiles', () => {
    const roster = [1,2,3,4].map(member);
    for (const checks of [registrationReadiness(team, roster, ALL_PROBLEMS[0], {...settings, registration_enabled:false},'u1'), registrationReadiness(team,roster,ALL_PROBLEMS[0],settings,'u2'), registrationReadiness(team,roster,{...ALL_PROBLEMS[0],is_active:false},settings,'u1'), registrationReadiness(team,[{...roster[0],is_suspended:true},...roster.slice(1)],ALL_PROBLEMS[0],settings,'u1'), registrationReadiness(team,[{...roster[0],roll_number:''},...roster.slice(1)],ALL_PROBLEMS[0],settings,'u1')]) expect(checks.every(c=>c.ready)).toBe(false);
  });
  it('requires explicit declarations and prevents duplicate final submission', async () => {
    let done!: () => void; mock.finalize.mockReturnValue(new Promise<void>(resolve => { done = resolve; }));
    render(<FinalRegistration problem={ALL_PROBLEMS[0]} />);
    fireEvent.click(screen.getByRole('button',{name:'Finalize Registration'}));
    const submit = screen.getByRole('button',{name:'Confirm & lock registration'});
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(submit); fireEvent.click(submit);
    expect(mock.finalize).toHaveBeenCalledTimes(1);
    done(); await waitFor(()=>expect(mock.refresh).toHaveBeenCalled());
  });
  it('requires pending invitation cancellation consent', () => {
    mock.auth.teamInvitations = [{id:'i1',status:'pending'}];
    render(<FinalRegistration problem={ALL_PROBLEMS[0]} />); fireEvent.click(screen.getByRole('button',{name:'Finalize Registration'}));
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    expect(screen.getByRole('button',{name:'Confirm & lock registration'})).toBeDisabled();
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    expect(screen.getByRole('button',{name:'Confirm & lock registration'})).toBeEnabled();
  });
  it('shows backend errors inside the review', async () => {
    mock.finalize.mockRejectedValue(new Error('Registration window is closed.'));
    render(<FinalRegistration problem={ALL_PROBLEMS[0]} />); fireEvent.click(screen.getByRole('button',{name:'Finalize Registration'})); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button',{name:'Confirm & lock registration'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('Registration window is closed.');
  });
  it('requires explicit confirmation before deleting a single-member team', async () => {
    mock.auth.members=[member(1)]; mock.disband.mockResolvedValue(undefined);
    render(<TeamSettings />); fireEvent.click(screen.getByRole('button',{name:'Team settings'})); fireEvent.click(screen.getByRole('menuitem',{name:'Delete draft team'}));
    expect(screen.getByRole('button',{name:'Delete draft team'})).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button',{name:'Delete draft team'}));
    await waitFor(()=>expect(mock.disband).toHaveBeenCalledWith('t1'));
  });
  it('shows members only leave action and hides settings after registration', () => {
    mock.auth.profile={...profile,id:'u2'};
    const {unmount}=render(<TeamSettings />); fireEvent.click(screen.getByRole('button',{name:'Team settings'}));
    expect(screen.getAllByRole('menuitem')).toHaveLength(1); expect(screen.getByRole('menuitem')).toHaveTextContent('Leave team'); unmount();
    mock.auth.team={...team,status:'registered'}; render(<TeamSettings />); expect(screen.queryByRole('button',{name:'Team settings'})).not.toBeInTheDocument();
  });
  it('transfers leadership to the explicitly selected member', async () => {
    mock.transfer.mockResolvedValue(undefined); render(<TeamSettings />); fireEvent.click(screen.getByRole('button',{name:'Team settings'})); fireEvent.click(screen.getByRole('menuitem',{name:'Transfer leadership'}));
    fireEvent.change(screen.getByRole('combobox'),{target:{value:'u2'}}); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button',{name:'Transfer leadership'}));
    await waitFor(()=>expect(mock.transfer).toHaveBeenCalledWith('t1','u2'));
  });
  it('sends structured post-registration payloads', async () => {
    mock.auth.team={...team,status:'registered'}; mock.submitChange.mockResolvedValue(undefined);
    render(<ChangeRequestForm problems={ALL_PROBLEMS} />);
    fireEvent.change(screen.getByLabelText('Request type'),{target:{value:'leadership_change'}});
    fireEvent.change(screen.getByLabelText('New leader'),{target:{value:'u2'}});
    fireEvent.change(screen.getByLabelText('Reason'),{target:{value:'Transfer requested'}}); fireEvent.click(screen.getByRole('button',{name:'Submit change request'}));
    await waitFor(()=>expect(mock.submitChange).toHaveBeenCalledWith('t1','leadership_change',{new_leader_id:'u2'},'Transfer requested'));
  });
  it('scrolls the registration shortcut once without jumping on same-team refreshes', () => {
    const scroll=vi.fn();const descriptor=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'scrollIntoView');
    Object.defineProperty(HTMLElement.prototype,'scrollIntoView',{configurable:true,value:scroll});
    vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{callback(0);return 1;});vi.stubGlobal('cancelAnimationFrame',vi.fn());
    try {
      const view=render(<MemoryRouter initialEntries={['/team#registration']}><TeamPage /></MemoryRouter>);
      expect(scroll).toHaveBeenCalledTimes(1);
      mock.auth={...mock.auth,team:{...team,team_name:'Refreshed team'}};
      view.rerender(<MemoryRouter initialEntries={['/team#registration']}><TeamPage /></MemoryRouter>);
      expect(scroll).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      if(descriptor) Object.defineProperty(HTMLElement.prototype,'scrollIntoView',descriptor);else Reflect.deleteProperty(HTMLElement.prototype,'scrollIntoView');
    }
  });
  it('renders final registration in My Team with no separate register link or removed history/change cards', () => {
    render(<MemoryRouter><TeamPage /></MemoryRouter>);
    expect(screen.getByRole('button',{name:'Finalize Registration'})).toBeEnabled();
    expect(document.querySelector('a[href="/register"]')).toBeNull();
    expect(screen.getByRole('button',{name:'Team settings'})).toBeInTheDocument();
    expect(screen.queryByRole('heading',{name:/Invitation history/i})).not.toBeInTheDocument();
    expect(screen.queryByRole('heading',{name:/Crew Activity/i})).not.toBeInTheDocument();
    expect(screen.queryByRole('heading',{name:/Request a registration change/i})).not.toBeInTheDocument();
  });
  it('omits download confirmation button for registered teams', () => {
    mock.auth.team = { ...team, status: 'registered' };
    render(<FinalRegistration problem={ALL_PROBLEMS[0]} />);
    expect(screen.getByRole('heading', { name: 'Registration Confirmed' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Download confirmation/i })).not.toBeInTheDocument();
  });
  it('treats 1st-year MCA (26... prefix) as eligible in registration readiness', () => {
    const roster = [1, 2, 3, 4].map(member);
    roster[3] = { ...roster[3], department_code: 'MCA', roll_number: '26MCA004', year_of_study: 1 };
    expect(registrationReadiness(team, roster, ALL_PROBLEMS[0], settings, 'u1').every((c) => c.ready)).toBe(true);
    roster[3] = { ...roster[3], department_code: 'MCA', roll_number: '25MCA004', year_of_study: 1 };
    expect(registrationReadiness(team, roster, ALL_PROBLEMS[0], settings, 'u1').every((c) => c.ready)).toBe(false);
    roster[3] = { ...roster[3], department_code: 'MCA', roll_number: '24MCA004', year_of_study: 3 };
    expect(registrationReadiness(team, roster, ALL_PROBLEMS[0], settings, 'u1').every((c) => c.ready)).toBe(false);
  });
  it('renders NoTeamWorkspace with clean Create Team form and creates a team', async () => {
    mock.createTeam.mockResolvedValue({ ...team });
    render(<NoTeamWorkspace />);
    expect(screen.getByRole('heading', { name: 'Assemble your flight crew' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Team Name'), { target: { value: '  Cloud Nine  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Team & Invite Members' }));
    await waitFor(() => expect(mock.createTeam).toHaveBeenCalledWith('Cloud Nine'));
  });
});
