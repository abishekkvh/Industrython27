import type { BrowserContext } from '@playwright/test';
import { ALL_PROBLEMS, DEFAULT_RESOURCES } from '../src/data/problems';
import { team, profile, settings, member } from '../src/test/fixtures';

// All sessions and API responses below are synthetic. No live OAuth/Supabase requests.
export function fixture() { return { team: { ...team }, members: [1,2,3,4].map(member), deleted: false, finalCalls: 0 }; }
export type Fixture = ReturnType<typeof fixture>;
export async function setup(context: BrowserContext, state: Fixture, n = 1, options: { admin?: boolean; onboarding?: boolean; anonymous?: boolean; longText?: boolean } = {}) {
  const user = { id: `u${n}`, email: options.longText ? 'averylongcollegestudentemailaddress@mepcoeng.ac.in' : `student${n}@mepcoeng.ac.in`, aud: 'authenticated', role: 'authenticated', email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: { full_name: `Student ${n}` }, created_at: '2026-12-01T00:00:00Z' };
  const expiry = Math.floor(Date.now()/1000)+3600;
  const token = [Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,exp:expiry,role:'authenticated'})).toString('base64url'),'fixture-signature'].join('.');
  if (!options.anonymous) await context.addInitScript(({ user, token, expiry }) => localStorage.setItem('sb-127-auth-token', JSON.stringify({access_token: token, refresh_token:'fixture-refresh', token_type:'bearer', expires_at:expiry, expires_in:3600, user})), {user,token,expiry});
  await context.route('http://127.0.0.1:54321/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname.split('/').pop();
    let data: unknown = [];
    if (path==='event_settings') data=settings;
    if (path==='student_profiles') {
      const record={...profile,id:user.id,email:options.longText ? 'averylongcollegestudentemailaddress@mepcoeng.ac.in' : user.email,full_name:options.longText ? 'Alexandria Subramanian Ramakrishnan' : `Student ${n}`,roll_number:`25T00${n}`};
      data=options.onboarding ? null : url.searchParams.has('id') ? record : [record];
    }
    if (path==='admin_users') data=options.admin ? {user_id:user.id,role:'organizer'} : null;
    if (path==='team_members') data=state.deleted ? (url.searchParams.has('student_id') ? null : []) : url.searchParams.has('student_id') ? {team_id:'t1'} : state.members.map(m=>({...m,student_profiles:m}));
    if (path==='teams') data=state.deleted ? null : url.searchParams.has('id') ? state.team : [state.team];
    if (path==='official_resources') data=DEFAULT_RESOURCES;
    if (path==='academic_departments') data=[{code:'CSE',name:'Computer Science and Engineering',is_active:true}];
    if (path==='academic_sections') data=[{code:'A',label:'Section A',is_active:true}];
    if (path==='notifications') data=[{id:'notification-fixture',recipient_id:user.id,type:'change_request_reviewed',title:'Registration update for your industry challenge team',message:'Your request has been reviewed. Contact the coordinator at averylongcollegestudentemailaddress@mepcoeng.ac.in for more information.',metadata:{},is_read:false,read_at:null,created_at:new Date().toISOString(),action_url:'/team'}];
    if (path==='problem_statements') data=ALL_PROBLEMS.map(p=>({...p,is_active:true}));
    if (path==='submit_final_registration') { state.finalCalls++; state.team={...state.team,status:'registered',registered_at:new Date().toISOString()}; data=state.team; }
    if (path==='disband_draft_team') { state.deleted=true; data=null; }
    if (path==='rename_draft_team') { state.team.team_name=route.request().postDataJSON().p_team_name; data=state.team; }
    await route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}});
  });
  await context.routeWebSocket('ws://127.0.0.1:54321/**', ws => {
    ws.onMessage(message => {
      const incoming=JSON.parse(String(message));
      if (incoming.event==='phx_join') ws.send(JSON.stringify({topic:incoming.topic,event:'phx_reply',ref:incoming.ref,payload:{status:'ok',response:{postgres_changes:[]}}}));
    });
  });
}

