import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Navbar } from '../components/landing/Navbar';
import { PortalLayout } from '../components/layout/PortalLayout';
import { LoginPage } from '../pages/LoginPage';
import { profile } from './fixtures';
const mock=vi.hoisted(()=>({
  admin:false,
  logout:vi.fn(),
  studentProfile: null as typeof profile | null,
  adminProfile: null as { full_name: string; designation: string | null; qualification: string | null; experience: string | null; phone: string | null; role: 'organizer' | 'super_admin' } | null,
  email: 'longstudentemailaddress@mepcoeng.ac.in',
}));
vi.mock('../context/AuthContext',()=>({useAuth:()=>({profile:mock.studentProfile,isAdmin:mock.admin,adminProfile:mock.adminProfile,user:{id:'u1',email:mock.email},logout:mock.logout,notifications:[],unreadCount:0,incomingInvitations:[],clearAuthError:vi.fn(),authError:null})}));
beforeEach(()=>{mock.admin=false;mock.studentProfile=profile;mock.adminProfile=null;mock.email='longstudentemailaddress@mepcoeng.ac.in';mock.logout.mockReset();});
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
  it('routes non-student faculty admins directly to Admin without student onboarding or student tabs',()=>{
    mock.admin=true;
    mock.studentProfile=null;
    mock.email='priyanka@mepcoeng.ac.in';
    mock.adminProfile={full_name:'Dr. G. Priyanka',designation:'AP(Sl.G.)',qualification:'BE, ME, PhD',experience:'13.47 Years',phone:'04562-235352',role:'organizer'};

    render(<MemoryRouter initialEntries={['/login']}><Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/admin" element={<PortalLayout><h1>Admin Workspace</h1></PortalLayout>} />
      <Route path="/complete-profile" element={<p>Student Onboarding</p>} />
    </Routes></MemoryRouter>);

    expect(screen.getByRole('heading',{name:'Admin Workspace'})).toBeInTheDocument();
    expect(screen.queryByText('Student Onboarding')).not.toBeInTheDocument();
    const nav=screen.getByRole('navigation',{name:'Portal navigation'});
    expect(within(nav).getByRole('link',{name:'Admin'})).toBeInTheDocument();
    expect(within(nav).queryByRole('link',{name:'Dashboard'})).toBeNull();
    expect(within(nav).queryByRole('link',{name:'My Team'})).toBeNull();
    expect(screen.getByRole('button',{name:'Open profile menu'})).toHaveTextContent('Dr. G. Priyanka');
  });
});
