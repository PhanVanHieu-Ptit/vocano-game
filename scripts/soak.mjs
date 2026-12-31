import {chromium} from '@playwright/test';
import {TestRider} from './driver.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const seconds=Number(process.argv[2]||600),url=process.argv[3]||'http://127.0.0.1:5189';
await mkdir('artifacts',{recursive:true});const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1920,height:1080}});const errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.addInitScript(()=>{
  window.soakFrames=[];window.soakLong=[];let before;
  requestAnimationFrame(function frame(t){if(before!==undefined)window.soakFrames.push(t-before);before=t;requestAnimationFrame(frame);});
  new PerformanceObserver(list=>window.soakLong.push(...list.getEntries().map(e=>({at:e.startTime,ms:e.duration})))).observe({type:'longtask',buffered:true});
});
await page.goto(url);await page.waitForFunction(()=>window.__ASHFALL__?.ready,null,{timeout:30000});await page.getByRole('button',{name:'Turn sound on'}).click();await page.locator('#play-button').click();
const length=3600,driver=new TestRider(page,length),start=Date.now(),samples=[],failures=[];let lastTime=1e9,lastIsland=-1,lastSample=0,rescues=0,restarts=0,maxDistance=0,totalRescues=0,lastRescues=0;
await driver.reset();
while(Date.now()-start<seconds*1000){
  const s=await page.evaluate(()=>window.__ASHFALL__);if(errors.length)break;maxDistance=Math.max(maxDistance,s.distance);rescues=Math.max(rescues,s.rescues);
  if(s.rescues>lastRescues)totalRescues+=s.rescues-lastRescues;lastRescues=s.rescues;
  if(s.mode==='result'){failures.push({at:(Date.now()-start)/1000,reason:s.reason,distance:s.routeDistance});await page.locator('#retry-button').click();await page.waitForFunction(()=>window.__ASHFALL__.mode==='playing'&&window.__ASHFALL__.routeDistance<30);restarts++;await driver.reset();lastTime=0;continue;}
  if(s.mode==='playing'){
    if(s.routeTime<lastTime||s.island!==lastIsland){await driver.reset();lastIsland=s.island;}
    lastTime=s.routeTime;
    await driver.step(s);
  }
  const elapsed=(Date.now()-start)/1000;
  if(elapsed-lastSample>=15){
    const metrics=await page.evaluate(()=>{const frames=window.soakFrames.splice(0).sort((a,b)=>a-b);return{median:frames[Math.floor(frames.length*.5)],p95:frames[Math.floor(frames.length*.95)],worst:frames.at(-1),heap:performance.memory?.usedJSHeapSize||0,state:window.__ASHFALL__};});
    samples.push({elapsed,...metrics});lastSample=elapsed;console.log(JSON.stringify({elapsed:Math.round(elapsed),rescues,crashes:failures.length,p95:metrics.p95,geometries:metrics.state.geometries,textures:metrics.state.textures,bodies:metrics.state.activeBodies,heapMB:Math.round(metrics.heap/1048576)}));
  }
  await page.waitForTimeout(55);
}
const longTasks=await page.evaluate(()=>window.soakLong);const final=await page.evaluate(()=>window.__ASHFALL__);await writeFile('artifacts/soak-10min.json',JSON.stringify({seconds,elapsed:(Date.now()-start)/1000,rescues,totalRescues,restarts,maxDistance,failures,errors,samples,longTasks,final},null,2));await page.screenshot({path:'artifacts/soak-final.png'});await browser.close();
console.log(JSON.stringify({seconds,rescues,restarts,maxDistance,errors}));if(errors.length||!rescues)process.exitCode=1;
