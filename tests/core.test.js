import test from 'node:test';
import assert from 'node:assert/strict';
import {groundHeight,WORLD_SCALE,zoneAt,isLava,lavaLine,lavaWidth,sanitizeSave,defaultSave,formatTime} from '../src/core.js';

test('both routes descend continuously to the same rescue altitude',()=>{
  for(const length of [1100,3600]){
    const end=length*WORLD_SCALE;
    assert.ok(groundHeight(0,0,length)>groundHeight(0,end,length));
    assert.ok(Math.abs(groundHeight(0,end,length)-18)<3);
    for(let z=0;z<end;z+=2){assert.ok(Number.isFinite(groundHeight(30,z,length)));assert.ok(Math.abs(groundHeight(0,z+.001,length)-groundHeight(0,z,length))<.01);}
  }
});
test('seven route stages include the start, each transition and the finish',()=>{
  assert.equal(zoneAt(0,3600),0);assert.equal(zoneAt(3600,3600),6);
  for(let zone=0;zone<7;zone++)assert.equal(zoneAt((zone+.5)/7*1100,1100),zone);
});
test('lava collision matches the visible channel and safe middle line',()=>{
  for(let z=0;z<1100*WORLD_SCALE;z+=3){
    assert.equal(isLava(lavaLine(z),z,1100),true);
    assert.equal(isLava(0,z,1100),false);
    assert.equal(isLava(lavaLine(z)+lavaWidth(z,1100)+.01,z,1100),false);
  }
});
test('malformed, locked, and non-finite saved progress are rejected',()=>{
  assert.deepEqual(sanitizeSave(null),defaultSave());
  const clean=sanitizeSave({totalDistance:-20,best:{full:NaN,rush:40},board:4,suit:-1,time:80,sound:'true'});
  assert.equal(clean.totalDistance,0);assert.equal(clean.board,0);assert.equal(clean.suit,0);assert.equal(clean.time,0);assert.equal(clean.best.full,0);assert.equal(clean.best.rush,40);assert.equal(clean.sound,false);
  const unlocked=sanitizeSave({totalDistance:25000,board:4,suit:3,time:2});assert.equal(unlocked.board,4);assert.equal(unlocked.suit,3);assert.equal(unlocked.time,2);
});
test('ride times roll over minutes',()=>{assert.equal(formatTime(59.9),'0:59');assert.equal(formatTime(125),'2:05');});
