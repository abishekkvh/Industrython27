import { test, expect } from '@playwright/test';
import { fixture, setup } from './fixtures';

test('capture accepted baseline before mobile optimization', async ({ browser }) => {
  test.skip(process.env.CAPTURE_BASELINE !== '1', 'Baseline capture is opt-in and precedes mobile changes.');
  for (const width of [390,1440]) {
    const context=await browser.newContext({viewport:{width,height:width===1440?1000:844},reducedMotion:'reduce'});
    await setup(context,fixture(),1,{admin:true,longText:true});
    const page=await context.newPage();
    for (const route of ['/', '/dashboard','/team','/admin']) {
      await page.goto(route);await expect(page.locator('main')).toBeVisible();
      if(route==='/') { await expect(page.getByText('All 22 industry problem statements')).toBeVisible();await page.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=innerHeight){scrollTo(0,y);await new Promise(r=>setTimeout(r,10));}scrollTo(0,0);}); }
      if(route==='/dashboard') await expect(page.getByRole('heading',{name:/Hey,/})).toBeVisible();
      if(route==='/team') await expect(page.getByRole('heading',{name:'Sky Crew',exact:true,level:1})).toBeVisible();
      if(route==='/admin') await expect(page.getByRole('heading',{name:'MEPCO INDUSTRYTHON 2027 Admin'})).toBeVisible();
      await page.screenshot({path:`artifacts/responsive/before/${width}-${route==='/'?'home':route.slice(1)}.png`,fullPage:true,animations:'disabled'});
    }
    await page.goto('/dashboard');await page.locator('.portal-user-chip').click();
    await page.screenshot({path:`artifacts/responsive/before/${width}-profile.png`,animations:'disabled'});
    await page.keyboard.press('Escape');await page.getByRole('button',{name:/Notifications/}).click();
    await page.screenshot({path:`artifacts/responsive/before/${width}-notifications.png`,animations:'disabled'});
    await context.close();
  }
});

const sizes = [
  [320,740],[360,800],[375,812],[390,844],[412,915],[430,932],
  [768,1024],[1024,768],[1280,900],[1440,1000],[1600,1000],
  [740,320],[844,390],[915,412],
];
for (const [width,height] of sizes) {
  test(`responsive pages and interactions ${width}x${height}`, async ({browser}) => {
    test.skip(process.env.CAPTURE_BASELINE === '1','Only capture baseline in baseline mode.');
    test.setTimeout(45000);
    const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
    await setup(context,fixture(),1,{admin:true,longText:true});
    const page=await context.newPage();
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    const check=async (label:string) => {
      const overflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth, viewport:innerWidth, elements:Array.from(document.querySelectorAll('*')).map(el=>{const r=el.getBoundingClientRect();return {tag:el.tagName,class:typeof el.className==='string'?el.className:'svg',left:Math.round(r.left),right:Math.round(r.right)};}).filter(r=>r.right>innerWidth+1||r.left< -1).slice(-35)}));
      expect(overflow.width<=overflow.viewport,`${label}: document width ${JSON.stringify(overflow)}`).toBe(true);
      const layers=page.locator('dialog[open], .floating-panel');
      for(const layer of await layers.all()) {
        await expect(layer).toBeVisible();
        const box=await layer.boundingBox();
        expect(box,`${label}: layer visible`).not.toBeNull();
        if(box) { expect(box.x,`${label}: left`).toBeGreaterThanOrEqual(-1);expect(box.x+box.width,`${label}: right`).toBeLessThanOrEqual(width+1);expect(box.y,`${label}: top`).toBeGreaterThanOrEqual(-1);expect(box.y+box.height,`${label}: bottom`).toBeLessThanOrEqual(height+1); }
      }
    };
    const shot=async(label:string,fullPage=false)=>{ await check(label);await page.screenshot({path:`artifacts/responsive/after/${width}x${height}-${label}.png`,fullPage,animations:'disabled'}); };
    await page.goto('/');await expect(page.getByText('All 22 industry problem statements')).toBeVisible();
    // Scroll through every section so reveal-on-scroll content is included in review screenshots.
    await page.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=innerHeight){scrollTo(0,y);await new Promise(r=>setTimeout(r,10));}scrollTo(0,0);});
    await shot('home',[320,390,768,1440].includes(width));
    await page.getByPlaceholder(/Search 22 challenges/).fill('Water');
    await page.getByRole('button',{name:/Full Brief/}).first().click();await shot('challenge-detail');
    await page.getByRole('button',{name:'Close challenge details'}).click();
    await page.goto('/dashboard');await expect(page.getByRole('heading',{name:/Hey,/})).toBeVisible();await shot('dashboard',true);
    const compact=width<1024;
    if(compact) {
      expect(await page.locator('.portal-topbar').evaluate(el=>el.getBoundingClientRect().height)).toBeLessThan(95);
      await page.getByRole('button',{name:'Open navigation menu'}).click();
      await shot('navigation');
      await expect(page.getByRole('navigation',{name:'Mobile portal navigation'}).getByRole('link',{name:'Dashboard'})).toHaveAttribute('aria-current','page');
      await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Open navigation menu'})).toBeFocused();
      await page.getByRole('button',{name:'Open navigation menu'}).click();
      await page.getByRole('navigation',{name:'Mobile portal navigation'}).getByRole('link',{name:'My Team'}).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page).toHaveURL(/\/team$/);
      await expect(page.getByRole('heading',{name:'Sky Crew',exact:true,level:1})).toBeVisible();
    } else {
      await page.getByRole('button',{name:'Open profile menu'}).click();await shot('profile');
      await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:'Open profile menu'})).toBeFocused();
    }
    await page.getByRole('button',{name:/Notifications/}).click();await expect(page.getByRole('dialog',{name:'Notifications',exact:true})).toBeVisible();await shot('notifications');
    await page.getByRole('button',{name:'Close notifications'}).click();
    await page.goto('/team');await expect(page.getByRole('heading',{name:'Sky Crew',exact:true,level:1})).toBeVisible();await shot('team',true);
    await page.getByRole('link',{name:/Final Registration/}).click();await expect(page.locator('#registration')).toBeInViewport();
    for(const action of ['Rename team','Manage members','Transfer leadership','Delete draft team']) {
      await page.getByRole('button',{name:'Team settings'}).click();await check('settings menu');
      await page.getByRole('menuitem',{name:action,exact:true}).click();
      await shot(action.toLowerCase().replaceAll(' ','-'));
      await page.getByRole('button',{name:'Cancel',exact:true}).click();
    }
    await page.getByRole('button',{name:'+ Invite Teammate',exact:true}).click();await shot('invite');
    await page.getByRole('textbox',{name:'Teammate Roll Number'}).fill('25T003');
    await page.getByRole('button',{name:'Close invite modal'}).click();
    await page.getByRole('button',{name:'Change Challenge',exact:true}).click();await shot('challenge-browser');
    await page.getByRole('searchbox',{name:'Search team challenges'}).fill('Water');await check('filtered challenge browser');
    await page.getByRole('button',{name:'Close challenge browser'}).click();
    await page.getByRole('button',{name:'Finalize Registration',exact:true}).click();await shot('registration');
    await page.getByRole('checkbox').check();await check('registration declaration');
    await page.getByRole('button',{name:'Keep editing'}).click();
    await page.goto('/admin');await expect(page.getByRole('heading',{name:'MEPCO INDUSTRYTHON 2027 Admin'})).toBeVisible();await shot('admin',true);
    for(const tab of ['Students','Change Requests','Window & PS','Resources & Roster','Audit Logs']) {
      await page.getByRole('tab',{name:tab,exact:true}).click();await shot(`admin-${tab.toLowerCase().replaceAll(/[^a-z]+/g,'-')}`);
    }
    await context.close();
    const onboard=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
    await setup(onboard,fixture(),1,{onboarding:true,longText:true});
    const onboarding=await onboard.newPage();await onboarding.goto('/complete-profile');
    await expect(onboarding.getByRole('heading',{name:'Set up your student card'})).toBeVisible();
    expect(await onboarding.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await onboarding.screenshot({path:`artifacts/responsive/after/${width}x${height}-onboarding.png`,fullPage:true,animations:'disabled'});await onboard.close();
    const guest=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});await setup(guest,fixture(),1,{anonymous:true});
    const login=await guest.newPage();await login.goto('/login');await expect(login.getByRole('button',{name:/Google/})).toBeVisible();
    expect(await login.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await login.screenshot({path:`artifacts/responsive/after/${width}x${height}-login.png`,fullPage:true,animations:'disabled'});await guest.close();
    const memberContext=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});await setup(memberContext,fixture(),2);
    const memberPage=await memberContext.newPage();await memberPage.goto('/team');await expect(memberPage.getByRole('heading',{name:'Sky Crew',exact:true,level:1})).toBeVisible();
    await memberPage.getByRole('button',{name:'Team settings'}).click();await memberPage.getByRole('menuitem',{name:'Leave team'}).click();
    await expect(memberPage.getByRole('dialog').getByRole('button',{name:'Leave team'})).toBeDisabled();
    expect(await memberPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await memberPage.screenshot({path:`artifacts/responsive/after/${width}x${height}-leave-team.png`,animations:'disabled'});await memberContext.close();
    expect(errors).toEqual([]);
  });
}

test('mobile focus, outside dismissal and reduced keyboard-height dialogs',async({browser})=>{
  test.skip(process.env.CAPTURE_BASELINE==='1','Baseline only.');
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await setup(context,fixture());const page=await context.newPage();await page.goto('/team');
  await page.getByRole('button',{name:'Open navigation menu'}).click();
  for(let i=0;i<8;i++) {await page.keyboard.press('Tab');expect(await page.getByRole('dialog').evaluate(el=>el.contains(document.activeElement))).toBe(true);}
  await page.mouse.click(2,2);await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Open navigation menu'})).toBeFocused();
  await page.getByRole('button',{name:'+ Invite Teammate',exact:true}).click();
  await page.getByRole('textbox',{name:'Teammate Roll Number'}).focus();
  await page.setViewportSize({width:390,height:390});
  const box=await page.getByRole('dialog').boundingBox();expect(box).not.toBeNull();if(box) expect(box.y+box.height).toBeLessThanOrEqual(391);
  await expect(page.getByRole('textbox',{name:'Teammate Roll Number'})).toBeInViewport();
  const scroll=await page.evaluate(()=>scrollY);await page.mouse.wheel(0,500);expect(await page.evaluate(()=>scrollY)).toBe(scroll);
  await page.getByRole('button',{name:'Close invite modal'}).click();await context.close();
});
