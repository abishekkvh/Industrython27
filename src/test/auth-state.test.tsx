import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { profile, team, settings, member } from './fixtures';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ProtectedStudentRoute } from '../components/auth/RouteGuards';
const mock = vi.hoisted(() => ({
  authChange: undefined as undefined | ((event:string,session:unknown)=>void), bundle: vi.fn(), settings: vi.fn(), session: vi.fn(), refreshSession: vi.fn(), profile: vi.fn(), markRead: vi.fn(), channels: [] as Array<{name:string; handlers:Array<{filter:Record<string,string>; callback:(payload:unknown)=>void}>}>,
}));
vi.mock('../lib/supabase', () => ({ supabase: {
  auth: { getSession: mock.session, refreshSession: mock.refreshSession, onAuthStateChange: (callback: (event:string, session:unknown)=>void) => { mock.authChange=callback; return {data:{subscription:{unsubscribe:vi.fn()}}}; } },
  channel: (name:string) => {
    const channel = { name, handlers: [] as Array<{filter:Record<string,string>; callback:(payload:unknown)=>void}> };
    mock.channels.push(channel);
    const chain={ on: (_event:string, filter:Record<string,string>, callback:(payload:unknown)=>void) => { channel.handlers.push({filter,callback}); return chain; }, subscribe:()=>chain };
    return chain;
  },
  removeChannel: vi.fn(),
} }));
vi.mock('../services/api', () => ({ fetchEventSettings: mock.settings, fetchMyProfile: mock.profile, checkIsAdmin: async()=>false, fetchMyTeamBundle: mock.bundle, fetchMyNotifications: async()=>[{id:'n1',is_read:false}], markNotificationRead: mock.markRead, markAllNotificationsRead:vi.fn(), signOutUser:vi.fn() }));
function Probe() {
  const auth=useAuth();
  return <div><span data-testid="team">{auth.loading ? 'Loading' : auth.stateError ? 'Failed' : auth.team?.team_name ?? 'No team'}</span><span data-testid="unread">{auth.unreadCount}</span><button onClick={()=>void auth.markNotificationRead('n1').catch(()=>{})}>Read</button></div>;
}
beforeEach(()=>{
  vi.clearAllMocks();mock.channels=[];
  mock.session.mockResolvedValue({data:{session:{user:{id:'u1',email:profile.email}}},error:null});
  mock.settings.mockResolvedValue(settings); mock.profile.mockResolvedValue(profile);
  mock.bundle.mockResolvedValue({team,members:[member(1)],teamInvitations:[],incomingInvitations:[],changeRequests:[]});
});
describe('workspace hydration and recovery',()=>{
  it('blocks protected empty-state UI on failure and retries successfully',async()=>{
    mock.bundle.mockRejectedValueOnce(new Error('Team read failed'));
    render(<AuthProvider><MemoryRouter><Routes><Route element={<ProtectedStudentRoute />}><Route path="/" element={<Probe />} /></Route></Routes></MemoryRouter></AuthProvider>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Team read failed'); expect(screen.queryByTestId('team')).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Retry loading'}));
    await waitFor(()=>expect(screen.getByTestId('team')).toHaveTextContent('Sky Crew'));
  });
  it('refreshes two mounted sessions from persistent membership notifications',async()=>{
    render(<><AuthProvider><Probe /></AuthProvider><AuthProvider><Probe /></AuthProvider></>);
    await waitFor(()=>expect(screen.getAllByTestId('team').every(e=>e.textContent==='Sky Crew')).toBe(true));
    mock.bundle.mockResolvedValue({team:null,members:[],teamInvitations:[],incomingInvitations:[],changeRequests:[]});
    act(()=>{ for(const channel of mock.channels.filter(c=>c.name.startsWith('notifications:'))) for(const handler of channel.handlers.filter(h=>h.filter.event==='INSERT')) handler.callback({new:{id:'removed',type:'membership_removed'}}); });
    await waitFor(()=>expect(screen.getAllByTestId('team').every(e=>e.textContent==='No team')).toBe(true));
  });
  it('recovers missed realtime events on focus',async()=>{
    render(<AuthProvider><Probe /></AuthProvider>); await waitFor(()=>expect(screen.getByTestId('team')).toHaveTextContent('Sky Crew'));
    mock.bundle.mockResolvedValue({team:null,members:[],teamInvitations:[],incomingInvitations:[],changeRequests:[]});
    act(()=>window.dispatchEvent(new Event('focus')));
    await waitFor(()=>expect(screen.getByTestId('team')).toHaveTextContent('No team'));
  });
  it('keeps loading until the latest overlapping auth hydration completes',async()=>{
    let first!: (value:unknown)=>void, second!: (value:unknown)=>void;
    mock.bundle.mockImplementationOnce(()=>new Promise(resolve=>{first=resolve;})).mockImplementationOnce(()=>new Promise(resolve=>{second=resolve;}));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(()=>expect(mock.bundle).toHaveBeenCalledTimes(1));
    act(()=>mock.authChange?.('INITIAL_SESSION',{user:{id:'u1',email:profile.email}}));
    await waitFor(()=>expect(mock.bundle).toHaveBeenCalledTimes(2));
    const bundle={team,members:[member(1)],teamInvitations:[],incomingInvitations:[],changeRequests:[]};
    await act(async()=>{first(bundle);});
    expect(screen.getByTestId('team')).toHaveTextContent('Loading');
    await act(async()=>{second(bundle);});
    await waitFor(()=>expect(screen.getByTestId('team')).toHaveTextContent('Sky Crew'));
  });
  it('keeps an already hydrated workspace mounted during same-user auth refresh',async()=>{
    render(<AuthProvider><Probe /></AuthProvider>);await waitFor(()=>expect(screen.getByTestId('team')).toHaveTextContent('Sky Crew'));
    let resolve!: (value:unknown)=>void;mock.bundle.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
    act(()=>mock.authChange?.('TOKEN_REFRESHED',{user:{id:'u1',email:profile.email}}));
    await waitFor(()=>expect(mock.bundle).toHaveBeenCalledTimes(2));expect(screen.getByTestId('team')).toHaveTextContent('Sky Crew');
    await act(async()=>resolve({team,members:[member(1)],teamInvitations:[],incomingInvitations:[],changeRequests:[]}));
  });
  it('does not mark notifications read after a failed write',async()=>{
    mock.markRead.mockRejectedValue(new Error('Write failed'));
    render(<AuthProvider><Probe /></AuthProvider>); await waitFor(()=>expect(screen.getByTestId('team')).toHaveTextContent('Sky Crew'));
    fireEvent.click(screen.getByRole('button',{name:'Read'}));await waitFor(()=>expect(mock.markRead).toHaveBeenCalled());
    expect(screen.getByTestId('unread')).toHaveTextContent('1');
  });
  it('silently refreshes an expired JWT and recovers the workspace without error',async()=>{
    const freshSession={user:{id:'u1',email:profile.email},expires_at:Math.floor(Date.now()/1000)+3600};
    mock.bundle.mockRejectedValueOnce({code:'PGRST301',message:'JWT expired'});
    mock.refreshSession.mockResolvedValueOnce({data:{session:freshSession},error:null});
    render(<AuthProvider><MemoryRouter><Routes><Route element={<ProtectedStudentRoute />}><Route path="/" element={<Probe />} /></Route></Routes></MemoryRouter></AuthProvider>);
    await waitFor(()=>expect(screen.getByTestId('team')).toHaveTextContent('Sky Crew'));
    expect(mock.refreshSession).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Workspace unavailable')).not.toBeInTheDocument();
  });
  it('redirects to login instead of trapping users on JWT expired when refresh fails',async()=>{
    const staleSession={user:{id:'u1',email:profile.email},expires_at:Math.floor(Date.now()/1000)-60};
    mock.session.mockResolvedValueOnce({data:{session:staleSession},error:null});
    mock.refreshSession.mockResolvedValueOnce({data:{session:null},error:new Error('Invalid Refresh Token')});
    function LoginProbe() {
      const { authError } = useAuth();
      return <div>Login: {authError}</div>;
    }
    render(<AuthProvider><MemoryRouter initialEntries={['/']}><Routes><Route element={<ProtectedStudentRoute />}><Route path="/" element={<Probe />} /></Route><Route path="/login" element={<LoginProbe />} /></Routes></MemoryRouter></AuthProvider>);
    await waitFor(()=>expect(screen.getByText(/Login: Your session expired\. Please sign in again\./)).toBeInTheDocument());
  });
});
