import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {groundHeight,lavaLine,lavaWidth,WORLD_SCALE,hash,zoneAt,clamp,routeCenter,racingLine,smooth,noise2} from './core.js';
import {makeCourse} from './course.js';
import {makeMaterials,rockGeometry,islandGeometry,createSky,createOcean} from './materials.js';

export const TILE_SIZE=64,SAMPLES=64;
const dummy=new THREE.Object3D(),lookUp=new THREE.Vector3(0,1,0),segment=new THREE.Vector3();
const boxGeo=new THREE.BoxGeometry(1,1,1),branchGeo=new THREE.CylinderGeometry(.65,1,1,7),windowGeo=new THREE.PlaneGeometry(1,1),ringGeo=new THREE.RingGeometry(2.5,2.65,40);
const tempColor=new THREE.Color();
const templates=new Set([boxGeo,branchGeo,windowGeo,ringGeo]);

function instance(geometry,material,transforms,shadows=true){
  const mesh=new THREE.InstancedMesh(geometry,material,transforms.length);mesh.castShadow=shadows;mesh.receiveShadow=true;
  transforms.forEach((t,i)=>{dummy.position.set(t.x||0,t.y||0,t.z||0);dummy.rotation.set(t.rx||0,t.ry||0,t.rz||0);dummy.scale.set(t.sx??1,t.sy??1,t.sz??1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
  mesh.instanceMatrix.needsUpdate=true;return mesh;
}
function tubeBetween(a,b,radius,transforms){
  dummy.position.copy(a).add(b).multiplyScalar(.5);segment.copy(b).sub(a);dummy.quaternion.setFromUnitVectors(lookUp,segment.clone().normalize());dummy.scale.set(radius,segment.length(),radius);dummy.updateMatrix();transforms.push(dummy.matrix.clone());
}
function matrixInstances(geometry,material,matrices){const mesh=new THREE.InstancedMesh(geometry,material,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=true;mesh.receiveShadow=true;return mesh;}

export class World{
  constructor(scene){
    this.scene=scene;this.root=new THREE.Group();scene.add(this.root);this.cache=new Map();this.materials=makeMaterials();
    this.rockGeometries=[rockGeometry(0),rockGeometry(3),rockGeometry(7)];this.rockGeometries.forEach(g=>templates.add(g));
    this.sky=createSky();this.ocean=createOcean();scene.add(this.sky,this.ocean);
    this.skyMaterial=this.sky.material;this.oceanMaterial=this.ocean.material;this.lavaMaterial=this.materials.lava;
    this.sunLight=new THREE.DirectionalLight(0xffc294,3.0);this.sunLight.castShadow=true;this.sunLight.shadow.mapSize.set(1536,1536);Object.assign(this.sunLight.shadow.camera,{left:-40,right:40,top:40,bottom:-40,near:1,far:300});this.sunLight.shadow.bias=-.00025;this.sunLight.shadow.normalBias=.07;
    scene.add(this.sunLight,this.sunLight.target);this.ambient=new THREE.HemisphereLight(0x90afdc,0x222a38,1.35);scene.add(this.ambient);
    this.lavaLight=new THREE.PointLight(0xff5018,120,55,1.7);this.riderLight=new THREE.PointLight(0xb0cdf2,16,18,1.3);scene.add(this.lavaLight,this.riderLight);
    scene.fog=new THREE.FogExp2(0x687381,.00075);
    this.cloudPosition=new THREE.Vector3();this.plumePosition=new THREE.Vector3();this.ashPressure=0;this.time=0;
    this.makeParticles();this.makeBombPool();this.framesSinceStream=0;this.maxBuildMs=0;this.buildCount=0;
  }
  build(length){
    if(this.record)this.root.remove(this.record.group);
    this.length=length;this.end=length*WORLD_SCALE;this.origin=0;this.root.position.z=0;
    if(!this.cache.has(length)){
      const record={group:new THREE.Group(),chunks:new Map(),course:makeCourse(length),goats:[],slabs:[],fountain:[]};this.record=record;
      this.makeDistantTerrain(record);this.makeIslands(record);this.makeCrater(record);this.makeShip(record);this.makeFissures(record);
      this.cache.set(length,record);
    }
    this.record=this.cache.get(length);this.root.add(this.record.group);this.course=this.record.course;this.hazards=this.course.hazards;this.rails=this.course.rails;this.slabs=this.record.slabs;this.goats=this.record.goats;this.ship=this.record.ship;
    this.chunks=[...this.record.chunks.values()];this.queue=[];this.ensure(0);this.resetEffects();
  }
  prime(){for(const start of [-64,0,64,128])if(start<this.end)this.createChunk(start);this.ensure(0);}
  ensure(z){
    const first=Math.max(-64,Math.floor((z-76)/64)*64),last=Math.min(Math.floor((this.end-1)/64)*64,Math.floor((z+250)/64)*64);
    this.queue=[];for(let start=first;start<=last;start+=64)if(!this.record.chunks.has(start))this.queue.push(start);
    for(const chunk of this.chunks)chunk.group.visible=chunk.finish>z-85&&chunk.start<z+230;
  }
  prepareBudget(){
    if(!this.queue.length)return false;const start=performance.now();this.createChunk(this.queue.shift());this.maxBuildMs=Math.max(this.maxBuildMs,performance.now()-start);return true;
  }
  createChunk(start){
    if(this.record.chunks.has(start))return;
    const group=new THREE.Group(),finish=Math.min(start+64,this.end),tiles=[];
    for(let column=0;column<3;column++){
      const left=-96+column*64,positions=new Float32Array(SAMPLES*SAMPLES*3),heights=new Float32Array(SAMPLES*SAMPLES),indices=[],step=64/(SAMPLES-1);
      for(let j=0;j<SAMPLES;j++)for(let i=0;i<SAMPLES;i++){
        const x=left+i*step,z=start+j*step,n=j*SAMPLES+i,y=groundHeight(x,z,this.length);positions.set([x,y,z],n*3);heights[n]=z>this.end?3.402823466e38:y;
      }
      for(let j=0;j<SAMPLES-1;j++)for(let i=0;i<SAMPLES-1;i++){if(start+(j+1)*step>this.end)continue;const a=j*SAMPLES+i,b=a+SAMPLES;indices.push(a,b,a+1,b,b+1,a+1);}
      const normals=new Float32Array(positions.length);
      for(let j=0;j<SAMPLES;j++)for(let i=0;i<SAMPLES;i++){
        const n=j*SAMPLES+i,x=positions[n*3],z=positions[n*3+2];
        const l=i?positions[(n-1)*3+1]:groundHeight(x-step,z,this.length),r=i<SAMPLES-1?positions[(n+1)*3+1]:groundHeight(x+step,z,this.length);
        const b=j?positions[(n-SAMPLES)*3+1]:groundHeight(x,z-step,this.length),f=j<SAMPLES-1?positions[(n+SAMPLES)*3+1]:groundHeight(x,z+step,this.length);
        const nx=(l-r)/(step*2),nz=(b-f)/(step*2),length=Math.hypot(nx,1,nz);normals.set([nx/length,1/length,nz/length],n*3);
      }
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));geometry.setIndex(indices);
      const mesh=new THREE.Mesh(geometry,this.materials.terrain);mesh.receiveShadow=true;group.add(mesh);tiles.push({left,start,heights,geometry,step});
    }
    const rocks=[[],[],[]];
    for(let i=0;i<44;i++){
      const id=start*17+i,x=(hash(id,3)-.5)*170,z=start+hash(id,7)*(finish-start),size=.08+Math.pow(hash(id,4),3)*1.5;
      if(Math.abs(x-racingLine(z,this.length))<3.5&&size>.4)continue;
      rocks[i%3].push({x,y:groundHeight(x,z,this.length)+size*.12,z,sx:size*(.7+hash(id,5)),sy:size*.55,sz:size,ry:hash(id)*6});
    }
    for(const h of this.hazards.filter(h=>h.z>=start&&h.z<finish&&h.type==='basalt'))rocks[h.seed%3].push({x:h.x,y:groundHeight(h.x,h.z,this.length)+h.height*.40,z:h.z,sx:h.radius,sy:h.height*.60,sz:h.radius,ry:hash(h.seed)*6});
    rocks.forEach((transforms,i)=>{if(transforms.length)group.add(instance(this.rockGeometries[i],this.materials.basalt,transforms));});
    for(let lane=0;lane<2;lane++)this.makeLavaStrip(group,start,finish,lane);
    const midZone=zoneAt((start+32)/WORLD_SCALE,this.length);
    if(midZone===3||zoneAt(start/WORLD_SCALE,this.length)===3)this.makeForestChunk(group,start,finish);
    if(midZone===4||zoneAt(start/WORLD_SCALE,this.length)===4)this.makeTubeChunk(group,start,finish);
    if(midZone===5||zoneAt(start/WORLD_SCALE,this.length)===5)this.makeVillageChunk(group,start,finish);
    this.makeLineMarkers(group,start,finish);
    const chunk={start,finish,tiles,group,hazards:this.hazards.filter(h=>h.z>=start&&h.z<finish)};
    this.record.chunks.set(start,chunk);this.record.group.add(group);this.chunks=[...this.record.chunks.values()];this.buildCount++;
  }
  makeDistantTerrain(record){
    const cols=90,rows=Math.ceil((this.end+160)/15),p=[],idx=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){const x=(i/cols-.5)*1050,z=-100+j/rows*(this.end+190);p.push(x,groundHeight(x,z,this.length)-3,z);}
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){if(-100+(j+1)/rows*(this.end+190)>this.end)continue;const a=j*(cols+1)+i,b=a+cols+1;idx.push(a,b,a+1,b,b+1,a+1);}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(idx);geo.computeVertexNormals();record.group.add(new THREE.Mesh(geo,this.materials.terrain));
  }
  makeLineMarkers(group,start,finish){
    const poles=[],flags=[],paint=[];
    for(const k of this.course.kickers){if(k.z<start||k.z>=finish)continue;
      for(const side of [-1,1]){const x=k.x+side*3.8,y=groundHeight(x,k.z,this.length);poles.push({x,y:y+1.1,z:k.z,sx:.045,sy:2.2,sz:.045});flags.push({x:x+side*.37,y:y+1.75,z:k.z,sx:.72,sy:.48,sz:.035,rz:side*.1});}
      for(let i=0;i<3;i++){const z=k.z-3.5-i*1.6;for(const side of [-1,1]){const x=k.x+side*.6;paint.push({x,y:groundHeight(x,z,this.length)+.035,z,sx:.09,sy:.025,sz:1.7,ry:side*.75,rx:.22});}}
    }
    // A pair of low pennants reads as a take-off point without fencing off the main line.
    for(const j of this.course.jumps){if(j.kind!=='lava'||j.z<start||j.z>=finish)continue;
      for(const side of [-1,1]){const x=j.x+side*6,z=j.z-j.halfWidth-5,y=groundHeight(x,z,this.length);poles.push({x,y:y+.9,z,sx:.04,sy:1.8,sz:.04});flags.push({x:x+side*.28,y:y+1.4,z,sx:.55,sy:.32,sz:.035});}
    }
    if(poles.length)group.add(instance(boxGeo,this.materials.steel,poles));
    if(flags.length)group.add(instance(boxGeo,this.materials.flag,flags));
    if(paint.length)group.add(instance(boxGeo,this.materials.flag,paint,false));
  }
  makeLavaStrip(group,start,finish,lane){
    const p=[],idx=[];
    for(let j=0;j<=64;j++){const z=start+(finish-start)*j/64,c=lavaLine(z,lane,this.length),w=lavaWidth(z,this.length,lane);for(const side of [-1,1]){const x=c+side*w*(.92+noise2(z*.5,lane)*.13);p.push(x,groundHeight(x,z,this.length)+.06,z);}}
    for(let i=0;i<64;i++){const a=i*2;idx.push(a,a+2,a+1,a+2,a+3,a+1);}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(idx);group.add(new THREE.Mesh(geo,this.materials.lava));
  }
  makeFissures(record){
    for(const section of record.course.jumps){
      if(section.kind!=='lava')continue;
      const p=[],idx=[];for(let j=0;j<=6;j++)for(let i=0;i<=64;i++){
        const x=routeCenter(section.z,this.length)-40+i/64*80,z=section.z+(j/6-.5)*section.halfWidth*2;p.push(x,groundHeight(x,z,this.length)+.08,z);
      }
      for(let j=0;j<6;j++)for(let i=0;i<64;i++){const a=j*65+i,b=a+65;idx.push(a,b,a+1,b,b+1,a+1);}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(idx);record.group.add(new THREE.Mesh(geo,this.materials.lava));
      if(section.slab){const geo=new THREE.CylinderGeometry(3.2,3.5,.6,10),slab=new THREE.Mesh(geo,this.materials.basalt);slab.position.set(section.x,groundHeight(section.x,section.z,this.length)+.34,section.z);slab.castShadow=slab.receiveShadow=true;slab.userData.home=slab.position.clone();record.group.add(slab);record.slabs.push(slab);}
    }
  }
  makeIslands(record){
    for(let i=0;i<7;i++){const x=(i-3)*370+hash(i,14)*100,z=this.end+650+hash(i,15)*800,width=160+hash(i,17)*300,height=60+hash(i,18)*210;const island=new THREE.Mesh(islandGeometry(width,height,width*.72,i*5),this.materials.basalt);island.position.set(x,-2,z);record.group.add(island);}
  }
  makeCrater(record){
    const y=18+(this.end-25)*.27-19;
    const lakeGeo=new THREE.CircleGeometry(34,64);lakeGeo.rotateX(-Math.PI/2);lakeGeo.scale(1,1,1.8);lakeGeo.translate(60,y,25);record.group.add(new THREE.Mesh(lakeGeo,this.materials.lava));
    const fountains=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.45,1),this.materials.glow,90);record.group.add(fountains);record.fountain=fountains;record.lakeY=y;
  }
  makeForestChunk(group,start,finish){
    const stems=[],branches=[],hazards=this.hazards.filter(h=>h.type==='tree'&&h.z>=start&&h.z<finish);
    for(let i=0;i<80;i++){
      const z=start+hash(start+i,61)*(finish-start);if(zoneAt(z/WORLD_SCALE,this.length)!==3)continue;const x=routeCenter(z,this.length)+(hash(start+i,66)-.5)*92;
      if(Math.abs(x-racingLine(z,this.length))<5)continue;hazards.push({x,z,height:3.5+hash(i+start,83)*8,radius:.17+hash(i,9)*.16});
    }
    const v1=new THREE.Vector3(),v2=new THREE.Vector3();
    for(const h of hazards){const y=groundHeight(h.x,h.z,this.length),lean=(hash(h.z,h.x)-.5)*.8;v1.set(h.x,y,h.z);v2.set(h.x+lean,y+h.height,h.z);tubeBetween(v1,v2,h.radius,stems);
      for(let k=0;k<3;k++){const side=k%2?-1:1,by=y+h.height*(.5+k*.13);v1.set(h.x,by,h.z);v2.set(h.x+side*(.8+h.height*.12),by+h.height*.18,h.z+(k-1)*.7);tubeBetween(v1,v2,h.radius*.45,branches);}
    }
    if(stems.length)group.add(matrixInstances(branchGeo,this.materials.pale,stems));if(branches.length)group.add(matrixInstances(branchGeo,this.materials.pale,branches));
    if(!this.record.goats.length){for(let i=0;i<5;i++)this.makeGoat(i);}
  }
  makeGoat(i){
    const goat=new THREE.Group(),body=new THREE.Mesh(new THREE.CapsuleGeometry(.24,.65,3,8),this.materials.pale);body.rotation.x=Math.PI/2;body.position.y=.65;goat.add(body);const head=new THREE.Mesh(new THREE.BoxGeometry(.24,.30,.40),this.materials.pale);head.position.set(0,.9,.52);goat.add(head);for(let k=0;k<4;k++){const leg=new THREE.Mesh(new THREE.CylinderGeometry(.045,.035,.47,5),this.materials.basalt);leg.position.set(k%2?.16:-.16,.25,k<2?.28:-.3);goat.add(leg);}for(const side of [-1,1]){const horn=new THREE.Mesh(new THREE.ConeGeometry(.04,.35,5),this.materials.basalt);horn.position.set(side*.09,1.12,.45);horn.rotation.x=-.35;goat.add(horn);}goat.userData={side:i%2?-1:1,offset:8+i*1.1,seed:i};this.record.group.add(goat);this.record.goats.push(goat);
  }
  makeTubeChunk(group,start,finish){
    const a=Math.max(start,this.end*4/7),b=Math.min(finish,this.end*5/7);if(b<=a)return;
    const p=[],idx=[],rows=Math.max(2,Math.ceil((b-a)/2.5)),sides=28;
    for(let j=0;j<=rows;j++)for(let i=0;i<=sides;i++){const angle=i/sides*Math.PI,z=a+j/rows*(b-a),radius=18+noise2(z*.08,4)*.7,center=routeCenter(z,this.length);p.push(center+Math.cos(angle)*radius,groundHeight(center,z,this.length)+Math.sin(angle)*radius,z);}
    for(let j=0;j<rows;j++)for(let i=0;i<sides;i++){if(Math.floor((a+j/rows*(b-a))/10)%4===1&&i>10&&i<17)continue;const va=j*(sides+1)+i,vb=va+sides+1;idx.push(va,va+1,vb,vb,va+1,vb+1);}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(idx);geo.computeVertexNormals();const tube=new THREE.Mesh(geo,this.materials.tube);tube.receiveShadow=true;group.add(tube);
    // Mineral seams follow the cave surface rather than artificial glowing hoops.
    const seams=[];for(let i=0;i<12;i++){const z=a+hash(start,i)*(b-a),angle=.25+hash(i,start)*2.65,radius=17.9;seams.push({x:routeCenter(z,this.length)+Math.cos(angle)*radius,y:groundHeight(routeCenter(z,this.length),z,this.length)+Math.sin(angle)*radius,z,sx:.045,sy:.035,sz:2+hash(i,9)*7,ry:.2});}
    group.add(instance(boxGeo,new THREE.MeshBasicMaterial({color:0x398e8c}),seams,false));
  }
  makeVillageChunk(group,start,finish){
    const walls=[],windows=[],roofs=[],doors=[],pillars=[];
    for(const h of this.hazards.filter(h=>h.type==='house'&&h.z>=start&&h.z<finish)){
      const y=groundHeight(h.x,h.z,this.length),height=h.height-1.9,w=h.width;
      walls.push({x:h.x,y:y+height/2,z:h.z,sx:w,sy:height,sz:w});
      const roofGeo=new THREE.CylinderGeometry(0,w*.79,1.9,4);roofGeo.rotateY(Math.PI/4);roofGeo.translate(h.x,y+height+.95,h.z);roofs.push(roofGeo);
      for(const side of [-1,1])for(let k=0;k<2;k++){windows.push({x:h.x+side*(w/2+.012),y:y+height*.62,z:h.z+(k-.5)*w*.45,sx:1,sy:1.1,sz:1,ry:side*Math.PI/2});pillars.push({x:h.x+side*(w/2+.025),y:y+height*.62,z:h.z+(k-.5)*w*.45,sx:.08,sy:1.3,sz:1.3});}
      doors.push({x:h.x,y:y+.95,z:h.z-w/2-.02,sx:.85,sy:1.9,sz:.04});
    }
    if(walls.length){group.add(instance(boxGeo,this.materials.wall,walls));group.add(instance(windowGeo,this.materials.glass,windows,false));group.add(instance(boxGeo,this.materials.pale,pillars));group.add(instance(boxGeo,this.materials.basalt,doors));const merged=mergeGeometries(roofs);roofs.forEach(g=>g.dispose());const roof=new THREE.Mesh(merged,this.materials.roof);roof.castShadow=roof.receiveShadow=true;group.add(roof);}
    const bus=this.hazards.find(h=>h.type==='bus'&&h.z>=start&&h.z<finish);if(bus)this.makeBus(group,bus);
    for(const side of [-1,1]){const a=Math.max(start,this.end*5/7+5),b=Math.min(finish,this.end*6/7-4);if(b>a){const pa=new THREE.Vector3(routeCenter(a,this.length)+side*5,groundHeight(routeCenter(a,this.length)+side*5,a,this.length)+.55,a),pb=new THREE.Vector3(routeCenter(b,this.length)+side*5,groundHeight(routeCenter(b,this.length)+side*5,b,this.length)+.55,b),matrices=[];tubeBetween(pa,pb,.075,matrices);group.add(matrixInstances(branchGeo,this.materials.steel,matrices));}}
    const bellZ=this.end*6/7-11;if(bellZ>=start&&bellZ<finish){const x=routeCenter(bellZ,this.length)+29,y=groundHeight(x,bellZ,this.length);group.add(instance(boxGeo,this.materials.wall,[{x,y:y+7,z:bellZ,sx:4,sy:14,sz:4}]));const roof=new THREE.Mesh(new THREE.ConeGeometry(3.3,4,4),this.materials.roof);roof.position.set(x,y+16,bellZ);roof.rotation.y=Math.PI/4;group.add(roof);const bell=new THREE.Mesh(new THREE.CylinderGeometry(.45,.75,.8,16),this.materials.steel);bell.position.set(x,y+12,bellZ-2.05);group.add(bell);this.record.bell=bell;}
  }
  makeBus(group,h){
    const y=groundHeight(h.x,h.z,this.length),bus=new THREE.Group();bus.position.set(h.x,y,h.z);
    bus.add(instance(boxGeo,new THREE.MeshStandardMaterial({color:0xa48d59,roughness:.8}),[{x:0,y:1.5,z:0,sx:3,sy:2.6,sz:9}]));
    const windows=[];for(const side of [-1,1])for(let i=0;i<6;i++)windows.push({x:side*1.51,y:2.0,z:-3.3+i*1.3,sx:.025,sy:.95,sz:1});windows.push({x:0,y:2.0,z:-4.51,sx:2.6,sy:1.0,sz:.025});bus.add(instance(boxGeo,this.materials.glass,windows));
    for(const side of [-1,1])for(const z of [-3,3]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,.18,12),this.materials.basalt);wheel.rotation.z=Math.PI/2;wheel.position.set(side*1.5,.5,z);bus.add(wheel);}group.add(bus);
  }
  makeShip(record){
    const ship=new THREE.Group();ship.position.set(0,0,this.end+50);record.group.add(ship);record.ship=ship;
    ship.add(instance(boxGeo,this.materials.steel,[{x:0,y:-1,z:0,sx:23,sy:8,sz:42},{x:0,y:3.3,z:0,sx:23.5,sy:.6,sz:42},{x:-11.4,y:4.15,z:0,sx:.10,sy:1,sz:41},{x:11.4,y:4.15,z:0,sx:.10,sy:1,sz:41}]));
    ship.add(instance(boxGeo,this.materials.pale,[{x:0,y:7.3,z:12,sx:12,sy:7.5,sz:8},{x:0,y:12,z:13,sx:13.5,sy:.4,sz:9.5}]));
    ship.add(instance(boxGeo,this.materials.glass,[{x:0,y:9.2,z:7.97,sx:10.8,sy:1.6,sz:.05},{x:-6.01,y:9.2,z:12,sx:.04,sy:1.6,sz:7},{x:6.01,y:9.2,z:12,sx:.04,sy:1.6,sz:7}]));
    const deckMark=new THREE.Mesh(new THREE.RingGeometry(3.7,3.80,64),new THREE.MeshBasicMaterial({color:0xd4c7a4}));deckMark.rotation.x=-Math.PI/2;deckMark.position.set(0,3.62,-6);ship.add(deckMark);
    const mast=new THREE.Mesh(new THREE.CylinderGeometry(.10,.16,17,8),this.materials.steel);mast.position.set(0,17,14);ship.add(mast);
    const cable=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,21,8),this.materials.basalt);cable.rotation.z=Math.PI/2;cable.position.set(0,3.85,2);ship.add(cable);
    for(const side of [-1,1]){const winch=new THREE.Mesh(new THREE.CylinderGeometry(.65,.65,1.0,16),this.materials.steel);winch.rotation.z=Math.PI/2;winch.position.set(side*10,4.1,2);ship.add(winch);}
  }
  makeBombPool(){
    this.bombs=[];
    for(let i=0;i<6;i++){const mesh=new THREE.Mesh(this.rockGeometries[0],this.materials.ember);mesh.scale.setScalar(1.1);mesh.castShadow=true;mesh.visible=false;
      const marker=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:0xff8a43,transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false}));marker.rotation.x=-Math.PI/2;marker.visible=false;this.scene.add(mesh,marker);this.bombs.push({mesh,marker,phase:'idle',age:0,x:0,z:0,hit:false});}
    this.nextBomb=2;this.ramps=[];
  }
  makeParticles(){
    this.dustCount=420;this.dustPositions=new Float32Array(this.dustCount*3);this.dustLife=new Float32Array(this.dustCount);this.dustVelocity=new Float32Array(this.dustCount*3);this.dustIndex=0;
    for(let i=1;i<this.dustPositions.length;i+=3)this.dustPositions[i]=-10000;
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(this.dustPositions,3).setUsage(THREE.DynamicDrawUsage));
    const canvas=document.createElement('canvas');canvas.width=canvas.height=32;const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(16,16,1,16,16,16);gradient.addColorStop(0,'rgba(255,255,255,.7)');gradient.addColorStop(.3,'rgba(255,255,255,.25)');gradient.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,32,32);
    this.dust=new THREE.Points(geo,new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uHeight:{value:innerHeight}},vertexShader:`uniform float uHeight;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(.36*uHeight*projectionMatrix[1][1]/max(1.,-mv.z),1.,48.);}`,fragmentShader:`void main(){float r=length(gl_PointCoord-vec2(.5))*2.;if(r>1.)discard;gl_FragColor=vec4(vec3(.22,.21,.23),pow(1.-r,2.4)*.25);}`}));this.dust.frustumCulled=false;this.scene.add(this.dust);
    const embers=new Float32Array(80*3);for(let i=0;i<80;i++){embers[i*3]=(hash(i,1)-.5)*70;embers[i*3+1]=hash(i,2)*24;embers[i*3+2]=(hash(i,3)-.5)*90;}const eGeo=new THREE.BufferGeometry();eGeo.setAttribute('position',new THREE.BufferAttribute(embers,3));this.embers=new THREE.Points(eGeo,new THREE.PointsMaterial({color:0xffa15a,size:.045,transparent:true,opacity:.7,depthWrite:false}));this.scene.add(this.embers);
    this.trackPositions=new Float32Array(900*12);this.trackIndex=0;const trackGeo=new THREE.BufferGeometry();trackGeo.setAttribute('position',new THREE.BufferAttribute(this.trackPositions,3).setUsage(THREE.DynamicDrawUsage));this.tracks=new THREE.LineSegments(trackGeo,new THREE.LineBasicMaterial({color:0x100f15,transparent:true,opacity:.5}));this.tracks.frustumCulled=false;this.scene.add(this.tracks);this.lastTrack=null;
  }
  emitDust(p,steer,speed){
    for(let k=0;k<1+Math.floor(Math.abs(steer)*4);k++){const i=this.dustIndex++%this.dustCount,o=i*3;this.dustPositions[o]=p.x+(Math.random()-.5)*.6;this.dustPositions[o+1]=p.y+.10;this.dustPositions[o+2]=p.z-.5;this.dustLife[i]=.5+Math.random()*1.1;this.dustVelocity[o]=-steer*4+(Math.random()-.5)*2;this.dustVelocity[o+1]=.5+Math.random()*1.5;this.dustVelocity[o+2]=-speed*.13;}
    if(this.lastTrack&&this.lastTrack.distanceTo(p)<2){const o=(this.trackIndex++%900)*12;for(let side=0;side<2;side++){const dx=(side?1:-1)*.19;this.trackPositions.set([this.lastTrack.x+dx,this.lastTrack.y+.028,this.lastTrack.z,p.x+dx,p.y+.028,p.z],o+side*6);}this.tracks.geometry.attributes.position.needsUpdate=true;}
    if(!this.lastTrack)this.lastTrack=new THREE.Vector3();this.lastTrack.copy(p);
  }
  surfaceHeight(x,z){
    let height=groundHeight(x,z,this.length);
    for(const slab of this.slabs){const home=slab.userData.home;if(Math.abs(x-home.x)<3&&Math.abs(z-home.z)<3.1)height=Math.max(height,slab.position.y+.3+(x-home.x)*Math.sin(slab.rotation.z)+(z-home.z)*Math.sin(slab.rotation.x));}
    for(const h of this.hazards)if(h.type==='house'){const r=Math.max(Math.abs(x-h.x),Math.abs(z-h.z))/(h.width*.5);if(r<1)height=Math.max(height,groundHeight(h.x,h.z,this.length)+h.height-1.9*r);}
    return height;
  }
  update(time,dt,p,ashZ,camera,active,speed=20){
    this.time=time;const z=p.z+this.origin;this.sky.position.copy(camera.position);this.sky.material.uniforms.uTime.value=time;this.ocean.material.uniforms.uTime.value=time;this.materials.lava.uniforms.uTime.value=time;
    const pressure=1-smooth(8,70,z-ashZ);this.ashPressure=pressure;
    this.sunLight.position.set(p.x-90,p.y+95,p.z+130);this.sunLight.target.position.set(p.x,p.y,p.z+12);this.sunLight.intensity=this.daySun*(1-pressure*.7);this.ambient.intensity=this.dayAmbient*(1-pressure*.45);
    this.lavaLight.position.set(lavaLine(z,0,this.length),p.y+1,p.z+3);this.riderLight.position.set(p.x-2,p.y+3,p.z-3);
    this.cloudPosition.set(routeCenter(ashZ,this.length),groundHeight(0,ashZ,this.length)+18,ashZ-this.origin-70);
    // Keep the eruption plume anchored to the crater lake.
    this.plumePosition.set(61,this.record.lakeY+45,25-this.origin);
    this.embers.position.set(p.x,p.y,p.z);this.embers.rotation.y=time*.015;
    for(let i=0;i<this.dustCount;i++){const o=i*3;if(this.dustLife[i]>0){this.dustLife[i]-=dt;for(let a=0;a<3;a++)this.dustPositions[o+a]+=this.dustVelocity[o+a]*dt;}else this.dustPositions[o+1]=-10000;}this.dust.geometry.attributes.position.needsUpdate=true;
    if(this.framesSinceStream++%12===0)this.ensure(z);
    if(this.record.fountain){for(let i=0;i<90;i++){const t=(time*.36+hash(i,27))%1,angle=hash(i,14)*Math.PI*2,r=hash(i,15)*13;dummy.position.set(60+Math.cos(angle)*t*r,this.record.lakeY+1+t*(1-t)*(28+hash(i,4)*45),25+Math.sin(angle)*t*r);dummy.rotation.set(t*5,angle,t*6);dummy.scale.setScalar(.12+hash(i)*.38);dummy.updateMatrix();this.record.fountain.setMatrixAt(i,dummy.matrix);}this.record.fountain.instanceMatrix.needsUpdate=true;}
    for(const goat of this.goats){const d=goat.userData,gz=clamp(z+10+d.seed*3,this.end*3/7+6,this.end*4/7-4),gx=racingLine(gz,this.length)+d.side*d.offset;goat.position.set(gx,groundHeight(gx,gz,this.length)+Math.abs(Math.sin(time*9+d.seed))*.13,gz);goat.rotation.y=Math.sin(time*.6+d.seed)*.08;for(let i=2;i<6;i++)goat.children[i].rotation.x=Math.sin(time*12+i*Math.PI)*.55;goat.visible=z>this.end*3/7-50&&z<this.end*4/7+15;}
    if(this.record.bell)this.record.bell.rotation.z=Math.sin(time*1.6)*.15;
    if(active&&zoneAt(z/WORLD_SCALE,this.length)===1){this.nextBomb-=dt;if(this.nextBomb<0){const bomb=this.bombs.find(b=>b.phase==='idle'||b.age>5);if(bomb){bomb.phase='fall';bomb.age=0;bomb.x=p.x+(hash(time,2)-.5)*8;bomb.z=Math.min(this.end*2/7-2,z+speed*1.6);this.nextBomb=1.9;}}}
    for(const bomb of this.bombs){bomb.hit=false;if(bomb.phase==='idle'){bomb.mesh.visible=bomb.marker.visible=false;continue;}bomb.age+=dt;const y=groundHeight(bomb.x,bomb.z,this.length),t=bomb.age/1.65;
      bomb.mesh.visible=t<1;bomb.marker.visible=bomb.age<5;bomb.mesh.position.set(bomb.x,y+Math.max(0,58*(1-t*t)),bomb.z-this.origin);bomb.mesh.rotation.set(time,time*.7,0);bomb.marker.position.set(bomb.x,y+.09,bomb.z-this.origin);bomb.marker.scale.setScalar(t<1?1+Math.sin(t*20)*.06:1.25);bomb.marker.material.opacity=t<1?.45:.18;
      if(t>=1&&bomb.phase==='fall'){bomb.phase='impact';bomb.hit=true;this.ramps.push({x:bomb.x,z:bomb.z,used:false});if(this.ramps.length>6)this.ramps.shift();}
    }
  }
  setTime(index){const night=index===1?.5:index===2?1:0;this.sky.material.uniforms.uNight.value=night;this.ocean.material.uniforms.uNight.value=night;this.daySun=3.1-night*2.7;this.dayAmbient=1.65-night*.85;this.scene.fog.color.set(index===0?0x69727e:index===1?0x4e6480:0x202b43);}
  shiftOrigin(amount){this.origin+=amount;this.root.position.z-=amount;for(let i=2;i<this.dustPositions.length;i+=3)this.dustPositions[i]-=amount;for(let i=2;i<this.trackPositions.length;i+=3)this.trackPositions[i]-=amount;this.tracks.geometry.attributes.position.needsUpdate=true;if(this.lastTrack)this.lastTrack.z-=amount;}
  resetEffects(){this.origin=0;this.root.position.z=0;this.dustLife.fill(0);this.trackPositions.fill(0);this.tracks.geometry.attributes.position.needsUpdate=true;this.trackIndex=0;this.lastTrack=null;this.ramps=[];this.nextBomb=2;for(const b of this.bombs)b.phase='idle';for(const slab of this.slabs){slab.position.copy(slab.userData.home);slab.rotation.set(0,0,0);}}
}
