import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { member, settings, team } from './fixtures';
import { ALL_PROBLEMS } from '../data/problems';
import { AdminPage } from '../pages/AdminPage';
const mock=vi.hoisted(()=>({snapshot:vi.fn(),listCoords:vi.fn(),grantCoord:vi.fn(),revokeCoord:vi.fn()}));
vi.mock('../services/api',()=>({fetchAdminSnapshot:mock.snapshot,adminListCoordinators:mock.listCoords,adminGrantCoordinator:mock.grantCoord,adminRevokeCoordinator:mock.revokeCoord}));
vi.mock('../context/AuthContext',()=>({useAuth:()=>({isAdmin:true,user:null,profile:null})}));
it('replaces false empty admin state with an error and retry',async()=>{
  mock.snapshot.mockRejectedValueOnce(new Error('Admin query failed')).mockResolvedValue({students:[],teams:[],memberships:[],changeRequests:[],auditLogs:[],settings,resources:[],problems:[]});
  render(<MemoryRouter><AdminPage /></MemoryRouter>);
  expect(await screen.findByRole('alert')).toHaveTextContent('Admin query failed');
  expect(screen.queryByText('Total Teams')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Retry loading'}));
  expect(await screen.findByText('Total Teams')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Export Teams Excel'})).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Export Students Excel'})).toBeInTheDocument();
});

it('opens team details popup with members and PS on clicking a team without G-Form status and excludes cancelled teams',async()=>{
  const registeredTeam={...team,status:'registered' as const,member_count:2};
  const cancelledTeam={...team,id:'team-cancelled',team_code:'IND27-0016',team_name:'Quantum Builders',status:'cancelled' as const,member_count:0};
  const roster=[member(1),member(2)];
  mock.snapshot.mockResolvedValue({
    students:[],
    teams:[registeredTeam,cancelledTeam],
    memberships:roster,
    changeRequests:[],
    auditLogs:[],
    settings:{...settings,site_views:42},
    resources:[],
    problems:[ALL_PROBLEMS[0]],
  });

  render(<MemoryRouter><AdminPage /></MemoryRouter>);
  const teamBtn=await screen.findByRole('button',{name:registeredTeam.team_code});
  expect(screen.queryByText('Quantum Builders')).not.toBeInTheDocument();
  expect(screen.queryByText('CANCELLED')).not.toBeInTheDocument();
  expect(screen.getByText('Total Teams').closest('.admin-stat-card')).toHaveTextContent('1');
  expect(screen.getByText('No. of Views')).toBeInTheDocument();
  expect(screen.getByText('42')).toBeInTheDocument();
  fireEvent.click(teamBtn);

  expect(screen.getByRole('heading',{name:`${registeredTeam.team_code} · ${registeredTeam.team_name}`})).toBeInTheDocument();
  expect(screen.getByText(ALL_PROBLEMS[0].title)).toBeInTheDocument();
  expect(screen.getByText(/Student 1 \(25T001\)/)).toBeInTheDocument();
  expect(screen.getByText(/Student 2 \(25T002\)/)).toBeInTheDocument();
  expect(screen.queryByText(/G-Form/i)).not.toBeInTheDocument();
});

it('displays clean Name, Email, Role, Action rows and opens coordinator profile modal on click',async()=>{
  mock.listCoords.mockResolvedValue([
    {email:'priyanka@mepcoeng.ac.in',full_name:'Dr. G. Priyanka',designation:'AP(Sl.G.)',qualification:'BE, ME, PhD',experience:'13.47 Years',phone:'04562-235352',role:'organizer',is_active:false,user_id:null,student_roll_number:null,created_at:''},
  ]);
  mock.grantCoord.mockResolvedValue({email:'faculty2@mepcoeng.ac.in',full_name:'Dr. S. Kumar',status:'pending_login'});
  mock.snapshot.mockResolvedValue({students:[],teams:[],memberships:[],changeRequests:[],auditLogs:[],settings,resources:[],problems:[]});

  render(<MemoryRouter><AdminPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('tab',{name:'Coordinators'}));
  const coordBtn=await screen.findByRole('button',{name:'Dr. G. Priyanka'});
  // Table stays clean without inline metadata clutter
  expect(screen.queryByText('13.47 Years')).not.toBeInTheDocument();

  // Clicking the coordinator row/name opens the detailed profile card modal
  fireEvent.click(coordBtn);
  expect(screen.getByRole('heading',{name:'Dr. G. Priyanka'})).toBeInTheDocument();
  expect(screen.getByText('BE, ME, PhD')).toBeInTheDocument();
  expect(screen.getByText('13.47 Years')).toBeInTheDocument();
  expect(screen.getByText('04562-235352')).toBeInTheDocument();
  expect(screen.getByText('Pending 1st Login')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Close'}));

  fireEvent.change(screen.getByLabelText('Official College Email'),{target:{value:'faculty2@mepcoeng.ac.in'}});
  fireEvent.change(screen.getByLabelText('Full Name'),{target:{value:'Dr. S. Kumar'}});
  fireEvent.click(screen.getByRole('button',{name:'Grant Admin Access'}));

  expect(await screen.findByText(/Dr\. S\. Kumar \(faculty2@mepcoeng\.ac\.in\) is pre-approved/)).toBeInTheDocument();
});
