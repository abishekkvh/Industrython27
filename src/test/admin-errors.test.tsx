import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { settings } from './fixtures';
import { AdminPage } from '../pages/AdminPage';
const mock=vi.hoisted(()=>({snapshot:vi.fn()}));
vi.mock('../services/api',()=>({fetchAdminSnapshot:mock.snapshot}));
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
