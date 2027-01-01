import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {TestRider} from '../../scripts/driver.mjs';
import {makeCourse} from '../../src/course.js';

const errors=new WeakMap();
test.beforeEach(async({page})=>{
  const list=[];errors.set(page,list);page.on('pageerror',e=>list.push(e.message));page.on('console',m=>{if(m.type()==='error')list.push(m.text());});
  await mkdir('artifacts',{recursive:true});
});
test.afterEach(async({page})=>expect(errors.get(page)).toEqual([]));
async function ready(page){await page.goto('/');await expect(page.locator('#play-button')).toBeEnabled({timeout:30000});await page.waitForFunction(()=>window.__ASHFALL__?.ready);}
const state=page=>page.evaluate(()=>window.__ASHFALL__);

test('menu, lazy audio, charged jumps, pause, saved progress and instant restart',async({page})=>{
  const music=[];page.on('request',r=>{if(r.url().endsWith('ashfall-score.mp3'))music.push(r.url());});
  await ready(page);expect(music).toHaveLength(0);await expect(page).toHaveTitle('ASHFALL — Outride the eruption');
  await page.getByRole('button',{name:'Your gear'}).click();await expect(page.getByRole('button',{name:'Cinder · unlock at 1,500 metres'})).toBeDisabled();await page.getByRole('button',{name:'Close gear'}).click();
  await page.getByRole('button',{name:'How to play'}).click();await expect(page.locator('#help-dialog')).toBeVisible();await page.getByRole('button',{name:'Got it. Let’s ride.'}).click();
  const musicResponse=page.waitForResponse(r=>r.url().endsWith('ashfall-score.mp3'));await page.getByRole('button',{name:'Turn sound on'}).click();expect((await musicResponse).status()).toBe(200);
  await page.locator('#play-button').click();await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing');await page.keyboard.press('Space');await page.waitForFunction(()=>!window.__ASHFALL__.grounded&&window.__ASHFALL__.verticalSpeed>1);await page.waitForFunction(()=>window.__ASHFALL__.grounded);await page.keyboard.press('KeyR');await page.keyboard.down('ArrowUp');await page.waitForFunction(()=>window.__ASHFALL__.routeDistance>70);
  await page.keyboard.down('KeyD');await page.waitForTimeout(400);await page.keyboard.up('KeyD');expect((await state(page)).position.x).toBeLessThan(-1);
  await page.keyboard.down('Space');await page.waitForTimeout(450);await page.keyboard.up('Space');await page.waitForFunction(()=>!window.__ASHFALL__.grounded&&window.__ASHFALL__.verticalSpeed>1);await page.waitForFunction(()=>window.__ASHFALL__.grounded);await expect(page.locator('#trick-message')).toContainText('CLEAN LANDING');
  await page.keyboard.press('KeyP');const before=await state(page);await expect(page.locator('#pause-dialog')).toBeVisible();await page.waitForTimeout(250);expect((await state(page)).routeDistance).toBe(before.routeDistance);
  await page.getByRole('button',{name:'Keep riding'}).click();await page.keyboard.press('KeyR');await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing'&&window.__ASHFALL__.routeDistance<30);expect((await state(page)).timings.restartMs).toBeLessThan(1000);
  await page.getByRole('button',{name:'Pause game'}).click();await page.getByRole('button',{name:'Back to the mountain',exact:true}).click();await page.reload();await page.waitForFunction(()=>window.__ASHFALL__?.ready);await expect(page.getByRole('button',{name:'Turn sound off'})).toBeVisible();await expect(page.locator('#best-score')).not.toHaveText('—');
});

test('held tricks auto-align before touchdown and rough landings keep the ride going',async({page})=>{
  await ready(page);await page.locator('#play-button').click();await page.keyboard.down('Space');await page.waitForTimeout(500);await page.keyboard.up('Space');
  await page.waitForFunction(()=>!window.__ASHFALL__.grounded);await page.keyboard.down('KeyG');await page.keyboard.down('KeyW');await page.keyboard.down('KeyA');await page.waitForTimeout(650);await page.keyboard.up('KeyA');
  await page.waitForFunction(()=>window.__ASHFALL__.grounded&&window.__ASHFALL__.landings>0,null,{timeout:6000});await page.keyboard.up('KeyG');await page.keyboard.up('KeyW');
  const s=await state(page);expect(s.mode).toBe('playing');expect(s.landings).toBeGreaterThan(0);expect(Math.abs(s.flip%(Math.PI*2))).toBeLessThan(.65);await page.screenshot({path:'artifacts/flow-trick-landing.png'});
});

test('an actual rock impact scrapes and costs speed instead of ending a Flow run',async({page})=>{
  await ready(page);await page.locator('[data-route="rush"]').click();await page.waitForFunction(()=>window.__ASHFALL__.ready);await page.locator('#play-button').click();await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing');
  const target=makeCourse(1100).hazards.find(h=>h.id==='gate-0-1');let held='',scraped;
  const deadline=Date.now()+9000;
  while(Date.now()<deadline){const s=await state(page);if(s.scrapes){scraped=s;break;}expect(s.mode).toBe('playing');const error=target.x-s.position.x,want=error> .5?'KeyA':error< -.5?'KeyD':'';if(want!==held){if(held)await page.keyboard.up(held);if(want)await page.keyboard.down(want);held=want;}await page.waitForTimeout(65);}
  if(held)await page.keyboard.up(held);expect(scraped).toBeTruthy();expect(scraped.mode).toBe('playing');expect(scraped.multiplier).toBe(1);expect(scraped.speed).toBeLessThan(20);await page.waitForTimeout(600);expect((await state(page)).mode).toBe('playing');await page.screenshot({path:'artifacts/flow-scrape-recovery.png'});
});

test('a novice can ride beyond the old first wall and cool off brief lava exposure',async({page})=>{
  await ready(page);await page.locator('#play-button').click();await page.keyboard.down('ArrowUp');
  await page.waitForFunction(()=>window.__ASHFALL__.routeDistance>1000,null,{timeout:25000});
  const s=await state(page);expect(s.mode).toBe('playing');expect(s.rideStyle).toBe('flow');expect(s.goals[0].value).toBeGreaterThan(0);expect(s.checkpoint.zone).toBeGreaterThanOrEqual(1);expect(s.burn).toBeLessThan(1);
  await page.screenshot({path:'artifacts/flow-open-slope.png'});
});

test('falls offer an area checkpoint in Flow, repeated continues do not duplicate earned distance',async({page})=>{
  await ready(page);await page.locator('[data-route="rush"]').click();await page.waitForFunction(()=>window.__ASHFALL__.ready);await page.locator('#play-button').click();await page.keyboard.down('ArrowUp');
  await page.waitForFunction(()=>window.__ASHFALL__.zone>=2,null,{timeout:15000});await page.keyboard.up('ArrowUp');
  // Braking lets the independently advancing cloud catch us, using real inputs.
  await page.keyboard.down('ArrowDown');await page.waitForFunction(()=>window.__ASHFALL__.mode==='result',null,{timeout:25000});await page.keyboard.up('ArrowDown');
  const failed=await state(page),savedBefore=await page.evaluate(()=>JSON.parse(localStorage.getItem('ashfall-v1')).totalDistance);
  await expect(page.locator('#continue-button')).toBeVisible();await page.locator('#continue-button').click();await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing');
  const resumed=await state(page);expect(resumed.routeDistance).toBeLessThan(failed.routeDistance);expect(resumed.zone).toBe(failed.checkpoint.zone);expect(resumed.ashGap).toBeGreaterThan(250);expect(resumed.burn).toBe(0);
  await page.waitForTimeout(200);await page.getByRole('button',{name:'Pause game'}).click();await page.getByRole('button',{name:'Back to the mountain',exact:true}).click();
  const savedAfter=await page.evaluate(()=>JSON.parse(localStorage.getItem('ashfall-v1')).totalDistance);expect(savedAfter).toBeLessThanOrEqual(savedBefore+20);
  await page.locator('[data-style="eruption"]').click();await page.locator('#play-button').click();expect((await state(page)).rideStyle).toBe('eruption');await page.keyboard.down('ArrowDown');await page.waitForFunction(()=>window.__ASHFALL__.mode==='result',null,{timeout:20000});await expect(page.locator('#continue-button')).toBeHidden();await page.locator('#retry-button').click();await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing'&&window.__ASHFALL__.routeDistance<25);
});

async function skilledRescue(page,route){
  await ready(page);if(route==='rush'){await page.locator('[data-route="rush"]').click();await page.waitForFunction(()=>window.__ASHFALL__.route==='rush'&&window.__ASHFALL__.ready);}
  if(route==='full')await page.screenshot({path:'artifacts/menu-desktop.png'});
  await page.locator('#play-button').click();const driver=new TestRider(page,route==='full'?3600:1100);await driver.reset();const zones=new Set(),shots=[];let rescued;
  const deadline=Date.now()+90000;
  while(Date.now()<deadline){
    const s=await state(page);expect(['falling','result'],JSON.stringify(s)).not.toContain(s.mode);
    if(s.mode==='rescue'){rescued=s;break;}
    if(!zones.has(s.zone)&&s.zone>=0){zones.add(s.zone);if(route==='full')shots.push(page.screenshot({path:`artifacts/stage-${s.zone+1}.png`}));}
    await driver.step(s);await page.waitForTimeout(55);
  }
  expect(rescued).toBeTruthy();expect(rescued.routeDistance).toBe(route==='full'?3600:1100);expect(rescued.score).toBeGreaterThan(rescued.distance+1000);expect(zones.size).toBe(7);await Promise.all(shots);
  if(route==='full')await page.screenshot({path:'artifacts/rescue-cinematic.png'});
  await page.waitForFunction(()=>window.__ASHFALL__.island===2&&window.__ASHFALL__.mode==='playing');await page.waitForFunction(()=>window.__ASHFALL__.routeDistance>10);const next=await state(page);expect(next.rescues).toBe(1);expect(next.score).toBeGreaterThanOrEqual(rescued.score);expect(next.position.z).toBeLessThan(30);expect(next.timings.restartMs).toBeLessThan(1000);expect(next.tucking).toBe(true);
}
test('skilled full descent crosses all seven stages and continues through rescue without a menu',async({page})=>{await skilledRescue(page,'full');});
test('skilled Rush retains all seven stages and a reachable rescue jump',async({page})=>{await skilledRescue(page,'rush');});

test('look-back shows the approaching ash without shader or depth errors',async({page})=>{
  await ready(page);await page.locator('#play-button').click();await page.keyboard.down('ArrowUp');await page.waitForTimeout(700);await page.keyboard.down('KeyQ');await page.waitForTimeout(650);await page.screenshot({path:'artifacts/ash-lookback.png'});await page.keyboard.up('KeyQ');await page.getByRole('button',{name:'Pause game'}).click();expect((await state(page)).ashHalfResolution).toBe(true);
});

test('portrait and landscape use real touch events and only local assets',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),page=await context.newPage(),external=[],pageErrors=[];
  page.on('pageerror',e=>pageErrors.push(e.message));page.on('request',r=>{if(r.url().startsWith('http')&&!r.url().startsWith('http://127.0.0.1:5189'))external.push(r.url());});
  await ready(page);await page.screenshot({path:'artifacts/menu-mobile.png'});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('#play-button').click();const button=page.getByRole('button',{name:'Carve left',exact:true}),box=await button.boundingBox(),cdp=await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:box.x+box.width/2,y:box.y+box.height/2}]});await page.waitForTimeout(400);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});expect((await state(page)).position.x).toBeGreaterThan(1);
  const tuck=await page.getByRole('button',{name:'Tuck',exact:true}).boundingBox();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:2,x:tuck.x+tuck.width/2,y:tuck.y+tuck.height/2}]});await page.keyboard.down('Space');await page.waitForTimeout(400);await page.keyboard.up('Space');await page.waitForFunction(()=>!window.__ASHFALL__.grounded&&window.__ASHFALL__.verticalSpeed>1);expect(Math.abs((await state(page)).flip)).toBeLessThan(.01);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.screenshot({path:'artifacts/ride-mobile.png'});await page.setViewportSize({width:320,height:740});const smallJump=await page.getByRole('button',{name:'Jump',exact:true}).boundingBox();expect(smallJump.x+smallJump.width).toBeLessThanOrEqual(320);expect(smallJump.x).toBeGreaterThan(0);
  await page.setViewportSize({width:844,height:390});await page.screenshot({path:'artifacts/ride-landscape.png'});await expect(page.getByRole('button',{name:'Look back',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Jump',exact:true})).toBeVisible();expect(external).toEqual([]);expect(pageErrors).toEqual([]);await context.close();
});

test('gamepad disconnect preserves held keys and Start pauses and resumes',async({page})=>{
  await page.addInitScript(()=>{window.testGamepad={connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))};Object.defineProperty(navigator,'getGamepads',{value:()=>window.testGamepad?[window.testGamepad]:[]});});
  await ready(page);await page.evaluate(()=>window.testGamepad.buttons[0].pressed=true);await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing');await page.evaluate(()=>{window.testGamepad.buttons[0].pressed=false;window.testGamepad.axes[0]=.9;});await page.waitForFunction(()=>window.__ASHFALL__.position.x< -1,null,{timeout:1500});
  await page.evaluate(()=>window.testGamepad.buttons[9].pressed=true);await expect(page.locator('#pause-dialog')).toBeVisible();await page.evaluate(()=>window.testGamepad.buttons[9].pressed=false);await page.waitForTimeout(70);await page.evaluate(()=>window.testGamepad.buttons[9].pressed=true);await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing');await page.evaluate(()=>window.testGamepad.buttons[9].pressed=false);
  await page.keyboard.down('KeyA');await page.evaluate(()=>window.testGamepad=null);const before=(await state(page)).position.x;await page.waitForTimeout(400);expect((await state(page)).position.x).toBeGreaterThan(before);await page.keyboard.up('KeyA');
});

test('cached route changes reuse resources and remain below one second',async({page})=>{
  await ready(page);const times=[];
  for(const route of ['rush','full','rush','full']){await page.locator(`[data-route="${route}"]`).click();await page.waitForFunction(r=>window.__ASHFALL__.route===r&&window.__ASHFALL__.ready,route);const s=await state(page);times.push(s.timings.switchMs);expect(s.timings.switchMs).toBeLessThan(1000);expect(s.queuedChunks).toBeLessThan(10);}
  expect(times.at(-1)).toBeLessThan(300);
});

test('the live scene appears while a slow WebAssembly download is still pending',async({page})=>{
  await page.route('**/*.wasm',async route=>{await new Promise(resolve=>setTimeout(resolve,3000));await route.continue();});
  await page.goto('/');await page.waitForFunction(()=>window.__ASHFALL__&&!window.__ASHFALL__.ready&&window.__ASHFALL__.geometries>20,null,{timeout:2500});
  await expect(page.locator('#play-button')).toBeDisabled();await page.screenshot({path:'artifacts/scene-before-physics.png'});await page.waitForFunction(()=>window.__ASHFALL__.ready,null,{timeout:10000});await expect(page.locator('#play-button')).toBeEnabled();
});
