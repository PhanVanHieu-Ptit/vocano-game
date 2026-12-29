import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';

async function ready(page){await page.goto('/');await expect(page.locator('#play-button')).toBeEnabled({timeout:20000});await page.waitForFunction(()=>window.__ASHFALL__?.ready);}
async function state(page){return page.evaluate(()=>window.__ASHFALL__);}

test('desktop controls, charged jumps, pause, restart, gear, audio and local persistence',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await ready(page);await expect(page).toHaveTitle('ASHFALL — Outride the eruption');
  await page.getByRole('button',{name:'Your gear'}).click();await expect(page.locator('#gear-dialog')).toBeVisible();await expect(page.getByRole('button',{name:'Cinder · unlock at 1,500 metres'})).toBeDisabled();await page.getByRole('button',{name:'Close gear'}).click();
  await page.getByRole('button',{name:'How to play'}).click();await expect(page.locator('#help-dialog')).toBeVisible();await page.getByRole('button',{name:'Got it. Let’s ride.'}).click();
  await page.getByRole('button',{name:'Turn sound on'}).click();await expect(page.getByRole('button',{name:'Turn sound off'})).toBeVisible();
  await page.locator('#play-button').click();await page.keyboard.down('ArrowUp');await page.waitForFunction(()=>window.__ASHFALL__.distance>100);
  await page.keyboard.down('KeyD');await page.waitForTimeout(450);await page.keyboard.up('KeyD');expect((await state(page)).position.x).toBeLessThan(-1);
  await page.keyboard.down('Space');await page.waitForTimeout(600);await page.keyboard.up('Space');await page.waitForFunction(()=>!window.__ASHFALL__.grounded);
  await page.waitForFunction(()=>window.__ASHFALL__.grounded);await expect(page.locator('#trick-message')).toContainText('CLEAN LANDING');
  await page.keyboard.press('KeyP');await expect(page.locator('#pause-dialog')).toBeVisible();const before=await state(page);await page.waitForTimeout(350);expect((await state(page)).distance).toBe(before.distance);
  await page.getByRole('button',{name:'Keep riding'}).click();await page.keyboard.up('ArrowUp');await page.waitForFunction(()=>window.__ASHFALL__.distance>350);
  await page.keyboard.press('KeyR');await page.waitForFunction(()=>window.__ASHFALL__.distance<60);expect((await state(page)).mode).toBe('playing');
  await page.getByRole('button',{name:'Pause game'}).click();await page.getByRole('button',{name:'Back to the mountain',exact:true}).click();
  await page.reload();await expect(page.getByRole('button',{name:'Turn sound off'})).toBeVisible();await expect(page.locator('#best-score')).not.toHaveText('—');
  expect(errors).toEqual([]);
});

test('full descent reaches all seven stages, survives origin shifts, rescues and continues score',async({page})=>{
  await mkdir('artifacts',{recursive:true});await ready(page);await page.screenshot({path:'artifacts/menu-desktop.png'});await page.locator('#play-button').click();await page.keyboard.down('ArrowUp');
  for(let zone=0;zone<7;zone++){
    await page.waitForFunction(z=>window.__ASHFALL__.zone>=z||window.__ASHFALL__.mode==='result',zone,{timeout:70000});
    expect((await state(page)).mode,JSON.stringify(await state(page))).toBe('playing');
    await page.screenshot({path:`artifacts/stage-${zone+1}.png`});
  }
  await page.waitForFunction(()=>window.__ASHFALL__.mode==='result',{timeout:30000});
  await expect(page.locator('#result-eyebrow')).toContainText('YOU MADE IT');const rescued=await state(page);expect(rescued.distance).toBe(3600);
  await page.screenshot({path:'artifacts/rescue.png'});await page.keyboard.up('ArrowUp');await page.getByRole('button',{name:'Ride the next island'}).click();
  await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing'&&window.__ASHFALL__.island===2&&window.__ASHFALL__.distance>20);const next=await state(page);expect(next.island).toBe(2);expect(next.score).toBeGreaterThan(rescued.score);expect(next.position.z).toBeLessThan(50);
  await page.keyboard.press('KeyP');await page.getByRole('button',{name:'Back to the mountain',exact:true}).click();await page.getByRole('button',{name:'Your gear'}).click();await expect(page.getByRole('button',{name:'Cinder',exact:true})).toBeEnabled();
});

test('rush is a complete 1.1km route and braking lets the ash catch up',async({page})=>{
  await ready(page);await page.locator('[data-route="rush"]').click();expect((await state(page)).route).toBe('rush');await page.locator('#play-button').click();await page.keyboard.down('ArrowUp');await page.waitForFunction(()=>window.__ASHFALL__.mode==='result',null,{timeout:60000});await expect(page.locator('#result-eyebrow')).toContainText('YOU MADE IT');expect((await state(page)).distance).toBe(1100);
  await page.keyboard.up('ArrowUp');await page.getByRole('button',{name:'Back to the mountain',exact:true}).click();await page.locator('#play-button').click();await page.keyboard.down('ArrowDown');await page.waitForFunction(()=>window.__ASHFALL__.mode==='result',null,{timeout:20000});await expect(page.locator('#result-description')).toContainText('ash caught');
});

test('portrait and landscape touch layouts remain playable without external requests',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});const page=await context.newPage();const external=[];page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:5189')&&!r.url().startsWith('data:'))external.push(r.url());});
  await ready(page);await page.screenshot({path:'artifacts/menu-mobile.png'});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('[data-route="rush"]').click();await page.locator('#play-button').click();await expect(page.getByRole('button',{name:'Carve left',exact:true})).toBeVisible();await page.getByRole('button',{name:'Carve left',exact:true}).dispatchEvent('pointerdown',{pointerId:1});await page.waitForTimeout(400);await page.getByRole('button',{name:'Carve left',exact:true}).dispatchEvent('pointerup',{pointerId:1});expect((await state(page)).position.x).toBeGreaterThan(1);
  await page.screenshot({path:'artifacts/ride-mobile.png'});await page.setViewportSize({width:844,height:390});await page.screenshot({path:'artifacts/ride-landscape.png'});await expect(page.getByRole('button',{name:'Jump',exact:true})).toBeVisible();expect(external).toEqual([]);await context.close();
});

test('gamepad input shares controls and disconnecting preserves held keyboard input',async({page})=>{
  await page.addInitScript(()=>{window.testGamepad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};Object.defineProperty(navigator,'getGamepads',{value:()=>window.testGamepad?[window.testGamepad]:[]});});
  await ready(page);await page.evaluate(()=>window.testGamepad.buttons[0].pressed=true);await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing');await page.evaluate(()=>{window.testGamepad.buttons[0].pressed=false;window.testGamepad.axes[0]=.9;});await page.waitForTimeout(400);expect((await state(page)).position.x).toBeLessThan(-1);
  await page.keyboard.down('KeyA');await page.evaluate(()=>window.testGamepad=null);const before=(await state(page)).position.x;await page.waitForTimeout(400);expect((await state(page)).position.x).toBeGreaterThan(before);await page.keyboard.up('KeyA');
});
