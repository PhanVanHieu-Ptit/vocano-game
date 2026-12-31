import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto('http://127.0.0.1:5189');await page.waitForFunction(()=>window.__ASHFALL__?.ready);await page.locator('#play-button').click();
for(let i=0;i<4;i++){
  await page.keyboard.down('ArrowUp');await page.waitForFunction(()=>window.__ASHFALL__.mode==='falling',null,{timeout:15000});await page.keyboard.up('ArrowUp');
  if(i%2){await page.waitForFunction(()=>window.__ASHFALL__.mode==='result');await page.locator('#retry-button').click();}else await page.keyboard.press('KeyR');
  await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing'&&window.__ASHFALL__.routeDistance<30);const s=await page.evaluate(()=>window.__ASHFALL__);assert.ok(s.timings.restartMs<1000);console.log('restart',i+1,s.timings.restartMs,'ms','geometries',s.geometries);assert.deepEqual(errors,[]);
}
await browser.close();assert.deepEqual(errors,[]);
