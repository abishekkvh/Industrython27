import { test, expect } from '@playwright/test';
import { fixture, setup } from './fixtures';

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
