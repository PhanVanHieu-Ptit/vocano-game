import * as THREE from 'three';
import {WORLD_SCALE,routeCenter,groundHeight,isLava} from './core.js';

export function sparkLayout(length,variant,hazards=[]){
  const end=length*WORLD_SCALE,items=[];
  for(let trail=0;trail<7;trail++){
    const start=15+trail*(end-58)/7;
    const side=(trail+variant)%2?1:-1;
    for(let i=0;i<3;i++){
      const z=start+i*6;
      const preferred=trail===0?side*i*1.5:side*(4+i*.8);
      const candidates=[preferred,preferred*.5,0,-preferred];
      const offset=candidates.find(offset=>{
        const x=routeCenter(z,length)+offset;
        return !isLava(x,z,length)&&hazards.every(h=>Math.hypot(x-h.x,z-h.z)>h.radius+2.5);
      });
      if(offset===undefined)continue;
      const x=routeCenter(z,length)+offset;
      items.push({id:items.length,x,z,y:groundHeight(x,z,length)+1.15,collected:false});
    }
  }
  return items;
}

export class Sparks{
  constructor(scene){
    this.root=new THREE.Group();scene.add(this.root);
    this.geometry=new THREE.OctahedronGeometry(.5);
    this.material=new THREE.MeshBasicMaterial({color:0x80f5dc});
    this.haloGeometry=new THREE.TorusGeometry(.85,.025,4,24);
    this.haloMaterial=new THREE.MeshBasicMaterial({color:0x80f5dc,transparent:true,opacity:.45});
    this.meshes=[];this.items=[];
  }
  reset(length,variant,hazards){
    this.items=sparkLayout(length,variant,hazards);
    while(this.meshes.length<this.items.length){
      const group=new THREE.Group(),diamond=new THREE.Mesh(this.geometry,this.material),halo=new THREE.Mesh(this.haloGeometry,this.haloMaterial);
      group.add(diamond,halo);this.root.add(group);this.meshes.push(group);
    }
    this.meshes.forEach((mesh,i)=>{mesh.visible=!!this.items[i];});
  }
  collect(x,y,z){
    let count=0;
    for(const item of this.items)if(!item.collected&&Math.abs(z-item.z)<2.2&&Math.abs(x-item.x)<2&&Math.abs(y+.7-item.y)<2.5){item.collected=true;count++;}
    return count;
  }
  update(time,origin,z){
    this.root.position.z=-origin;
    this.meshes.forEach((mesh,i)=>{
      const item=this.items[i];mesh.visible=!!item&&!item.collected&&item.z>z-5&&item.z<z+170;
      if(!mesh.visible)return;
      mesh.position.set(item.x,item.y+Math.sin(time*2.6+i)*.16,item.z);
      mesh.children[0].rotation.set(time*.6,time*1.8+i,Math.PI/8);
      mesh.children[1].rotation.y=time*.8;
    });
  }
}
