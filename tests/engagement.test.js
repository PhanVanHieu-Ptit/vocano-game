import test from 'node:test';
import assert from 'node:assert/strict';
import {challengeAt,challengeValue,distancePoints,riderTitle} from '../src/challenges.js';
import {sparkLayout,Sparks} from '../src/sparks.js';
import {sanitizeSave,isLava,groundHeight,WORLD_SCALE} from '../src/core.js';
import {makeCourse} from '../src/course.js';
import * as THREE from 'three';

test('distance scoring preserves earned points when a combo grows or breaks',()=>{
  let score=distancePoints(0,100,1);
  score+=distancePoints(100,110,3);assert.equal(score,130);
  score+=distancePoints(110,120,1);assert.equal(score,140);
  assert.equal(distancePoints(120,100,5),0);
});
test('challenge ladder introduces jumping before collecting and scales after mastery',()=>{
  assert.equal(challengeAt(0).metric,'landings');assert.equal(challengeAt(0).target,1);
  assert.equal(challengeAt(1).metric,'sparks');assert.equal(challengeAt(1).target,5);
  assert.equal(challengeValue(challengeAt(0),{landings:8}),1);
  assert.equal(challengeValue(challengeAt(2),{clean:14.99}),14);
  assert.ok(challengeAt(8).target>challengeAt(0).target);
  assert.equal(challengeAt(15).target,1);
  assert.equal(riderTitle(16),'VOLCANO LEGEND');
});
test('old saves migrate and invalid challenge progress cannot unlock ranks',()=>{
  assert.equal(sanitizeSave({totalDistance:1500}).challenges,0);
  const saved=sanitizeSave({challenges:4,challengeBest:3,attempts:8});
  assert.equal(saved.challenges,4);assert.equal(saved.challengeBest,3);assert.equal(saved.attempts,8);
  for(const invalid of [Infinity,NaN,'8',3.2,-5])assert.equal(sanitizeSave({challenges:invalid}).challenges,0);
});
test('spark trails change sides across runs and stay clear of lava and obstacles on both routes',()=>{
  for(const length of [1100,3600]){
    const {hazards}=makeCourse(length),a=sparkLayout(length,0,hazards),b=sparkLayout(length,1,hazards);
    assert.ok(a.length>=15);assert.notDeepEqual(a,b);
    for(const item of [...a,...b]){
      assert.ok(item.z>0&&item.z<length*WORLD_SCALE-20);
      assert.equal(isLava(item.x,item.z,length),false);
      assert.ok(hazards.every(h=>Math.hypot(h.x-item.x,h.z-item.z)>h.radius+2.5));
    }
  }
});
test('sparks can be collected once per island, cannot be collected from far above, and follow origin shifts',()=>{
  const sparks=new Sparks(new THREE.Scene());sparks.reset(3600,0,makeCourse(3600).hazards);
  const item=sparks.items[0],ground=groundHeight(item.x,item.z,3600);
  assert.equal(sparks.collect(item.x,ground+10,item.z),0);
  assert.equal(sparks.collect(item.x,ground,item.z),1);
  assert.equal(sparks.collect(item.x,ground,item.z),0);
  sparks.update(2,320,300);assert.equal(sparks.root.position.z,-320);
  sparks.reset(3600,0,makeCourse(3600).hazards);assert.equal(sparks.collect(item.x,ground,item.z),1);
});
