import * as THREE from 'three';
import { damp, BOARDS, SUITS } from './core.js';

const up=new THREE.Vector3(0,1,0),a=new THREE.Vector3(),b=new THREE.Vector3(),mid=new THREE.Vector3();
function mesh(geometry,material,parent,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;}
export class Rider {
  constructor(scene) {
    this.root=new THREE.Group();this.root.rotation.order='YXZ';scene.add(this.root);this.pose=new THREE.Group();this.root.add(this.pose);
    this.orange=new THREE.MeshStandardMaterial({color:0xed7135,roughness:.84});this.dark=new THREE.MeshStandardMaterial({color:0x292e33,roughness:.8});this.white=new THREE.MeshStandardMaterial({color:0xe4e1d9,roughness:.5});this.steel=new THREE.MeshStandardMaterial({color:0x8e9c9f,metalness:.8,roughness:.3});this.wood=new THREE.MeshStandardMaterial({color:0xbe8d5d,roughness:.88});
    const boardShape=new THREE.Shape();boardShape.moveTo(-.23,-.7);boardShape.quadraticCurveTo(-.25,-1.03,0,-1.08);boardShape.quadraticCurveTo(.25,-1.03,.23,-.7);boardShape.lineTo(.23,.7);boardShape.quadraticCurveTo(.25,1.1,0,1.15);boardShape.quadraticCurveTo(-.25,1.1,-.23,.7);boardShape.closePath();
    const boardGeo=new THREE.ExtrudeGeometry(boardShape,{depth:.065,bevelEnabled:true,bevelSize:.035,bevelThickness:.025,bevelSegments:2,steps:1,curveSegments:8});boardGeo.rotateX(Math.PI/2);
    this.board=mesh(boardGeo,this.wood,this.pose,0,.075,0);const base=mesh(boardGeo,this.steel,this.pose,0,.015,0);base.scale.set(1.025,.45,1.01);
    for(let i=0;i<9;i++){const scratch=mesh(new THREE.BoxGeometry(.003,.002,.18+Math.random()*.25),this.dark,this.pose,(Math.random()-.5)*.35,.083,(Math.random()-.5)*1.5);scratch.rotation.y=.1;}
    this.boots=[];for(const side of [-1,1]){const boot=mesh(new THREE.BoxGeometry(.23,.19,.38),this.dark,this.pose,side*.075,.18,side*.48);boot.rotation.y=.75;this.boots.push(boot);const strap=mesh(new THREE.BoxGeometry(.26,.06,.12),this.steel,boot,0,.09,-.04);strap.rotation.x=-.2;}
    this.hips=mesh(new THREE.SphereGeometry(1,12,8),this.orange,this.pose,0,1,0);this.hips.scale.set(.27,.19,.2);
    this.torso=new THREE.Group();this.pose.add(this.torso);
    const jacket=mesh(new THREE.CapsuleGeometry(.23,.31,4,12),this.orange,this.torso,0,.20,0);jacket.scale.set(1,.95,.72);
    mesh(new THREE.BoxGeometry(.40,.035,.33),this.dark,this.torso,0,-.02,0);
    mesh(new THREE.BoxGeometry(.018,.45,.025),this.dark,this.torso,0,.21,.17);
    mesh(new THREE.BoxGeometry(.07,.10,.015),this.white,this.torso,-.12,.29,.16);
    this.pack=mesh(new THREE.BoxGeometry(.31,.39,.18),this.dark,this.torso,0,.22,-.23);
    for(const side of [-1,1]){mesh(new THREE.BoxGeometry(.035,.42,.02),this.dark,this.torso,side*.17,.22,.16);mesh(new THREE.BoxGeometry(.03,.38,.02),this.orange,this.pack,side*.11,0,-.1);}
    const rope=mesh(new THREE.TorusGeometry(.105,.018,5,16),new THREE.MeshStandardMaterial({color:0xbcae83,roughness:1}),this.pack,.12,-.10,-.12);rope.rotation.y=.2;rope.scale.set(1,1.4,1);
    this.head=new THREE.Group();this.torso.add(this.head);this.head.position.set(0,.60,.04);
    mesh(new THREE.SphereGeometry(.205,18,14),this.white,this.head);
    const visorMat=new THREE.MeshStandardMaterial({color:0x5b9ba4,metalness:.95,roughness:.13,emissive:0x223b41,emissiveIntensity:.3});
    const visor=mesh(new THREE.SphereGeometry(.208,16,10,0,Math.PI*2,Math.PI*.36,Math.PI*.3),visorMat,this.head,0,-.005,.02);visor.scale.set(1.02,.85,1.05);
    const mask=mesh(new THREE.SphereGeometry(.12,10,8),this.dark,this.head,0,-.12,.155);mask.scale.set(1,.7,.65);
    for(const side of [-1,1]){const filter=mesh(new THREE.CylinderGeometry(.045,.05,.04,8),this.steel,this.head,side*.09,-.12,.18);filter.rotation.x=Math.PI/2;}
    mesh(new THREE.BoxGeometry(.04,.035,.28),this.orange,this.head,0,.2,0);
    this.limbs={};for(const name of ['thighL','thighR','shinL','shinR','upperL','upperR','foreL','foreR'])this.limbs[name]=mesh(new THREE.CapsuleGeometry(name.startsWith('thigh')?.105:name.startsWith('shin')?.085:.065,1,3,8),this.orange,this.pose);
    this.knees=[];for(let i=0;i<2;i++){const knee=mesh(new THREE.SphereGeometry(.10,10,8),this.dark,this.pose);knee.scale.set(1,1,.5);this.knees.push(knee);}
    this.gloves=[];for(const side of [-1,1]){const glove=new THREE.Group();this.pose.add(glove);mesh(new THREE.BoxGeometry(.12,.08,.14),this.dark,glove);for(let i=0;i<5;i++){const finger=mesh(new THREE.CapsuleGeometry(.013,i===0?.05:.07,2,4),this.dark,glove,(i-2)*.024,-.015,i===0?.0:.09);finger.rotation.x=Math.PI/2;if(i===0){finger.position.x=-.075;finger.rotation.z=.6;}}this.gloves.push(glove);}
    // A soft contact shadow keeps the board grounded without expensive moving shadow maps.
    const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,3,32,32,31);g.addColorStop(0,'#00000099');g.addColorStop(1,'#00000000');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    this.shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.5,3.2),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));this.shadow.rotation.x=-Math.PI/2;scene.add(this.shadow);
    this.crouch=0;this.lean=0;this.squash=0;
  }
  segment(name,from,to){const m=this.limbs[name];a.set(...from);b.set(...to);mid.copy(a).add(b).multiplyScalar(.5);m.position.copy(mid);m.quaternion.setFromUnitVectors(up,b.sub(a).normalize());m.scale.y=a.distanceTo(mid)*2/1.14;}
  update(dt,state,time){
    this.root.position.copy(state.position);this.crouch=damp(this.crouch,state.crouch?1:0,10,dt);this.lean=damp(this.lean,state.steer,8,dt);this.squash=damp(this.squash,0,8,dt);
    const crouch=this.crouch*.31+this.squash*.16,bob=state.grounded?Math.sin(time*17)*Math.min(state.speed/25,1)*.018:0,hipY=.99-crouch+bob;
    this.root.rotation.y=-this.lean*.37+(state.spin||0);this.root.rotation.x=.23+(state.flip||0);this.root.rotation.z=this.lean*.18;
    this.hips.position.set(this.lean*.1,hipY,-.08-this.crouch*.12);
    this.torso.position.set(this.lean*.1,hipY+.05,-.06);this.torso.rotation.x=.15+this.crouch*.38;this.torso.rotation.z=-this.lean*.15;
    this.head.rotation.y=state.lookBack?Math.sin(time)*.35+1.7:this.lean*.2;
    for(let i=0;i<2;i++){const side=i?1:-1,footZ=side*.48,kneeX=side*.16+this.lean*.15,kneeY=.55-crouch*.3,kneeZ=footZ+.12;
      this.segment(i?'thighR':'thighL',[side*.16+this.lean*.1,hipY,-.08],[kneeX,kneeY,kneeZ]);this.segment(i?'shinR':'shinL',[kneeX,kneeY,kneeZ],[side*.075,.25,footZ]);this.knees[i].position.set(kneeX,kneeY,kneeZ+.075);
      const shoulder=[side*.24+this.lean*.1,hipY+.4,-.04],elbow=[side*(.43-this.crouch*.12)+this.lean*.13,hipY+.15,.02+this.crouch*.15],hand=[side*(.54-this.crouch*.2)+this.lean*.15,hipY+.08,.18+this.crouch*.2];
      if(state.grab&&i===0){elbow[0]=-.28;elbow[1]=.5;hand[0]=-.22;hand[1]=.16;hand[2]=.1;}
      this.segment(i?'upperR':'upperL',shoulder,elbow);this.segment(i?'foreR':'foreL',elbow,hand);this.gloves[i].position.set(...hand);this.gloves[i].rotation.z=side*.25;
    }
    this.shadow.position.set(state.position.x,state.ground+.04,state.position.z);this.shadow.material.opacity=state.grounded?.7:Math.max(.05,.5-(state.position.y-state.ground)*.05);this.shadow.scale.setScalar(1+Math.max(0,state.position.y-state.ground)*.1);
  }
  equip(save){this.orange.color.set(SUITS[save.suit].color);this.wood.color.set(BOARDS[save.board].color);}
}
