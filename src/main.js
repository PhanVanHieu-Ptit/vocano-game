import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { World } from './world.js';
import { Rider } from './rider.js';
import { Physics } from './physics.js';
import { Input } from './input.js';
import { AudioWorld } from './audio.js';
import { WORLD_SCALE,ROUTES,ZONES,BOARDS,SUITS,TIMES,clamp,damp,groundHeight,lavaLine,lavaWidth,isLava,zoneAt,loadSave,writeSave,formatDistance,formatTime } from './core.js';

const $=id=>document.getElementById(id);
const app=$('app'),save=loadSave(),input=new Input(),sound=new AudioWorld();
let renderer,world,rider,physics,composer,camera,scene;
let mode='loading',route='full',ready=false,accumulator=0,lastTime=0,worldTime=0,currentZone=-1,messageUntil=0,trickUntil=0,lastSaved=0,runSaved=0,wasHelpPaused=false,island=1;
let stats={};
const position=new THREE.Vector3(),previous=new THREE.Vector3(),renderPosition=new THREE.Vector3(),cameraTarget=new THREE.Vector3(),lookTarget=new THREE.Vector3(),smoothLook=new THREE.Vector3();
let speed=10,steer=0,grounded=true,charge=0,heat=.45,ashZ=-65,engulfed=0,burn=0,spin=0,flip=0,airSpin=0,airFlip=0,airTime=0,finalJump=false,velocity={x:0,y:0,z:0};
const nearMisses=new Set();let lastGrind=0;

async function init(){
  try{
    renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setSize(innerWidth,innerHeight);renderer.setClearColor(0x35353c);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
    scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.1,9000);
    world=new World(scene);world.build(ROUTES[route].length);world.setTime(save.time);rider=new Rider(scene);rider.equip(save);
    composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.28,.55,1.15);composer.addPass(bloom);composer.addPass(new OutputPass());
    resetState();camera.position.set(5,position.y+3.2,-8);smoothLook.set(0,position.y-.6,10);camera.lookAt(smoothLook);mode='menu';
    renderer.setAnimationLoop(frame);
    physics=await new Physics().init();physics.build(world);ready=true;$('play-button').disabled=false;$('play-label').textContent='Drop in';
    if(save.sound)updateSoundButton();
    window.addEventListener('resize',resize);window.addEventListener('pagehide',persistRun);
  }catch(error){console.error(error);$('loading-error').classList.remove('hidden');$('loading-error').textContent='The mountain couldn’t load. This game needs WebGL 2 and WebAssembly. Try a recent Chrome, Safari, Firefox, or Edge, then reload.';$('play-label').textContent='Reload to try again';$('play-button').disabled=false;$('play-button').onclick=()=>location.reload();}
}
function resetState(){
  speed=10;steer=0;grounded=true;charge=0;heat=.45;ashZ=-65;engulfed=0;burn=0;spin=0;flip=0;airSpin=0;airFlip=0;airTime=0;finalJump=false;island=1;currentZone=-1;accumulator=0;runSaved=0;lastSaved=0;lastGrind=0;nearMisses.clear();
  stats={distance:0,elapsed:0,trickPoints:0,score:0,rescues:0};position.set(0,groundHeight(0,0,ROUTES[route].length),0);previous.copy(position);renderPosition.copy(position);world.resetEffects();if(physics?.body)physics.reset(ROUTES[route].length);input.clear();
  $('ride-message').textContent='';$('trick-message').textContent='';$('first-hint').style.opacity='1';app.classList.remove('burning','ash-danger');
}
function start(){
  if(!ready)return;closeDialogs();persistRun();resetState();mode='playing';app.classList.add('riding');$('menu').classList.add('hidden');$('hud').classList.remove('hidden');$('touch-controls').classList.remove('hidden');$('pause-button').classList.remove('hidden');
  camera.position.set(0,position.y+3.1,-6);smoothLook.set(0,position.y+.5,9);camera.lookAt(smoothLook);
  if(save.sound)sound.enable(true);announce('Find your line.',2.8);
}
function showMenu(){persistRun();closeDialogs();mode='menu';resetState();app.classList.remove('riding');$('menu').classList.remove('hidden');$('hud').classList.add('hidden');$('touch-controls').classList.add('hidden');$('pause-button').classList.add('hidden');updateBest();}
function pause(){if(mode!=='playing')return;mode='paused';input.clear();$('pause-dialog').showModal();}
function resume(){closeDialogs();mode='playing';input.clear();accumulator=0;}
function closeDialogs(){document.querySelectorAll('dialog[open]').forEach(d=>d.close());}
function persistRun(){if(!stats.distance)return;const newDistance=Math.max(0,stats.distance-runSaved);save.totalDistance+=newDistance;runSaved=stats.distance;save.best[route]=Math.max(save.best[route],Math.round(stats.score));writeSave(save);}
function finish(reason,success=false){
  if(mode!=='playing')return;mode='result';persistRun();input.clear();app.classList.remove('burning','ash-danger');
  $('result-eyebrow').textContent=success?'THE CABLE CATCHES. YOU MADE IT.':'THE MOUNTAIN WINS. THIS TIME.';
  $('result-title').innerHTML=success?'The sea is<br/><em>yours.</em>':'Dust yourself <em>off.</em>';
  $('result-description').textContent=reason;$('result-distance').textContent=formatDistance(stats.distance);$('result-score').textContent=formatDistance(stats.score);$('result-time').textContent=formatTime(stats.elapsed);
  $('retry-button').firstElementChild.textContent=success?'Ride the next island':'One more run';$('result-dialog').showModal();
}
function announce(text,seconds=2.8){$('ride-message').textContent=text;messageUntil=worldTime+seconds;$('ride-message').style.opacity='1';}
function trick(text,points=0){$('trick-message').textContent=text+(points?'\n+'+formatDistance(points):'');trickUntil=worldTime+2.3;if(points)stats.trickPoints+=points;}

function fixedStep(dt){
  const length=ROUTES[route].length,end=length*WORLD_SCALE;
  previous.copy(position);stats.elapsed+=dt;steer=damp(steer,input.steer,9,dt);
  const boosting=input.boost&&heat>.015;
  if(boosting)speed=damp(speed,37,8,dt);
  const acceleration=6.7-speed*speed*.0105-Math.abs(steer)*1.5-(input.brake?13:0)+(input.crouch?3.9:0)+(boosting?15:0);
  speed=clamp(speed+acceleration*dt,4,boosting?43:input.crouch?32:29);
  if(boosting)heat=Math.max(0,heat-dt*.27);
  const globalZ=position.z+world.origin,ground=groundHeight(position.x,globalZ,length);
  grounded=!finalJump&&position.y-ground<.19&&velocity.y<1;
  if(input.jump&&grounded)charge=Math.min(1,charge+dt*1.5);
  let vy=velocity.y;
  const vx=-steer*(5.3+speed*.22)*(input.brake?.7:1);
  if(grounded){const nextY=groundHeight(position.x+vx*.025,globalZ+speed*.025,length);vy=(nextY-ground)/.025-.45;}
  if(input.jumpReleased&&grounded){vy=5.2+charge*7.2;charge=0;grounded=false;airSpin=0;airFlip=0;airTime=0;sound.impact(.13);}
  if(!input.jump&&!input.jumpReleased)charge=0;
  if(!grounded){airTime+=dt;if(input.steer){spin+=input.steer*dt*4.6;airSpin+=Math.abs(input.steer)*dt*4.6;}if(input.flip){flip+=input.flip*dt*4.2;airFlip+=Math.abs(input.flip)*dt*4.2;}}
  else if(airTime>.12){const turns=Math.floor((airSpin+.4)/(Math.PI*2)),flips=Math.floor((airFlip+.4)/(Math.PI*2));const points=turns*450+flips*650+(input.grab?200:0)+Math.round(airTime*45);trick([turns?`${turns*360}° SPIN`:'',flips?'BACKFLIP':'',input.grab?'ASH GRAB':''].filter(Boolean).join(' + ')||'CLEAN LANDING',points);rider.squash=1;sound.impact(Math.min(1,airTime*.4));airTime=0;airSpin=0;airFlip=0;}
  if(grounded){spin=damp(spin,Math.round(spin/(Math.PI*2))*Math.PI*2,14,dt);flip=damp(flip,Math.round(flip/(Math.PI*2))*Math.PI*2,14,dt);}
  if(globalZ>=end-1&&!finalJump){finalJump=true;vy=Math.max(5,vy);grounded=false;announce('One last leap.',2);}
  physics.setVelocity(vx,vy,speed);physics.step(dt);velocity=physics.read(position);
  stats.distance=clamp((position.z+world.origin)/WORLD_SCALE,0,length);
  stats.score=stats.distance+stats.trickPoints;
  // The ash front advances independently. Tucking or heat keeps you ahead.
  ashZ+=(24+Math.min(3.3,stats.elapsed*.035))*dt;
  const gap=position.z+world.origin-ashZ;
  if(gap<0)engulfed+=dt;else engulfed=Math.max(0,engulfed-dt*2);
  if(engulfed>2){finish('The ash caught your line. Tuck early, and save a little heat for the escape.');return;}
  if(Math.abs(position.x)>79){finish('You rode beyond the ridge. Keep your line between the basalt shoulders.');return;}
  const z=position.z+world.origin;
  if(grounded&&isLava(position.x,z,length)){burn+=dt;heat=Math.min(1,heat+dt*.2);}else burn=Math.max(0,burn-dt*.8);
  if(burn>3){finish('Three seconds on lava was all the board could take. Jump the glowing cracks.');return;}
  const nearLava=[0,1].some(l=>Math.abs(position.x-lavaLine(z,l))<lavaWidth(z,length,l)+3);
  if(nearLava&&grounded)heat=Math.min(1,heat+dt*.18);
  if(grounded)for(let i=0;i<world.hazards.length;i++){
    const h=world.hazards[i];if(Math.abs(h.z-z)>6)continue;const dist=Math.hypot(h.x-position.x,h.z-z);
    if(dist<h.radius+.17){sound.impact(1);finish(`A ${h.type==='house'?'village wall':h.type} ended this line. Carve around it, or jump clear.`);return;}
    if(dist<h.radius+2.3&&!nearMisses.has(i)){nearMisses.add(i);trick('CLOSE CALL',125);heat=Math.min(1,heat+.04);}
  }
  for(const rail of world.rails)if(grounded&&Math.abs(position.x-rail.x)<.7&&z>rail.start&&z<rail.end){heat=Math.min(1,heat+dt*.3);stats.trickPoints+=dt*55;if(worldTime-lastGrind>1){trick('STEEL GRIND');lastGrind=worldTime;}}
  for(const bomb of world.bombs)if(bomb.hit&&grounded&&Math.hypot(bomb.x-position.x,bomb.z-z)<2){sound.impact(1);finish('A lava bomb found your line. Watch the orange circles before they land.');return;}
  if(finalJump){
    const deckStart=end+16,deckEnd=end+60;
    if(position.y<=4&&z>deckStart&&z<deckEnd&&Math.abs(position.x)<11.5){position.y=3.9;physics.pos.Set(position.x,4.28,position.z);physics.bi.SetPosition(physics.body.GetID(),physics.pos,physics.J.EActivation_Activate);stats.distance=length;stats.score=length+stats.trickPoints+1500;stats.rescues++;sound.impact(.8);finish('You outran the eruption. A new island is waiting beyond the bay.',true);return;}
    if(position.y<-4||z>deckEnd+15){finish('The ship was so close. Carry more speed to the edge, and aim for the centre of the deck.');return;}
  }
  const nextZone=zoneAt(stats.distance,length);if(nextZone!==currentZone){currentZone=nextZone;$('zone-label').textContent=ZONES[nextZone];if(nextZone>0)announce(['','The mountain is coming apart.','Keep off the fire.','Even the forest is running.','Follow the blue.','Nobody stayed behind.','The sea is waiting.'][nextZone],3);}
  if(stats.elapsed-lastSaved>5){persistRun();lastSaved=stats.elapsed;}
  // Shift both draw and collision coordinates together every kilometre.
  if(z-world.origin>1000*WORLD_SCALE&&!finalJump){const amount=1000*WORLD_SCALE;physics.shiftOrigin(amount);world.shiftOrigin(amount);position.z-=amount;previous.z-=amount;renderPosition.z-=amount;camera.position.z-=amount;smoothLook.z-=amount;}
}
function updateHUD(){
  $('distance').textContent=formatDistance(stats.distance);$('progress-fill').style.width=`${clamp(stats.distance/ROUTES[route].length,0,1)*100}%`;$('boost-fill').style.width=`${heat*100}%`;
  const gap=(position.z+world.origin-ashZ)/WORLD_SCALE,danger=gap<130||burn>.3;$('danger').classList.toggle('hidden',!danger);
  $('danger-text').textContent=burn>.3?`BOARD OVERHEATING · ${Math.max(0,3-burn).toFixed(1)}s TO GET CLEAR`:engulfed>0?'YOU’RE IN THE ASH · BOOST NOW':`ASH ${Math.max(0,Math.round(gap))} m BEHIND · TUCK OR BOOST`;
  app.classList.toggle('ash-danger',engulfed>0);app.classList.toggle('burning',burn>.3);$('first-hint').style.opacity=stats.elapsed>8?'0':'1';
}
function frame(now){
  const dt=Math.min((now-lastTime)/1000||0,.05);lastTime=now;const playing=mode==='playing',paused=mode==='paused';if(!paused)worldTime+=dt;
  input.update();if(input.pausePressed&&playing)pause();else if(input.pausePressed&&mode==='paused'&&$('pause-dialog').open)resume();
  if(input.padStart&&mode==='menu'&&ready&&!document.querySelector('dialog[open]'))start();
  if(playing){accumulator+=dt;while(accumulator>=1/60&&mode==='playing'){fixedStep(1/60);accumulator-=1/60;}renderPosition.lerpVectors(previous,position,clamp(accumulator*60,0,1));if(grounded)world.emitDust(renderPosition,steer,speed);updateHUD();}
  else renderPosition.copy(position);
  const menu=mode==='menu'||mode==='loading',ground=groundHeight(position.x,position.z+world.origin,ROUTES[route].length);
  rider.update(paused?0:dt,{position:renderPosition,steer:menu?Math.sin(worldTime*.25)*.12:steer,speed:menu?0:speed,crouch:playing&&(input.crouch||charge>.1),grounded:menu||grounded,ground,spin,flip,grab:!grounded&&input.grab,lookBack:playing&&((stats.elapsed>13&&stats.elapsed<15)||(stats.elapsed>37&&stats.elapsed<39))},worldTime);
  if(menu){
    const mobile=innerWidth<700;
    cameraTarget.set((mobile?2:5)+Math.sin(worldTime*.09)*.3,position.y+(mobile?3.8:3.2),mobile?-10:-8);
    lookTarget.set(mobile?-1.4:0,position.y-.6,10);
  }else{
    const final=finalJump?1:0,back=5+speed*.035;
    cameraTarget.set(position.x+steer*.7,Math.max(renderPosition.y+2.7,ground+3)-final*.2,renderPosition.z-back);
    lookTarget.set(position.x-steer*1.6,renderPosition.y+.6-final*1.5,renderPosition.z+6+speed*.09);
  }
  camera.position.lerp(cameraTarget,1-Math.exp(-dt*(menu?1.4:4.4)));smoothLook.lerp(lookTarget,1-Math.exp(-dt*5));camera.lookAt(smoothLook);if(playing)camera.rotateZ(-steer*.025);
  const targetFov=menu?58:58+speed*.23+(input.boost&&heat>.02?5:0);camera.fov=damp(camera.fov,targetFov,3,dt);camera.updateProjectionMatrix();
  if(!paused)world.update(worldTime,dt,renderPosition,ashZ,camera,playing);
  if(worldTime>messageUntil)$('ride-message').style.opacity='0';if(worldTime>trickUntil)$('trick-message').textContent='';
  sound.update(playing?speed:0,(position.z+world.origin-ashZ)/WORLD_SCALE,worldTime,playing,finalJump);composer.render();
  // Read-only telemetry for performance measurement and reproducible integration checks.
  window.__ASHFALL__={ready,mode,route,zone:currentZone,distance:stats.distance,score:stats.score,elapsed:stats.elapsed,position:{x:position.x,y:position.y,z:position.z+world.origin},grounded,heat,ashGap:(position.z+world.origin-ashZ)/WORLD_SCALE,burn,finalJump,island,physics:'Jolt',fixedHz:60,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,drawCalls:renderer.info.render.calls};
}
function resize(){if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setSize(innerWidth,innerHeight);composer.setPixelRatio(Math.min(devicePixelRatio,1.65));composer.setSize(innerWidth,innerHeight);}
function updateBest(){$('best-score').textContent=save.best[route]?formatDistance(save.best[route]):'—';}
function updateSoundButton(){$('sound-toggle').classList.toggle('sound-on',save.sound);$('sound-toggle').setAttribute('aria-label',save.sound?'Turn sound off':'Turn sound on');}
function renderGear(){
  $('gear-distance').textContent=`${formatDistance(save.totalDistance)} m ridden. Every metre takes you further.`;
  for(const [id,choices,key] of [['board-options',BOARDS,'board'],['suit-options',SUITS,'suit'],['time-options',TIMES,'time']]){
    const container=$(id);container.replaceChildren();choices.forEach((item,index)=>{
      const unlocked=save.totalDistance>=item.unlock,button=document.createElement('button');button.disabled=!unlocked;button.className=key==='board'?'gear-option':key==='suit'?'swatch':'time-option';button.classList.toggle('active',save[key]===index);button.setAttribute('aria-pressed',String(save[key]===index));button.setAttribute('aria-label',`${item.name}${unlocked?'':` · unlock at ${formatDistance(item.unlock)} metres`}`);
      if(key==='board')button.innerHTML=`<span class="board-mini" style="background:${item.color}"></span>${item.name}<small>${unlocked?'READY':formatDistance(item.unlock)+' m'}</small>`;
      else if(key==='suit'){button.style.setProperty('--swatch',item.color);button.title=`${item.name}${unlocked?'':` · ${formatDistance(item.unlock)} m`}`;}
      else button.innerHTML=`${item.name}<small>${unlocked?'UNLOCKED':formatDistance(item.unlock)+' m'}</small>`;
      button.addEventListener('click',()=>{save[key]=index;writeSave(save);rider.equip(save);world.setTime(save.time);renderGear();});container.append(button);
    });
  }
}
$('play-button').addEventListener('click',start);$('pause-button').addEventListener('click',pause);$('resume-button').addEventListener('click',resume);$('restart-button').addEventListener('click',start);$('quit-button').addEventListener('click',showMenu);$('result-menu-button').addEventListener('click',showMenu);
$('retry-button').addEventListener('click',()=>{const continuation=stats.rescues>0,oldScore=stats.score,oldIsland=island;start();if(continuation){island=oldIsland+1;stats.trickPoints=oldScore;announce('Another island. Another line.',3);}});
$('sound-toggle').addEventListener('click',()=>{save.sound=!save.sound;writeSave(save);updateSoundButton();sound.enable(save.sound);});
$('gear-button').addEventListener('click',()=>{renderGear();$('gear-dialog').showModal();});
$('help-button').addEventListener('click',()=>{wasHelpPaused=mode==='playing';if(wasHelpPaused){mode='paused';input.clear();}$('help-dialog').showModal();});
function closeHelp(){$('help-dialog').close();if(wasHelpPaused){mode='playing';input.clear();wasHelpPaused=false;}}
$('help-dialog').querySelector('.close-dialog').addEventListener('click',closeHelp);document.querySelector('.close-help').addEventListener('click',closeHelp);$('gear-dialog').querySelector('.close-dialog').addEventListener('click',()=>$('gear-dialog').close());
$('help-dialog').addEventListener('cancel',e=>{e.preventDefault();closeHelp();});$('pause-dialog').addEventListener('cancel',e=>{e.preventDefault();resume();});$('result-dialog').addEventListener('cancel',e=>{e.preventDefault();showMenu();});
document.querySelectorAll('[data-route]').forEach(button=>button.addEventListener('click',()=>{
  if(!ready||route===button.dataset.route)return;const oldY=position.y;route=button.dataset.route;world.build(ROUTES[route].length);physics.build(world);resetState();camera.position.y+=position.y-oldY;smoothLook.y+=position.y-oldY;world.setTime(save.time);document.querySelectorAll('[data-route]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});updateBest();
}));
window.addEventListener('keydown',e=>{if(e.repeat)return;if((e.code==='Escape'||e.code==='KeyP')&&mode==='playing'){e.preventDefault();pause();}else if(e.code==='KeyP'&&mode==='paused'&&$('pause-dialog').open)resume();else if(e.code==='KeyR'&&mode==='playing')start();});
window.addEventListener('blur',()=>{if(mode==='playing')pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing')pause();});
updateBest();updateSoundButton();init();
