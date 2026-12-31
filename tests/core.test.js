import test from 'node:test';
import assert from 'node:assert/strict';
import {groundHeight,WORLD_SCALE,zoneAt,isLava,lavaLine,lavaWidth,jumpSections,turnSections,racingLine,sanitizeSave,defaultSave,formatTime} from '../src/core.js';
import {makeCourse,hitsHazard} from '../src/course.js';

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
test('holding straight encounters a real obstacle; each rock garden retains a clear gap',()=>{
  for(const length of [1100,3600]){
    const course=makeCourse(length),first=course.hazards.find(h=>h.id==='first-line-block');
    assert.equal(hitsHazard(0,groundHeight(0,first.z,length),first.z,first,length),true);
    for(const turn of turnSections(length))for(const h of course.hazards.filter(h=>h.id.startsWith('gate-')&&Math.abs(h.z-turn.z)<4))assert.equal(hitsHazard(racingLine(turn.z,length),groundHeight(h.x,h.z,length),turn.z,h,length),false);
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
