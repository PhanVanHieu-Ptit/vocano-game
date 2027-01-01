import test from 'node:test';
import assert from 'node:assert/strict';
import {groundHeight,WORLD_SCALE,zoneAt,isLava,lavaLine,lavaWidth,jumpSections,turnSections,racingLine,routeCenter,kickerSections,sanitizeSave,defaultSave,formatTime} from '../src/core.js';
import {makeCourse,hitsHazard} from '../src/course.js';
import {impactResponse,updateBurn,landingQuality,rideGoals,medalFor} from '../src/ride-rules.js';

test('both routes descend continuously to a raised launch lip above the sea',()=>{
  for(const length of [1100,3600]){
    const end=length*WORLD_SCALE;
    assert.ok(groundHeight(0,0,length)>groundHeight(0,end,length));
    assert.ok(groundHeight(0,end,length)>19&&groundHeight(0,end,length)<24);
    for(let z=0;z<end;z+=2){assert.ok(Number.isFinite(groundHeight(30,z,length)));assert.ok(Math.abs(groundHeight(0,z+.001,length)-groundHeight(0,z,length))<.01);}
  }
});
test('seven route stages include the start, each transition and the finish',()=>{
  assert.equal(zoneAt(0,3600),0);assert.equal(zoneAt(3600,3600),6);
  for(let zone=0;zone<7;zone++)assert.equal(zoneAt((zone+.5)/7*1100,1100),zone);
});
test('transverse lava requires a jump while basalt slabs provide a safe landing',()=>{
  for(const length of [1100,3600])for(const section of jumpSections(length)){
    if(section.kind!=='lava')continue;
    assert.equal(isLava(section.x+12,section.z,length),true);
    assert.equal(isLava(section.x,section.z,length),!section.slab);
    assert.equal(isLava(section.x,section.z+section.halfWidth+2,length),false);
  }
});
test('longitudinal lava collision follows its rendered channel',()=>{
  for(const length of [1100,3600])for(let z=0;z<length*WORLD_SCALE;z+=7){
    const x=lavaLine(z,0,length);assert.equal(isLava(x,z,length),true);
    if(!jumpSections(length).some(s=>s.kind==='lava'&&Math.abs(s.z-z)<s.halfWidth))assert.equal(isLava(x-lavaWidth(z,length)-.1,z,length),false);
  }
});
test('the opening and main line stay open while rock clusters retain broad side gaps',()=>{
  for(const length of [1100,3600]){
    const course=makeCourse(length);
    assert.equal(course.hazards.some(h=>h.id==='first-line-block'),false);
    for(const h of course.hazards.filter(h=>h.type==='basalt'||h.type==='tree'))assert.ok(Math.abs(h.x-routeCenter(h.z,length))>6);
    for(const turn of turnSections(length))for(const h of course.hazards.filter(h=>h.id.startsWith('gate-')&&Math.abs(h.z-turn.z)<4))assert.equal(hitsHazard(racingLine(turn.z,length),groundHeight(h.x,h.z,length),turn.z,h,length),false);
    for(const k of kickerSections(length)){assert.equal(isLava(k.x,k.z,length),false);assert.ok(course.hazards.every(h=>Math.abs(h.z-k.z)>4||Math.abs(h.x-k.x)>h.radius+4));}
  }
});
test('obstacles collide with the board footprint but a sufficiently high jump clears them',()=>{
  const h={type:'basalt',x:0,z:100,radius:2,height:3},y=groundHeight(0,100,3600);
  assert.equal(hitsHazard(0,y,97.25,h,3600),true);
  assert.equal(hitsHazard(0,y+4,100,h,3600),false);
  assert.equal(hitsHazard(5,y,100,h,3600),false);
});
test('Rush has a safe approach to its first gap with room for a keyboard correction',()=>{
  const first=turnSections(1100)[0],x=racingLine(first.z,1100);
  for(let z=0;z<=first.z;z+=.5)for(const correction of [-1.2,0,1.2])assert.equal(isLava(x+correction,z,1100),false);
});
test('malformed, locked, and non-finite saved progress are rejected',()=>{
  assert.deepEqual(sanitizeSave(null),defaultSave());
  const clean=sanitizeSave({totalDistance:-20,best:{full:NaN,rush:40},board:4,suit:-1,time:80,sound:'true'});
  assert.equal(clean.totalDistance,0);assert.equal(clean.board,0);assert.equal(clean.suit,0);assert.equal(clean.time,0);assert.equal(clean.best.full,0);assert.equal(clean.best.rush,40);assert.equal(clean.sound,false);
  const unlocked=sanitizeSave({totalDistance:25000,board:4,suit:3,time:2});assert.equal(unlocked.board,4);assert.equal(unlocked.suit,3);assert.equal(unlocked.time,2);
});
test('ride times roll over minutes',()=>{assert.equal(formatTime(59.9),'0:59');assert.equal(formatTime(125),'2:05');});

test('scraped edges are recoverable and only fast frontal Eruption impacts are fatal',()=>{
  for(const speed of [12,24,32])assert.equal(impactResponse({style:'flow',speed,offset:0,radius:3}).fatal,false);
  assert.equal(impactResponse({style:'eruption',speed:28,offset:0,radius:3}).fatal,true);
  assert.equal(impactResponse({style:'eruption',speed:28,offset:2.2,radius:3}).fatal,false);
  assert.equal(impactResponse({style:'eruption',speed:18,offset:0,radius:3}).fatal,false);
});
test('escaping lava cools the board, boost accelerates recovery, sustained exposure still burns',()=>{
  const burned=updateBurn(0,true,.3);assert.ok(burned>.29);
  assert.equal(updateBurn(burned,false,1),0);
  assert.ok(updateBurn(2,false,.2,true)<updateBurn(2,false,.2,false));
  assert.ok(updateBurn(2.99,true,.1)>3);
});
test('landing assistance accepts completed rotations; medal rewards have three distinct goals',()=>{
  assert.equal(landingQuality(Math.PI*2,.1),'perfect');assert.equal(landingQuality(.9,0),'clean');assert.equal(landingQuality(Math.PI,0),'sketchy');
  const goals=rideGoals();assert.equal(medalFor(goals),'EXPLORER');goals[0].done=true;assert.equal(medalFor(goals),'BRONZE');goals.forEach(g=>g.done=true);assert.equal(medalFor(goals),'GOLD');
  const saved=sanitizeSave({records:{flow:{full:12},eruption:{full:37}},medals:{full:999,rush:-1}});assert.equal(saved.records.flow.full,12);assert.equal(saved.records.eruption.full,37);assert.equal(saved.medals.full,3);assert.equal(saved.medals.rush,0);
});
