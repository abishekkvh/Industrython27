import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { member, settings, team } from './fixtures';
import { ALL_PROBLEMS } from '../data/problems';
import { AdminPage } from '../pages/AdminPage';
const mock=vi.hoisted(()=>({snapshot:vi.fn(),setGForm:vi.fn()}));
vi.mock('../services/api',()=>({fetchAdminSnapshot:mock.snapshot,adminSetTeamGFormStatus:mock.setGForm}));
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

it('opens team details popup with members, PS, and G-Form status on clicking a team',async()=>{
  const registeredTeam={...team,status:'registered' as const,member_count:2,gform_submitted:false};
  const roster=[member(1),member(2)];
  mock.snapshot.mockResolvedValue({
    students:[],
    teams:[registeredTeam],
    memberships:roster,
    changeRequests:[],
    auditLogs:[],
    settings,
    resources:[],
    problems:[ALL_PROBLEMS[0]],
  });
  mock.setGForm.mockResolvedValue({...registeredTeam,gform_submitted:true});

  render(<MemoryRouter><AdminPage /></MemoryRouter>);
  const teamBtn=await screen.findByRole('button',{name:registeredTeam.team_code});
  fireEvent.click(teamBtn);

  expect(screen.getByRole('heading',{name:`${registeredTeam.team_code} · ${registeredTeam.team_name}`})).toBeInTheDocument();
  expect(screen.getByText(ALL_PROBLEMS[0].title)).toBeInTheDocument();
  expect(screen.getByText(/Student 1 \(25T001\)/)).toBeInTheDocument();
  expect(screen.getByText(/Student 2 \(25T002\)/)).toBeInTheDocument();
  expect(screen.getByText('Not Submitted')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button',{name:'Mark Submitted'}));
  await waitFor(()=>expect(mock.setGForm).toHaveBeenCalledWith(registeredTeam.id,true,'student1@mepcoeng.ac.in'));
});
