import { test, expect, type BrowserContext } from '@playwright/test';
import { ALL_PROBLEMS } from '../src/data/problems';
import { team, profile, settings, member } from '../src/test/fixtures';

// All sessions and API responses below are synthetic. No live OAuth/Supabase requests.
function fixture() { return { team: { ...team }, members: [1,2,3,4].map(member), deleted: false, finalCalls: 0 }; }
type Fixture = ReturnType<typeof fixture>;
async function setup(context: BrowserContext, state: Fixture, n = 1) {
  const user = { id: `u${n}`, email: `student${n}@mepcoeng.ac.in`, aud: 'authenticated', role: 'authenticated', email_confirmed_at: '2026-12-01T00:00:00Z', app_metadata: { provider: 'google', providers: ['google'] }, user_metadata: { full_name: `Student ${n}` }, created_at: '2026-12-01T00:00:00Z' };
  const expiry = Math.floor(Date.now()/1000)+3600;
  const token = [Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:user.id,exp:expiry,role:'authenticated'})).toString('base64url'),'fixture-signature'].join('.');
  await context.addInitScript(({ user, token, expiry }) => localStorage.setItem('sb-127-auth-token', JSON.stringify({access_token: token, refresh_token:'fixture-refresh', token_type:'bearer', expires_at:expiry, expires_in:3600, user})), {user,token,expiry});
  await context.route('http://127.0.0.1:54321/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname.split('/').pop();
    let data: unknown = [];
    if (path==='event_settings') data=settings;
    if (path==='student_profiles') data={...profile,id:user.id,email:user.email,full_name:`Student ${n}`,roll_number:`25T00${n}`};
    if (path==='admin_users') data=null;
    if (path==='team_members') data=state.deleted ? (url.searchParams.has('student_id') ? null : []) : url.searchParams.has('student_id') ? {team_id:'t1'} : state.members.map(m=>({...m,student_profiles:m}));
    if (path==='teams') data=state.deleted ? null : state.team;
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

test('My Team replaces Register and completes final review in place', async ({page,context}, info) => {
  const state=fixture(); await setup(context,state);
  const errors: string[]=[]; page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/register'); await expect(page).toHaveURL(/\/team$/);
  await expect(page.getByRole('heading',{name:'Sky Crew',exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Register',exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({path:`test-results/workspace-${info.project.name}.png`,fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'Finalize Registration',exact:true}).click();
  const dialog=page.getByRole('dialog'); await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Confirm & lock registration'})).toBeDisabled();
  await dialog.getByRole('checkbox').check();
  await page.screenshot({path:`test-results/review-${info.project.name}.png`,animations:'disabled'});
  await dialog.getByRole('button',{name:'Confirm & lock registration'}).click();
  await expect(page.getByText('Registration confirmed · Locked')).toBeVisible();
  await expect(page.getByRole('button',{name:'Team settings'})).toHaveCount(0);
  expect(state.finalCalls).toBe(1); expect(errors).toEqual([]);
});

test('draft settings rename and destructive confirmation release members',async ({page,context})=>{
  const state=fixture();await setup(context,state);await page.goto('/team');
  await page.getByRole('button',{name:'Team settings'}).click();await page.getByRole('menuitem',{name:'Rename team'}).click();
  await page.getByRole('dialog').getByLabel('Team name').fill('Cloud Builders');await page.getByRole('dialog').getByRole('button',{name:'Rename team'}).click();
  await expect(page.getByRole('heading',{name:'Cloud Builders',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Team settings'}).click();await page.getByRole('menuitem',{name:'Delete draft team'}).click();
  const dialog=page.getByRole('dialog');await expect(dialog.getByRole('button',{name:'Delete draft team'})).toBeDisabled();
  await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Delete draft team'}).click();
  await expect(page.getByRole('heading',{name:'Assemble your flight crew'})).toBeVisible();
});

test('two fixture sessions recover a missed disband event on focus',async ({browser})=>{
  const state=fixture();const leader=await browser.newContext();const memberContext=await browser.newContext();
  try {
    await setup(leader,state);await setup(memberContext,state,2);
    const a=await leader.newPage(),b=await memberContext.newPage();await a.goto('/team');await b.goto('/team');
    await expect(b.getByRole('heading',{name:'Sky Crew',exact:true})).toBeVisible();
    await a.getByRole('button',{name:'Team settings'}).click();await a.getByRole('menuitem',{name:'Delete draft team'}).click();
    await a.getByRole('dialog').getByRole('checkbox').check();await a.getByRole('dialog').getByRole('button',{name:'Delete draft team'}).click();
    await expect(a.getByRole('heading',{name:'Assemble your flight crew'})).toBeVisible();
    await b.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(b.getByRole('heading',{name:'Assemble your flight crew'})).toBeVisible();
  } finally { await leader.close();await memberContext.close(); }
});
