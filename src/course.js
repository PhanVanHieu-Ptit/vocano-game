import {WORLD_SCALE,hash,groundHeight,routeCenter,racingLine,turnSections,jumpSections,kickerSections,zoneAt} from './core.js';

export function makeCourse(length) {
  const end=length*WORLD_SCALE,hazards=[],roofs=[],rails=[];
  // Broken clusters sit beside an open main line. Risky side lines offer jumps and near misses.
  turnSections(length).forEach((turn,row)=>{
    const center=routeCenter(turn.z,length),gap=racingLine(turn.z,length);
    for(let i=0;i<9;i++) {
      const x=center+(i-4)*7;
      if(Math.abs(x-gap)<8.5||Math.abs(x-center)<7.5)continue;
      const radius=2.2+hash(row,i)*.75,z=turn.z+(hash(row+17,i)-.5)*3;
      hazards.push({id:`gate-${row}-${i}`,type:'basalt',x,z,radius,height:radius*1.35,seed:row*13+i});
    }
  });
  for(let i=0;i<(length>2000?170:64);i++) {
    const z=40+hash(i,72)*(end-55),center=routeCenter(z,length),x=center+(hash(i,43)-.5)*80;
    if(z<end*.07||Math.abs(x-center)<7||[-8,0,8].some(d=>Math.abs(x-racingLine(z+d,length))<7)||jumpSections(length).some(s=>Math.abs(s.z-z)<12)||kickerSections(length).some(k=>Math.abs(k.z-z)<12&&Math.abs(k.x-x)<7))continue;
    const zone=zoneAt(z/WORLD_SCALE,length);if(zone===4)continue;
    hazards.push({id:`scatter-${i}`,type:zone===3?'tree':'basalt',x,z,radius:zone===3?.35:.7+hash(i,4)*1.4,height:zone===3?5+hash(i,5)*4:1+hash(i,5)*2.5,seed:i+400});
  }
  const villageStart=end*5/7,villageEnd=end*6/7;
  for(let i=0;i<12;i++) {
    const z=villageStart+7+hash(i,84)*(villageEnd-villageStart-14),side=i%2?-1:1,x=routeCenter(z,length)+side*(15+hash(i,28)*14),width=4+hash(i,65)*2,height=3.2+hash(i,47)*3;
    hazards.push({id:`house-${i}`,type:'house',x,z,radius:width*.58,height:height+1.9,width,seed:i});
    roofs.push({x,z,width,height:height+1.1,y:groundHeight(x,z,length)+height+1.1});
  }
  const busZ=villageStart+(villageEnd-villageStart)*.55,busX=routeCenter(busZ,length)-12;
  hazards.push({id:'bus',type:'bus',x:busX,z:busZ,radius:1.8,halfZ:4.5,height:3.1});
  for(const side of [-1,1])rails.push({x:side*5,start:villageStart+5,end:villageEnd-4});
  return {length,end,hazards,roofs,rails,jumps:jumpSections(length),kickers:kickerSections(length)};
}

export function hitsHazard(x,y,z,h,length) {
  if(Math.abs(z-h.z)>(h.halfZ||h.radius)+.95)return false;
  if(y>groundHeight(h.x,h.z,length)+h.height+.15)return false;
  if(h.type==='house'){const r=Math.max(Math.abs(x-h.x),Math.abs(z-h.z))/(h.width*.5);if(r<=1&&y>=groundHeight(h.x,h.z,length)+h.height-1.9*r-.12)return false;}
  if(h.halfZ)return Math.abs(x-h.x)<h.radius+.22;
  return Math.hypot(Math.max(0,Math.abs(x-h.x)-.20),Math.max(0,Math.abs(z-h.z)-.78))<h.radius+.10;
}
