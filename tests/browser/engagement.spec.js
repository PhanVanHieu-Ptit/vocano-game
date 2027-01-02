import {test,expect} from '@playwright/test';

async function ready(page){await page.goto('/');await expect(page.locator('#play-button')).toBeEnabled({timeout:30000});await page.waitForFunction(()=>window.__ASHFALL__?.ready);}

test('a real jump completes a challenge once and the next challenge survives reload',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await ready(page);await expect(page.locator('#mission-label')).toHaveText('Land one jump');
  await page.locator('#play-button').click();await page.keyboard.down('Space');await page.waitForTimeout(450);await page.keyboard.up('Space');
  await page.waitForFunction(()=>window.__ASHFALL__.challenge.done);
  await expect(page.locator('#challenge-hud-label')).toContainText('CHALLENGE COMPLETE');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ashfall-v1')).challenges)).toBe(1);
  await page.keyboard.down('Space');await page.waitForTimeout(450);await page.keyboard.up('Space');
  await page.waitForFunction(()=>window.__ASHFALL__.landings>=2);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ashfall-v1')).challenges)).toBe(1);
  await page.getByRole('button',{name:'Pause game'}).click();await page.locator('#quit-button').click();
  await expect(page.locator('#mission-label')).toHaveText('Collect 5 sparks in one ride');
  await page.reload();await page.waitForFunction(()=>window.__ASHFALL__?.ready);
  await expect(page.locator('#mission-label')).toHaveText('Collect 5 sparks in one ride');await expect(page.locator('#rider-title')).toHaveText('SPARK SEEKER');
  expect(errors).toEqual([]);
});

test('spark pickup adds points and heat, restart changes the trail, result explains the next attempt',async({page})=>{
  await ready(page);await page.locator('#play-button').click();
  await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing'&&window.__ASHFALL__.routeTime>.05);
  const targets=await page.evaluate(()=>window.__ASHFALL__.sparkTargets);
  await page.waitForFunction(()=>window.__ASHFALL__.sparks>0);
  const pickup=await page.evaluate(()=>window.__ASHFALL__);
  expect(pickup.score).toBeGreaterThanOrEqual(pickup.distance+100);expect(pickup.heat).toBeGreaterThan(.55);
  await expect(page.locator('#live-score')).not.toHaveText('0');
  await page.keyboard.press('KeyR');await page.waitForFunction(()=>window.__ASHFALL__.routeDistance<10);
  expect(await page.evaluate(()=>window.__ASHFALL__.sparkTargets)).not.toEqual(targets);
  await page.keyboard.down('ArrowDown');await page.waitForFunction(()=>window.__ASHFALL__.mode==='result',null,{timeout:25000});await page.keyboard.up('ArrowDown');
  await expect(page.locator('#result-record')).toContainText(/BEST|RECORD/);
  await expect(page.locator('#result-challenge-title')).not.toBeEmpty();await expect(page.locator('#result-tip')).not.toBeEmpty();await expect(page.locator('#result-unlock')).toContainText(/m to|GEAR|unlocked/);
  await page.screenshot({path:'artifacts/engagement-result.png'});
});

test('challenge and play remain reachable in small portrait and landscape menus',async({page})=>{
  await ready(page);
  for(const viewport of [{width:320,height:640},{width:390,height:844},{width:844,height:390}]){
    await page.setViewportSize(viewport);
    for(const id of ['mission-label','play-button','gear-button']){
      const box=await page.locator('#'+id).boundingBox();expect(box.y).toBeGreaterThan(0);expect(box.y+box.height).toBeLessThan(viewport.height);expect(box.x+box.width).toBeLessThanOrEqual(viewport.width);
    }
    const overlaps=await page.evaluate(()=>{const a=document.getElementById('play-button').getBoundingClientRect(),b=document.querySelector('.mission-card').getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;});
    expect(overlaps).toBe(false);
    await page.screenshot({path:`artifacts/engagement-menu-${viewport.width}.png`});
  }
});
