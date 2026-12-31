import {chromium} from '@playwright/test';
import {TestRider} from './driver.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const route=process.argv[2]||'full',label=process.argv[3]||'skilled';
const length=route==='rush'?1100:3600;
await mkdir('artifacts',{recursive:true});const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1600,height:1000}});const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.stack);});page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('CONSOLE',m.text().slice(0,2500));}});
await page.goto('http://127.0.0.1:5189');await page.waitForFunction(()=>window.__ASHFALL__?.ready,null,{timeout:30000});
if(route==='rush'){await page.locator('[data-route="rush"]').click();await page.waitForFunction(()=>window.__ASHFALL__.route==='rush'&&window.__ASHFALL__.ready);}
await page.screenshot({path:`artifacts/${label}-menu.png`});await page.locator('#play-button').click();await page.keyboard.down('ArrowUp');
const driver=new TestRider(page,length);await driver.reset();let lastZone=-1;const states=[],shots=[];let final;
const until=Date.now()+110000;
while(Date.now()<until){
  const s=await page.evaluate(()=>window.__ASHFALL__);final=s;
  if(errors.length)break;
  if(s.zone!==lastZone&&s.mode==='playing'){console.log('ZONE',s.zone,'dist',Math.round(s.routeDistance),'x',s.position.x.toFixed(1),'gap',Math.round(s.ashGap));lastZone=s.zone;shots.push(page.screenshot({path:`artifacts/${label}-stage-${s.zone+1}.png`}));}
  if(s.mode==='result'||s.mode==='falling'){await page.waitForFunction(()=>window.__ASHFALL__.mode==='result',null,{timeout:5000});console.log('FAILED',s,await page.locator('#result-description').textContent());break;}
  if(s.mode==='rescue'||s.rescues>0){console.log('RESCUED',s);await page.screenshot({path:`artifacts/${label}-rescue.png`});await page.waitForFunction(()=>window.__ASHFALL__.island>1,null,{timeout:10000});console.log('CONTINUED',await page.evaluate(()=>window.__ASHFALL__));break;}
  await driver.step(s);
  states.push(s);await page.waitForTimeout(55);
}
await Promise.all(shots);await page.screenshot({path:`artifacts/${label}-final.png`});await writeFile(`artifacts/${label}-states.json`,JSON.stringify({states,final,errors},null,2));await browser.close();
if(errors.length||!final?.rescues&&final?.mode!=='rescue')process.exitCode=1;
