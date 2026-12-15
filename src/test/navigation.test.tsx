import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Navbar } from '../components/landing/Navbar';
import { PortalLayout } from '../components/layout/PortalLayout';
import { profile } from './fixtures';
const mock=vi.hoisted(()=>({admin:false,logout:vi.fn()}));
vi.mock('../context/AuthContext',()=>({useAuth:()=>({profile,user:{id:'u1',email:'longstudentemailaddress@mepcoeng.ac.in'},isAdmin:mock.admin,logout:mock.logout,notifications:[],unreadCount:0,incomingInvitations:[]})}));
beforeEach(()=>{mock.admin=false;mock.logout.mockReset();});
function renderPortal(){return render(<MemoryRouter initialEntries={['/team']}><PortalLayout><h1>Workspace content</h1></PortalLayout></MemoryRouter>);}
describe('compact portal navigation',()=>{
  it('opens profile information and highlights the active route without Register',()=>{
    renderPortal();fireEvent.click(screen.getByRole('button',{name:'Open navigation menu'}));
    const nav=screen.getByRole('navigation',{name:'Mobile portal navigation'});
    expect(within(nav).getByRole('link',{name:'My Team'})).toHaveAttribute('aria-current','page');
    expect(within(nav).queryByRole('link',{name:'Admin'})).toBeNull();
    expect(within(nav).queryByRole('link',{name:'Register'})).toBeNull();
    expect(screen.getByRole('dialog')).toHaveTextContent('longstudentemailaddress@mepcoeng.ac.in');
  });
  it('closes after navigation including clicking the current route',()=>{
    renderPortal();fireEvent.click(screen.getByRole('button',{name:'Open navigation menu'}));
    fireEvent.click(within(screen.getByRole('navigation',{name:'Mobile portal navigation'})).getByRole('link',{name:'My Team'}));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('includes Admin only for authorized users',()=>{
    mock.admin=true;renderPortal();fireEvent.click(screen.getByRole('button',{name:'Open navigation menu'}));
    expect(within(screen.getByRole('navigation',{name:'Mobile portal navigation'})).getByRole('link',{name:'Admin'})).toBeInTheDocument();
  });
  it('dismisses the native menu dialog via cancel',()=>{
    renderPortal();fireEvent.click(screen.getByRole('button',{name:'Open navigation menu'}));
    fireEvent(screen.getByRole('dialog'),new Event('cancel',{cancelable:true}));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('shows visible Sign out action on home page navbar for signed-in users',async()=>{
    render(<MemoryRouter><Navbar /></MemoryRouter>);
    const signOutButtons=screen.getAllByRole('button',{name:'Sign out'});
    expect(signOutButtons.length).toBeGreaterThan(0);
    fireEvent.click(signOutButtons[signOutButtons.length-1]);
    await waitFor(()=>expect(mock.logout).toHaveBeenCalledTimes(1));
  });
});
