import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
await mkdir('artifacts',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto(process.argv[2]||'http://127.0.0.1:5189');
await page.waitForFunction(()=>window.__ASHFALL__?.ready,null,{timeout:20000});
console.log('STATE',await page.evaluate(()=>window.__ASHFALL__));
await page.screenshot({path:'artifacts/menu-desktop.png'});
if(await page.locator('#play-button').isEnabled()){
  await page.getByRole('button',{name:'Turn sound on'}).click();await page.waitForFunction(()=>window.__ASHFALL__.musicReady,null,{timeout:10000});
  await page.locator('#play-button').click();await page.keyboard.down('ArrowUp');await page.waitForTimeout(3500);
  console.log('RIDE',await page.evaluate(()=>window.__ASHFALL__));await page.screenshot({path:'artifacts/ride-desktop.png'});
  assert.ok((await page.evaluate(()=>window.__ASHFALL__)).distance>100);
}
await browser.close();
assert.deepEqual(errors,[]);
