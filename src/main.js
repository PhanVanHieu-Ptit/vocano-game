import './style.css';
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {World} from './world.js';
import {Rider} from './rider.js';
import {AshPass} from './ash-pass.js';
import {Input} from './input.js';
import {AudioWorld} from './audio.js';
import {hitsHazard} from './course.js';
import {Sparks} from './sparks.js';
import {challengeAt,challengeValue,riderTitle,distancePoints} from './challenges.js';
import {STYLES,impactResponse,landingQuality,updateBurn,rideGoals,medalFor} from './ride-rules.js';
import {WORLD_SCALE,ROUTES,ZONES,BOARDS,SUITS,TIMES,clamp,damp,smooth,groundHeight,lavaLine,lavaWidth,isLava,zoneAt,routeCenter,racingLine,loadSave,writeSave,formatDistance,formatTime} from './core.js';

const $=id=>document.getElementById(id),save=loadSave(),input=new Input(),sound=new AudioWorld(),app=$('app');
const loadStart=performance.now(),physicsPromise=import('./physics.js').then(async({Physics})=>new Physics().init());
const position=new THREE.Vector3(),previous=new THREE.Vector3(),renderPosition=new THREE.Vector3(),cameraTarget=new THREE.Vector3(),lookTarget=new THREE.Vector3(),smoothLook=new THREE.Vector3(),cameraAnchor=new THREE.Vector3(),cameraDelta=new THREE.Vector3();
const impactOffset=new THREE.Vector3();
let renderer,composer,camera,scene,world,rider,physics,bloom,ashPass,ready=false,route='full',mode='loading',stats={};
let speed=9,steer=0,grounded=true,charge=0,heat=.35,ashZ=-48,engulfed=0,burn=0,spin=0,flip=0,airSpin=0,airFlip=0,airTime=0,jumpGrace=0,queuedJumpUntil=0,finalJump=false,pitch=.26,bank=0,velocity={x:0,y:0,z:0};
let worldTime=0,lastTime=0,accumulator=0,currentZone=-1,messageUntil=0,trickUntil=0,runSaved=0,lastSaved=0,lastGrind=0,wasHelpPaused=false,island=1,fallTimer=0,fallReason='',rescueTimer=0,fadeUntil=0,thunderCooldown=0;
let hudDistance=-1,hudUpdate=0,pixelRatio=1,qualityWindow=0,qualityFrames=0,qualitySum=0,lastCpu=0;
let rideStyle='flow',impactCooldown=0,cleanTime=0,checkpoint=null,goals=rideGoals(),landings=0,styleEarned=0,scrapes=0,checkpointZone=-1,shake=0;
let sparks,challenge=challengeAt(save.challenges),challengeDone=false,sparkCount=0,bestClean=0,runBest=0,runStartDistance=save.totalDistance,recordBeaten=false;
const usedKickers=new Set();
const nearMisses=new Set(),timings={readyMs:0,restartMs:0,switchMs:0},frameSamples=new Float32Array(300);let sampleIndex=0;

async function init(){
  try{
    renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:true,powerPreference:'high-performance'});
    pixelRatio=Math.min(devicePixelRatio,innerWidth<700?1.2:1.35);renderer.setPixelRatio(pixelRatio);renderer.setSize(innerWidth,innerHeight);
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.info.autoReset=false;
    scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(60,innerWidth/innerHeight,.1,8500);
    world=new World(scene);sparks=new Sparks(scene);world.build(ROUTES[route].length);world.prime();world.setTime(save.time);rider=new Rider(scene);rider.equip(save);
    const target=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(innerWidth,innerHeight,THREE.UnsignedIntType)});
    composer=new EffectComposer(renderer,target);composer.addPass(new RenderPass(scene,camera));ashPass=new AshPass(camera,world);composer.addPass(ashPass);bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.24,.45,1.1);composer.addPass(bloom);composer.addPass(new OutputPass());composer.setSize(innerWidth,innerHeight);
    resetState();menuCamera(true);mode='menu';$('play-label').textContent='Preparing the mountain';
    const warmup=(async()=>{
      renderer.setRenderTarget(composer.readBuffer);await renderer.compileAsync(scene,camera);
      const warmScene=new THREE.Scene(),warmGeo=new THREE.PlaneGeometry(2,2);
      for(const mat of [ashPass.material,ashPass.composite,bloom.materialHighPassFilter,...bloom.separableBlurMaterials,bloom.compositeMaterial,bloom.blendMaterial,world.materials.tube])if(mat)warmScene.add(new THREE.Mesh(warmGeo,mat));
      await renderer.compileAsync(warmScene,camera,scene);warmGeo.dispose();renderer.setRenderTarget(null);renderer.setAnimationLoop(frame);
    })();
    physics=await physicsPromise;physics.build(world);await warmup;
    ready=true;timings.readyMs=performance.now()-loadStart;$('play-button').disabled=false;$('play-label').textContent='Drop in';
    window.addEventListener('resize',resize);window.addEventListener('pagehide',persistRun);
  }catch(error){console.error(error);$('loading-error').classList.remove('hidden');$('loading-error').textContent='The mountain could not load. Please reload in a browser with WebGL 2 and WebAssembly.';$('play-label').textContent='Reload to try again';$('play-button').disabled=false;$('play-button').onclick=()=>location.reload();}
}
function resetState(continuation=false){
  const old=stats,oldIsland=island;speed=12;steer=0;grounded=true;charge=0;heat=.55;ashZ=-STYLES[rideStyle].ashStart;engulfed=0;burn=0;spin=flip=airSpin=airFlip=airTime=jumpGrace=0;finalJump=false;pitch=.26;bank=0;velocity={x:0,y:0,z:0};currentZone=-1;accumulator=0;lastSaved=0;lastGrind=0;hudDistance=-1;hudUpdate=0;nearMisses.clear();
  impactCooldown=0;cleanTime=0;goals=rideGoals();landings=styleEarned=scrapes=0;checkpointZone=-1;checkpoint=null;shake=0;usedKickers.clear();impactOffset.set(0,0,0);
  queuedJumpUntil=0;island=continuation?oldIsland+1:1;
  if(!continuation){sparkCount=0;bestClean=0;challenge=challengeAt(save.challenges);challengeDone=false;}
  sparks?.reset(ROUTES[route].length,save.attempts+island,world.course.hazards);
  stats={distance:continuation?old.distance:0,routeDistance:0,elapsed:continuation?old.elapsed:0,routeTime:0,trickPoints:0,score:continuation?old.score:0,baseScore:continuation?old.score:0,baseDistance:continuation?old.distance:0,multiplier:1,rescues:continuation?old.rescues:0};
  if(!continuation)runSaved=0;world.resetEffects();world.ensure(0);physics?.reset(ROUTES[route].length);physics?.sync(world,0);rider?.reset();rider?.equip(save);
  position.set(0,groundHeight(0,0,ROUTES[route].length),0);previous.copy(position);renderPosition.copy(position);cameraAnchor.copy(position);if(!continuation)input.clear();
  $('ride-message').textContent='';$('trick-message').textContent='';$('first-hint').style.opacity='1';app.classList.remove('burning','ash-danger');
}
function followCamera(){camera.position.set(position.x,position.y+2.65,position.z-5.5);smoothLook.set(position.x,position.y+.6,position.z+9);camera.lookAt(smoothLook);}
function menuCamera(snap=false){
  const mobile=innerWidth<700;cameraTarget.set(mobile?3.3:5.4,position.y+3.4,mobile?-9.7:-8.5);cameraTarget.y=Math.max(cameraTarget.y,groundHeight(cameraTarget.x,cameraTarget.z,world.length)+.9);lookTarget.set(mobile?-1.1:0,position.y-.5,10);
  if(snap){camera.position.copy(cameraTarget);smoothLook.copy(lookTarget);camera.lookAt(smoothLook);}
}
function start(continuation=false){
  if(!ready)return;const t=performance.now();closeDialogs();if(!continuation){persistRun();save.attempts++;runBest=save.records[rideStyle][route];runStartDistance=save.totalDistance;recordBeaten=false;writeSave(save);}resetState(continuation);mode='playing';app.classList.add('riding');app.classList.remove('rescuing');$('menu').classList.add('hidden');$('hud').classList.remove('hidden');$('touch-controls').classList.remove('hidden');$('pause-button').classList.remove('hidden');followCamera();
  if(save.sound)sound.enable(true);announce(continuation?`Island ${island}. Keep the line.`:'Collect glowing sparks for heat. Release jump to take flight.',2.6);timings.restartMs=performance.now()-t;
}
function showMenu(){persistRun();closeDialogs();mode='menu';resetState();app.classList.remove('riding');$('menu').classList.remove('hidden');$('hud').classList.add('hidden');$('touch-controls').classList.add('hidden');$('pause-button').classList.add('hidden');$('voyage-fade').style.opacity='0';menuCamera(true);updateBest();}
function pause(){if(mode!=='playing')return;mode='paused';input.clear();$('pause-dialog').showModal();}
function resume(){closeDialogs();mode='playing';input.clear();accumulator=0;}
function closeDialogs(){document.querySelectorAll('dialog[open]').forEach(d=>d.close());}
function persistRun(){if(!stats.distance)return;save.totalDistance+=Math.max(0,stats.distance-runSaved);runSaved=Math.max(runSaved,stats.distance);save.best[route]=Math.max(save.best[route],Math.round(stats.score));save.records[rideStyle][route]=Math.max(save.records[rideStyle][route],Math.round(stats.score));save.medals[route]=Math.max(save.medals[route],goals.filter(g=>g.done).length);writeSave(save);}
function finish(reason){
  if(mode!=='playing')return;mode='falling';fallTimer=0;fallReason=reason;persistRun();input.clear();sound.impact(1);physics.crash(rider,velocity);app.classList.remove('burning','ash-danger');
}
function showResult(){
  mode='result';$('result-eyebrow').textContent='THE MOUNTAIN WINS. THIS TIME.';$('result-title').innerHTML='Find another <em>line.</em>';$('result-description').textContent=fallReason;$('result-distance').textContent=formatDistance(stats.distance);$('result-score').textContent=formatDistance(stats.score);$('result-time').textContent=formatTime(stats.elapsed);$('retry-button').firstElementChild.textContent='One more run';$('result-dialog').showModal();
  $('continue-button').classList.toggle('hidden',rideStyle!=='flow'||!checkpoint);$('run-recap').textContent=`${medalFor(goals)} · ${sparkCount} sparks · ${landings} landings · ${scrapes} scrapes`;
  renderResultProgress();
}
function continueRide(){
  if(!checkpoint||rideStyle!=='flow')return;closeDialogs();physics.clearRagdoll();rider.reset();physics.activate(physics.rider);
  const c=checkpoint;const collectedIds=new Set(c.sparkIds);sparks.items.forEach(item=>{item.collected=collectedIds.has(item.id);});sparkCount=c.sparkCount;impactOffset.set(0,0,0);for(const k of world.course.kickers)if(k.z>=c.z)usedKickers.delete(k.id);for(const h of world.hazards)if(h.z>=c.z)nearMisses.delete(h.id);world.ensure(c.z);while(world.queue.length)world.prepareBudget();physics.sync(world,c.z);position.set(c.x,world.surfaceHeight(c.x,c.z),c.z-world.origin);previous.copy(position);renderPosition.copy(position);physics.place(position.x,position.y,position.z);speed=20;velocity={x:0,y:0,z:speed};physics.setVelocity(0,0,speed);
  stats={...c.stats};if(challengeDone&&!c.challengeDone){stats.score+=challenge.reward;stats.trickPoints+=challenge.reward;}goals=structuredClone(c.goals);landings=c.landings;styleEarned=c.styleEarned;cleanTime=0;stats.multiplier=1;spin=flip=airSpin=airFlip=airTime=charge=burn=engulfed=0;steer=0;grounded=true;finalJump=false;impactCooldown=2;queuedJumpUntil=0;ashZ=c.z-100;heat=Math.max(.55,heat);accumulator=0;currentZone=c.zone;checkpointZone=c.zone;mode='playing';fallReason='';input.clear();cameraAnchor.copy(position);followCamera();world.lastTrack=null;fadeUntil=worldTime+.35;trick('BACK ON THE LINE');
}
function awardGoals(){
  for(const goal of goals){goal.value=goal.id==='clean'?cleanTime:goal.id==='air'?landings:styleEarned;if(!goal.done&&goal.value>=goal.target){goal.done=true;stats.trickPoints+=350;stats.score+=350;heat=Math.min(1,heat+.25);trick(`GOAL COMPLETE · ${goal.id==='clean'?'CLEAN LINE':goal.id==='air'?'AIR TIME':'STYLE'} · +350`);}}
}
function scrape(h=null,label='SAVED THE LANDING'){
  if(impactCooldown>0)return;const response=impactResponse({style:rideStyle,speed,offset:h?position.x-h.x:100,radius:h?.radius||1});
  if(response.fatal){finish('A square impact at full speed. Take the open line, jump, or brake before the rock.');return;}
  speed=Math.max(12,speed*response.retainedSpeed);stats.multiplier=1;cleanTime=0;scrapes++;impactCooldown=STYLES[rideStyle].impactGrace;shake=.22;rider.squash=.8;sound.impact(.4);
  if(h){const oldX=position.x,oldY=position.y,side=position.x===h.x?(h.x>routeCenter(h.z,world.length)?-1:1):Math.sign(position.x-h.x);position.x=h.x+side*(h.radius+1.1);position.y=Math.max(position.y,world.surfaceHeight(position.x,position.z+world.origin));impactOffset.x+=oldX-position.x;impactOffset.y+=oldY-position.y;physics.place(position.x,position.y,position.z);previous.copy(position);world.lastTrack=null;}
  physics.setVelocity(0,velocity.y,speed);trick(`${label} · COMBO RESET`);
}
function rescue(){
  mode='rescue';app.classList.add('rescuing');rescueTimer=0;stats.routeDistance=ROUTES[route].length;stats.distance=stats.baseDistance+stats.routeDistance;stats.score+=1500;stats.rescues++;updateChallenge();persistRun();position.y=3.62;physics.pos.Set(position.x,position.y+physics.radius,position.z);physics.bi.SetPosition(physics.body.GetID(),physics.pos,physics.J.EActivation_Activate);physics.setVelocity(0,0,0);speed=4;sound.impact(.7);announce(`${medalFor(goals)} RESCUE · ${goals.filter(g=>g.done).length}/3 goals · ${landings} landings`,3.0);$('touch-controls').classList.add('hidden');
}
function announce(text,seconds=2.8){$('ride-message').textContent=text;messageUntil=worldTime+seconds;$('ride-message').style.opacity='1';}
function trick(text,points=0,multiplier=0){$('trick-message').textContent=text+(points?`\n+${formatDistance(points)}  ·  ×${Math.min(5,stats.multiplier+multiplier).toFixed(2)}`:'');trickUntil=worldTime+2;stats.trickPoints+=points;stats.score+=points;styleEarned+=points;stats.multiplier=Math.min(5,stats.multiplier+multiplier);}

function challengeMetrics(){return {landings,sparks:sparkCount,clean:bestClean,style:styleEarned,nearMisses:nearMisses.size,rescues:stats.rescues};}
function challengeProgress(){return challengeDone?challenge.target:challengeValue(challenge,challengeMetrics());}
function updateChallenge(){
  bestClean=Math.max(bestClean,cleanTime);if(challengeDone)return;
  const value=challengeValue(challenge,challengeMetrics());save.challengeBest=Math.max(save.challengeBest,value);
  if(value<challenge.target)return;
  challengeDone=true;save.challenges++;save.challengeBest=0;stats.score+=challenge.reward;stats.trickPoints+=challenge.reward;heat=Math.min(1,heat+.3);writeSave(save);
  announce(`${challenge.title.toUpperCase()} COMPLETE · +${challenge.reward} · Next challenge on your next run`,4);
}
function renderChallengeMenu(){
  const next=challengeAt(save.challenges),best=Math.min(next.target,save.challengeBest);
  $('rider-title').textContent=riderTitle(save.challenges);$('mission-number').textContent=`CHALLENGE ${String(next.number).padStart(2,'0')} · +${next.reward} PTS`;
  $('mission-label').textContent=next.label;$('mission-best').textContent=best?`BEST ${best}/${next.target}`:'YOUR NEXT TARGET';
}
function renderResultProgress(){
  const value=challengeProgress(),next=challengeAt(save.challenges);
  $('result-record').textContent=runBest===0?'FIRST RECORD SET':stats.score>runBest?`NEW BEST · +${formatDistance(stats.score-runBest)} PTS`:`${formatDistance(Math.max(1,runBest-Math.floor(stats.score)+1))} POINTS TO BEAT YOUR BEST`;
  $('result-challenge-title').textContent=challengeDone?`${challenge.title} complete · +${challenge.reward}`:challenge.label;
  $('result-challenge-progress').textContent=challengeDone?`Next run: ${next.label}`:`${value}/${challenge.target} this ride · Best ${Math.min(challenge.target,save.challengeBest)}/${challenge.target}`;
  $('result-tip').textContent=challengeDone?next.tip:challenge.tip;
  const unlocked=[...BOARDS,...SUITS,...TIMES].filter(g=>g.unlock>runStartDistance&&g.unlock<=save.totalDistance);
  const gear=[...BOARDS,...SUITS,...TIMES].filter(g=>g.unlock>save.totalDistance).sort((a,b)=>a.unlock-b.unlock)[0];
  $('result-unlock').textContent=unlocked.length?`NEW GEAR · ${unlocked.map(g=>g.name).join(' · ')}`:gear?`${formatDistance(gear.unlock-save.totalDistance)} m to ${gear.name}`:'All gear unlocked';
}

function fixedStep(dt){
  const length=ROUTES[route].length,end=length*WORLD_SCALE;previous.copy(position);stats.elapsed+=dt;stats.routeTime+=dt;jumpGrace=Math.max(0,jumpGrace-dt);impactCooldown=Math.max(0,impactCooldown-dt);cleanTime+=dt;
  const z=position.z+world.origin,ground=world.surfaceHeight(position.x,z),slope=(world.surfaceHeight(position.x,z+.3)-ground)/.3;
  const expectedVy=slope*speed;grounded=!finalJump&&jumpGrace<=0&&position.y-ground<.30&&position.y-ground>-.45&&velocity.y-expectedVy<2.5;
  steer=damp(steer,input.steer,grounded?9:4,dt);const boosting=input.boost&&heat>.02;
  if(boosting){speed=damp(speed,34,8,dt);heat=Math.max(0,heat-dt*.34);}
  const drag=input.crouch?.0064:.0086,gravity=Math.max(3.8,-slope*17);
  speed=clamp(speed+(gravity-speed*speed*drag-Math.pow(steer,2)*(1.2+speed*.025)-(input.brake?12:0))*dt,3.5,boosting?37:30);
  const vx=damp(velocity.x,-steer*(3.2+speed*.22),grounded?12:5,dt);let vy=velocity.y;
  if(grounded){const next=world.surfaceHeight(position.x+vx*.03,z+speed*.03);vy=(next-ground)/.03-.45;pitch=damp(pitch,Math.atan(-slope),12,dt);const sideSlope=(groundHeight(position.x+.3,z,length)-groundHeight(position.x-.3,z,length))/.6;bank=damp(bank,-Math.atan(sideSlope)*.6,8,dt);}
  if(input.jump&&grounded)charge=Math.min(1,charge+dt*1.6);
  if(queuedJumpUntil>worldTime&&grounded){vy=4.5+charge*6.5;charge=0;queuedJumpUntil=0;grounded=false;jumpGrace=.18;airSpin=airFlip=airTime=0;sound.impact(.1);}
  if(!input.jump&&queuedJumpUntil<=worldTime)charge=0;
  if(!grounded&&!finalJump){airTime+=dt;const autoLand=position.y-ground<1.8&&velocity.y-expectedVy<0;
    if(input.steer&&input.grab&&!autoLand){spin+=input.steer*dt*6.2;airSpin+=Math.abs(input.steer)*dt*6.2;}else spin=damp(spin,Math.round(spin/(Math.PI*2))*Math.PI*2,STYLES[rideStyle].landingAssist,dt);
    if(input.flip&&input.grab&&!autoLand){flip+=input.flip*dt*5.9;airFlip+=Math.abs(input.flip)*dt*5.9;}else flip=damp(flip,Math.round(flip/(Math.PI*2))*Math.PI*2,STYLES[rideStyle].landingAssist,dt);
  }
  else if(grounded&&airTime>.12){
    const quality=landingQuality(spin,flip);if(airTime>.38&&quality==='sketchy')scrape(null,'SAVED THE LANDING');
    const turns=Math.floor((airSpin+.35)/(Math.PI*2)),flips=Math.floor((airFlip+.35)/(Math.PI*2)),points=turns*450+flips*650+(input.grab?200:0)+Math.round(airTime*45);
    if(airTime>.35){trick([turns?`${turns*360}° SPIN`:'',flips?'BACKFLIP':'',input.grab?'ASH GRAB':''].filter(Boolean).join(' + ')||'CLEAN LANDING',points,.08+turns*.25+flips*.35);landings++;heat=Math.min(1,heat+.08);}rider.squash=1;sound.impact(Math.min(1,airTime*.4));airTime=airSpin=airFlip=0;
  }
  if(grounded){spin=damp(spin,Math.round(spin/(Math.PI*2))*Math.PI*2,15,dt);flip=damp(flip,Math.round(flip/(Math.PI*2))*Math.PI*2,15,dt);}
  for(const ramp of world.ramps)if(!ramp.used&&grounded&&Math.hypot(position.x-ramp.x,z-ramp.z)<3.3){ramp.used=true;vy=Math.max(vy,5.5);jumpGrace=.15;grounded=false;trick('CRATER LIP');}
  for(const k of world.course.kickers)if(!usedKickers.has(k.id)&&grounded&&z>k.z-1.3&&z<k.z+1&&Math.abs(position.x-k.x)<k.width){usedKickers.add(k.id);vy=Math.max(vy,6.2+charge*3);charge=0;jumpGrace=.2;grounded=false;airTime=airSpin=airFlip=0;trick('BASALT KICKER · GRAB + STEER TO SPIN');}
  if(z>=end-2.6&&!finalJump){finalJump=true;vy=Math.max(vy,speed*.27);grounded=false;announce('Make the deck.',2);}
  physics.orient(-steer*.24,pitch);physics.setVelocity(vx,vy,speed);physics.step(dt);velocity=physics.read(position);
  const nextZ=position.z+world.origin,nextDistance=clamp(nextZ/WORLD_SCALE,0,length);stats.score+=distancePoints(stats.routeDistance,nextDistance,stats.multiplier);stats.routeDistance=nextDistance;stats.distance=stats.baseDistance+stats.routeDistance;
  const collected=sparks.collect(position.x,position.y,nextZ);if(collected){sparkCount+=collected;heat=Math.min(1,heat+collected*.12);trick(`SPARK ${sparkCount} · HEAT +${collected*12}%`,collected*100,collected*.06);sound.impact(.12);}
  ashZ+=(STYLES[rideStyle].ashSpeed+Math.min(1.7,stats.routeTime*.025))*dt;const gap=nextZ-ashZ;if(gap<0)engulfed+=dt;else engulfed=Math.max(0,engulfed-dt*2);
  if(engulfed>2){finish('The ash swallowed your line. Keep speed through soft turns and earn heat along the glowing cracks.');return;}
  if(Math.abs(position.x-routeCenter(nextZ,length))>50){if(rideStyle==='flow'){position.x=routeCenter(nextZ,length)+Math.sign(position.x-routeCenter(nextZ,length))*43;position.y=world.surfaceHeight(position.x,nextZ);physics.place(position.x,position.y,position.z);previous.copy(position);scrape(null,'RIDGE RECOVERY');}else if(Math.abs(position.x-routeCenter(nextZ,length))>55){finish('The ridge gave way. Look downhill and stay inside the volcanic valley.');return;}}
  burn=updateBurn(burn,grounded&&isLava(position.x,nextZ,length),dt,boosting);
  if(burn>3){finish('Lava burned through the board. Jump the transverse fissures, or land on the floating basalt.');return;}
  const nearLava=[0,1].some(l=>Math.abs(position.x-lavaLine(nextZ,l,length))<lavaWidth(nextZ,length,l)+2.5);if(nearLava&&grounded)heat=Math.min(1,heat+dt*.21);
  for(const h of world.hazards){if(Math.abs(h.z-nextZ)>8)continue;if(hitsHazard(position.x,position.y,nextZ,h,length)&&impactCooldown<=0){scrape(h,'SCRAPED THE EDGE');if(mode!=='playing')return;}if(Math.hypot(h.x-position.x,h.z-nextZ)<h.radius+1.8&&!nearMisses.has(h.id)&&impactCooldown<=0){nearMisses.add(h.id);trick('CLOSE CALL',150,.1);heat=Math.min(1,heat+.08);}}
  for(const rail of world.rails)if(grounded&&Math.abs(position.x-(routeCenter(nextZ,length)+rail.x))<.9&&nextZ>rail.start&&nextZ<rail.end){heat=Math.min(1,heat+dt*.32);stats.trickPoints+=dt*95;stats.score+=dt*95;styleEarned+=dt*95;stats.multiplier=Math.min(5,stats.multiplier+dt*.12);if(worldTime-lastGrind>1){trick('STEEL GRIND');lastGrind=worldTime;}}
  for(const bomb of world.bombs)if(bomb.hit&&Math.hypot(bomb.x-position.x,bomb.z-nextZ)<3.1&&position.y-groundHeight(position.x,nextZ,length)<3){scrape(null,'BLAST WAVE');}
  if(finalJump){if(position.y<=3.85&&nextZ>end+29&&nextZ<end+71&&Math.abs(position.x)<11.1){rescue();return;}if(position.y<-3||nextZ>end+76){finish('You missed the ship. Carry speed over the lip and line up with the deck before take-off.');return;}}
  awardGoals();updateChallenge();if(!recordBeaten&&runBest>0&&stats.score>runBest){recordBeaten=true;announce('PERSONAL BEST. Every point from here sets the bar.',3);}
  const nextZone=zoneAt(stats.routeDistance,length);if(nextZone!==currentZone){currentZone=nextZone;$('zone-label').textContent=ZONES[nextZone];if(nextZone>0)announce(['','Read the impact rings.','Jump the fire. Trust the basalt.','Run with the goats.','Put the board on the wall.','Roofs. Steel. One clean line.','Keep speed. Find the ship.'][nextZone],2.5);}
  if(nextZone!==checkpointZone&&grounded&&!isLava(position.x,nextZ,length)&&!finalJump&&impactCooldown<=0){checkpointZone=nextZone;checkpoint={x:position.x,z:nextZ,zone:nextZone,stats:{...stats},goals:structuredClone(goals),landings,styleEarned,challengeDone,sparkCount,sparkIds:sparks.items.filter(item=>item.collected).map(item=>item.id)};}
  if(stats.routeTime-lastSaved>5){persistRun();lastSaved=stats.routeTime;}
  if(position.z>1000*WORLD_SCALE&&!finalJump){const amount=1000*WORLD_SCALE;physics.shiftOrigin(amount);world.shiftOrigin(amount);position.z-=amount;previous.z-=amount;renderPosition.z-=amount;camera.position.z-=amount;smoothLook.z-=amount;cameraAnchor.z-=amount;}
}
function updateHUD(){
  const distance=Math.floor(stats.distance);if(distance!==hudDistance){$('distance').textContent=formatDistance(distance);hudDistance=distance;}
  $('live-score').textContent=formatDistance(stats.score);$('record-chase').textContent=runBest>0?(stats.score>runBest?'NEW PERSONAL BEST':`${formatDistance(Math.max(1,runBest-Math.floor(stats.score)+1))} TO YOUR BEST`):'SET YOUR FIRST RECORD';
  const cv=challengeProgress();$('challenge-hud-label').textContent=challengeDone?'CHALLENGE COMPLETE · +'+challenge.reward:challenge.label;$('challenge-hud-count').textContent=`${cv}/${challenge.target}`;$('challenge-fill').style.width=`${cv/challenge.target*100}%`;
  $('progress-fill').style.width=`${stats.routeDistance/ROUTES[route].length*100}%`;$('boost-fill').style.width=`${heat*100}%`;
  const gap=(position.z+world.origin-ashZ)/WORLD_SCALE,danger=gap<100||burn>0;$('danger').classList.toggle('hidden',!danger);$('boost-meter').classList.toggle('heat-visible',input.boost||heat<.15||danger);
  $('danger-text').textContent=burn>0?`BOARD BURNING · ${Math.max(0,3-burn).toFixed(1)}s`:engulfed>0?'IN THE ASH · BOOST OUT':`ASH ${Math.max(0,Math.round(gap))} m · KEEP YOUR SPEED`;
  const goal=goals.find(g=>!g.done);$('line-status').textContent=`×${stats.multiplier.toFixed(1)}  ·  ${Math.round(speed*3.6)} km/h`;$('goal-status').textContent=goal?`${goals.map(g=>g.done?'●':'○').join(' ')}  ${goal.label} · ${Math.min(goal.target,Math.floor(goal.value))}/${goal.target}`:`● ● ●  GOLD LINE`;
  app.classList.toggle('ash-danger',engulfed>0);app.classList.toggle('burning',burn>0);$('first-hint').style.opacity=stats.routeTime>5?'0':'1';
}
function frame(now){
  const frameStart=performance.now(),dt=Math.min((now-lastTime)/1000||0,.05);lastTime=now;const paused=mode==='paused';if(!paused)worldTime+=dt;
  input.update();if(input.pausePressed&&mode==='playing')pause();else if(input.pausePressed&&mode==='paused'&&$('pause-dialog').open)resume();if(input.padStart&&mode==='menu'&&ready&&!document.querySelector('dialog[open]'))start();else if(input.padStart&&mode==='result'){if(rideStyle==='flow'&&checkpoint)continueRide();else start();}
  if(input.jumpReleased&&mode==='playing')queuedJumpUntil=worldTime+.16;
  if(mode==='playing'){
    accumulator+=dt;while(accumulator>=1/60&&mode==='playing'){fixedStep(1/60);accumulator-=1/60;}impactOffset.multiplyScalar(Math.exp(-dt*12));renderPosition.lerpVectors(previous,position,clamp(accumulator*60,0,1)).add(impactOffset);if(grounded)world.emitDust(renderPosition,steer,speed);
    if(worldTime-hudUpdate>.08){updateHUD();hudUpdate=worldTime;}
  }else if(mode==='falling'){
    fallTimer+=dt;accumulator+=dt;while(accumulator>=1/60){physics.step(1/60);accumulator-=1/60;}physics.updateRagdoll();if(fallTimer>1.3)showResult();
  }else if(mode==='rescue'){
    rescueTimer+=dt;speed=damp(speed,0,3,dt);position.z=Math.min(position.z+speed*dt,world.end-world.origin+59);renderPosition.copy(position);
    $('voyage-fade').style.opacity=String(smooth(1.5,2.5,rescueTimer));if(rescueTimer>2.6){fadeUntil=worldTime+.7;start(true);}
  }else renderPosition.copy(position);
  const menu=mode==='menu'||mode==='loading',playing=mode==='playing',ground=world.surfaceHeight(position.x,position.z+world.origin);
  if(!paused&&!menu&&mode!=='falling'&&mode!=='result'){cameraDelta.copy(renderPosition).sub(cameraAnchor);camera.position.add(cameraDelta);smoothLook.add(cameraDelta);}cameraAnchor.copy(renderPosition);
  rider.update(paused?0:dt,{position:renderPosition,steer:menu?.06*Math.sin(worldTime*.25):steer,speed:menu?0:speed,crouch:playing&&(input.crouch||charge>.1),grounded:menu||grounded,ground,spin,flip,pitch,bank,grab:!grounded&&input.grab,lookBack:playing&&((stats.routeTime>13&&stats.routeTime<14.6)||(stats.routeTime>36&&stats.routeTime<37.6)),celebrate:mode==='rescue'},worldTime);
  if(menu)menuCamera();else if(mode==='rescue'){
    const angle=smooth(.2,2.0,rescueTimer)*2.05;cameraTarget.set(position.x+Math.sin(angle)*6,position.y+2.6,position.z-Math.cos(angle)*6);lookTarget.set(position.x,position.y+.8,position.z);
  }else if(input.lookBack&&playing){
    cameraTarget.set(position.x+3.4,renderPosition.y+2.0,renderPosition.z+6);lookTarget.set(position.x,renderPosition.y+1.5,renderPosition.z);
  }else{
    const back=5.1+speed*.025;cameraTarget.set(position.x+steer*.55,Math.max(renderPosition.y+2.4,ground+2.8),renderPosition.z-back);lookTarget.set(position.x-steer*1.5,renderPosition.y+.55-(finalJump?1.7:0),renderPosition.z+7+speed*.08);
    if(currentZone===4){const cz=cameraTarget.z+world.origin,center=routeCenter(cz,world.length);cameraTarget.x=clamp(cameraTarget.x,center-12,center+12);}
    const camGround=groundHeight(cameraTarget.x,cameraTarget.z+world.origin,world.length);cameraTarget.y=Math.max(cameraTarget.y,camGround+.6);
    for(const h of world.hazards)if(Math.abs(h.z-(cameraTarget.z+world.origin))<h.radius+1&&Math.hypot(h.x-cameraTarget.x,h.z-cameraTarget.z-world.origin)<h.radius+.8)cameraTarget.y=Math.max(cameraTarget.y,groundHeight(h.x,h.z,world.length)+h.height+.5);
  }
  if(!paused){camera.position.lerp(cameraTarget,1-Math.exp(-dt*(menu?1.5:5.5)));smoothLook.lerp(lookTarget,1-Math.exp(-dt*6));camera.lookAt(smoothLook);if(playing){camera.rotateZ(-steer*.025);shake=Math.max(0,shake-dt);camera.position.y+=Math.sin(worldTime*65)*shake*.16;}camera.fov=damp(camera.fov,menu?58:59+speed*.25+(input.boost&&heat>.02?3:0),3,dt);camera.updateProjectionMatrix();}
  sparks.update(worldTime,world.origin,position.z+world.origin);
  if(!paused)world.update(worldTime,dt,renderPosition,ashZ,camera,playing,speed);
  if(ready&&!paused){if(world.prepareBudget())physics.sync(world,position.z+world.origin);if(world.framesSinceStream%12===1)physics.sync(world,position.z+world.origin);}
  if(worldTime>messageUntil)$('ride-message').style.opacity='0';if(worldTime>trickUntil)$('trick-message').textContent='';if(mode!=='rescue')$('voyage-fade').style.opacity=String(fadeUntil>worldTime?(fadeUntil-worldTime)/.7:0);
  thunderCooldown-=dt;if(playing&&world.ashPressure>.1&&thunderCooldown<0){sound.impact(.35+world.ashPressure*.45);thunderCooldown=4;}
  sound.update(playing?speed:0,(position.z+world.origin-ashZ)/WORLD_SCALE,worldTime,playing,finalJump);renderer.info.reset();composer.render();lastCpu=performance.now()-frameStart;
  frameSamples[sampleIndex++%300]=dt*1000;qualityFrames++;qualitySum+=dt;qualityWindow+=dt;
  if(qualityWindow>4&&qualityFrames>60&&ready){const avg=qualitySum/qualityFrames;if(avg>.023&&pixelRatio>.8){pixelRatio=Math.max(.8,pixelRatio*.86);resize(false);world.sunLight.shadow.mapSize.set(1024,1024);world.sunLight.shadow.map?.dispose();world.sunLight.shadow.map=null;}qualityWindow=qualitySum=qualityFrames=0;}
  window.__ASHFALL__={ready,mode,route,rideStyle,sparks:sparkCount,sparkTargets:sparks.items.filter(s=>!s.collected).map(({x,y,z})=>({x,y,z})),challenge:{...challenge,value:challengeProgress(),done:challengeDone},completedChallenges:save.challenges,goals:goals.map(g=>({...g})),landings,scrapes,checkpoint:checkpoint?{z:checkpoint.z,zone:checkpoint.zone}:null,zone:currentZone,distance:stats.distance,routeDistance:stats.routeDistance,score:stats.score,elapsed:stats.elapsed,routeTime:stats.routeTime,multiplier:stats.multiplier,position:{x:position.x,y:position.y,z:position.z+world.origin},speed,grounded,tucking:!!input.crouch,musicReady:!!sound.music,spin,flip,airTime,verticalSpeed:velocity.y,contactError:position.y-ground,reason:fallReason,heat,ashGap:(position.z+world.origin-ashZ)/WORLD_SCALE,burn,finalJump,island,rescues:stats.rescues,physics:'Jolt',fixedHz:60,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,activeBodies:physics?.bodyCount||0,streamedChunks:world.chunks.length,queuedChunks:world.queue.length,maxTerrainBuildMs:world.maxBuildMs,maxPhysicsBuildMs:physics?.maxBuildMs||0,cpuMs:lastCpu,pixelRatio,ashHalfResolution:true,timings:{...timings}};
}
function resize(resetRatio=true){if(!renderer)return;if(resetRatio)pixelRatio=Math.min(devicePixelRatio,innerWidth<700?1.2:1.35);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(pixelRatio);renderer.setSize(innerWidth,innerHeight);world.dust.material.uniforms.uHeight.value=innerHeight*pixelRatio;composer.setPixelRatio(pixelRatio);composer.setSize(innerWidth,innerHeight);}
function updateBest(){renderChallengeMenu();$('best-score').textContent=save.records[rideStyle][route]?formatDistance(save.records[rideStyle][route]):'—';const next=[...BOARDS,...SUITS,...TIMES].filter(g=>g.unlock>save.totalDistance).sort((a,b)=>a.unlock-b.unlock)[0];$('next-unlock').textContent=(save.medals[route]?`${['','BRONZE','SILVER','GOLD'][save.medals[route]]} LINE EARNED · `:'')+(next?`${formatDistance(next.unlock-save.totalDistance)} m to unlock ${next.name}`:'All gear earned. Make the mountain yours.');}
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

$('continue-button').addEventListener('click',continueRide);
document.querySelectorAll('[data-style]').forEach(button=>button.addEventListener('click',()=>{rideStyle=button.dataset.style;document.querySelectorAll('[data-style]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});if(ready)resetState();updateBest();}));
$('play-button').addEventListener('click',()=>start());$('pause-button').addEventListener('click',pause);$('resume-button').addEventListener('click',resume);$('restart-button').addEventListener('click',()=>start());$('quit-button').addEventListener('click',showMenu);$('result-menu-button').addEventListener('click',showMenu);$('retry-button').addEventListener('click',()=>start());
$('sound-toggle').addEventListener('click',()=>{save.sound=!save.sound;writeSave(save);updateSoundButton();sound.enable(save.sound);});
$('gear-button').addEventListener('click',()=>{renderGear();$('gear-dialog').showModal();});
$('help-button').addEventListener('click',()=>{wasHelpPaused=mode==='playing';if(wasHelpPaused){mode='paused';input.clear();}$('help-dialog').showModal();});
function closeHelp(){$('help-dialog').close();if(wasHelpPaused){mode='playing';input.clear();wasHelpPaused=false;}}
$('help-dialog').querySelector('.close-dialog').addEventListener('click',closeHelp);document.querySelector('.close-help').addEventListener('click',closeHelp);$('gear-dialog').querySelector('.close-dialog').addEventListener('click',()=>$('gear-dialog').close());
$('help-dialog').addEventListener('cancel',e=>{e.preventDefault();closeHelp();});$('pause-dialog').addEventListener('cancel',e=>{e.preventDefault();resume();});$('result-dialog').addEventListener('cancel',e=>{e.preventDefault();showMenu();});
document.querySelectorAll('[data-route]').forEach(button=>button.addEventListener('click',async()=>{
  if(!ready||route===button.dataset.route)return;const t=performance.now();ready=false;$('play-button').disabled=true;route=button.dataset.route;world.build(ROUTES[route].length);world.prime();physics.build(world);resetState();world.setTime(save.time);menuCamera(true);
  document.querySelectorAll('[data-route]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});updateBest();await renderer.compileAsync(scene,camera);timings.switchMs=performance.now()-t;ready=true;$('play-button').disabled=false;
}));
window.addEventListener('keydown',e=>{if(e.repeat)return;if((e.code==='Escape'||e.code==='KeyP')&&mode==='playing'){e.preventDefault();pause();}else if(e.code==='KeyP'&&mode==='paused'&&$('pause-dialog').open)resume();else if(e.code==='KeyR'&&['playing','falling','result'].includes(mode))start();});
window.addEventListener('blur',()=>{if(mode==='playing')pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing')pause();});
updateBest();updateSoundButton();init();
