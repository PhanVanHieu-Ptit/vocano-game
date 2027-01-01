import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {damp,BOARDS,SUITS,clamp} from './core.js';

const up=new THREE.Vector3(0,1,0),a=new THREE.Vector3(),b=new THREE.Vector3(),delta=new THREE.Vector3(),axis=new THREE.Vector3(),bend=new THREE.Vector3();
function mesh(geometry,material,parent,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m;}
function fabricTexture(){const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d'),image=ctx.createImageData(128,128);for(let i=0;i<128*128;i++){const v=214+Math.random()*35+(i%2)*5;image.data.set([v,v,v,255],i*4);}ctx.putImageData(image,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);t.colorSpace=THREE.SRGBColorSpace;return t;}
function woodTexture(){const c=document.createElement('canvas');c.width=128;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='#c5b79e';ctx.fillRect(0,0,128,512);for(let i=0;i<90;i++){ctx.strokeStyle=`rgba(61,39,22,${.025+Math.random()*.07})`;ctx.beginPath();const x=Math.random()*128;ctx.moveTo(x,0);ctx.bezierCurveTo(x+8,140,x-7,350,x+2,512);ctx.stroke();}for(let i=0;i<60;i++){ctx.strokeStyle=Math.random()>.5?'#ddd0b566':'#32291e66';ctx.lineWidth=.5;const x=Math.random()*128,y=Math.random()*512;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(Math.random()-.5)*4,y+15+Math.random()*55);ctx.stroke();}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function visorEnvironment(){const c=document.createElement('canvas');c.width=256;c.height=128;const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,0,128);g.addColorStop(0,'#203653');g.addColorStop(.43,'#9fb5c5');g.addColorStop(.51,'#ffbd7b');g.addColorStop(.55,'#344453');g.addColorStop(1,'#121824');ctx.fillStyle=g;ctx.fillRect(0,0,256,128);const t=new THREE.CanvasTexture(c);t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;return t;}
function knee(hip,foot){
  const h=new THREE.Vector3(...hip),f=new THREE.Vector3(...foot);axis.copy(h).sub(f);const d=clamp(axis.length(),.05,.915);axis.normalize();const along=(.46*.46-.47*.47+d*d)/(2*d),height=Math.sqrt(Math.max(0,.46*.46-along*along));bend.set(0,.12,1).addScaledVector(axis,-axis.dot(new THREE.Vector3(0,.12,1))).normalize();return f.addScaledVector(axis,along).addScaledVector(bend,height).toArray();
}

export class Rider{
  constructor(scene){
    this.scene=scene;this.root=new THREE.Group();this.root.rotation.order='YXZ';this.pose=new THREE.Group();this.root.add(this.pose);scene.add(this.root);
    const fabric=fabricTexture();this.orange=new THREE.MeshStandardMaterial({color:0xeb753c,map:fabric,roughness:.89});this.dark=new THREE.MeshStandardMaterial({color:0x171c23,roughness:.78});this.white=new THREE.MeshStandardMaterial({color:0xe3e6e5,roughness:.40});this.steel=new THREE.MeshStandardMaterial({color:0x91a2ad,metalness:.83,roughness:.30});this.worn=new THREE.MeshStandardMaterial({color:0x805d48,map:fabric,roughness:1});
    this.wood=new THREE.MeshStandardMaterial({color:0xbe8d5d,map:woodTexture(),roughness:.78});this.board=new THREE.Group();this.pose.add(this.board);
    const shape=new THREE.Shape();shape.moveTo(-.235,-.78);shape.quadraticCurveTo(-.25,-1.05,0,-1.10);shape.quadraticCurveTo(.25,-1.05,.235,-.78);shape.lineTo(.235,.77);shape.quadraticCurveTo(.25,1.08,0,1.14);shape.quadraticCurveTo(-.25,1.08,-.235,.77);shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:true,bevelSize:.017,bevelThickness:.015,bevelSegments:2,curveSegments:12});geo.rotateX(Math.PI/2);const boardPositions=geo.attributes.position,boardUV=geo.attributes.uv;for(let i=0;i<boardPositions.count;i++)boardUV.setXY(i,(boardPositions.getX(i)+.26)/.52,(boardPositions.getZ(i)+1.12)/2.28);boardUV.needsUpdate=true;this.boardSkin=mesh(geo,this.wood,this.board,0,.055,0);const base=mesh(geo,this.steel,this.board,0,.012,0);base.scale.set(1.025,.65,1.01);
    for(const side of [-1,1])for(const z of [-.52,.48]){const bolt=mesh(new THREE.CylinderGeometry(.017,.017,.012,8),this.steel,this.board,side*.14,.073,z);bolt.rotation.y=.4;}
    this.boots=[];for(const side of [-1,1]){const boot=new THREE.Group();boot.position.set(side*.06,.18,side*.47);boot.rotation.y=.78;this.pose.add(boot);mesh(new RoundedBoxGeometry(.18,.22,.31,2,.025),this.dark,boot,0,.015,0);mesh(new RoundedBoxGeometry(.19,.045,.32,2,.01),this.steel,boot,0,-.095,0);for(let i=0;i<2;i++)mesh(new THREE.BoxGeometry(.18,.035,.045),this.steel,boot,0,.11,-.055+i*.10);this.boots.push(boot);}
    this.hips=mesh(new THREE.SphereGeometry(1,20,12),this.orange,this.pose);this.hips.scale.set(.205,.135,.16);
    this.torso=new THREE.Group();this.pose.add(this.torso);this.jacket=this.torso;
    const points=[[-.04,.185],[.02,.205],[.13,.185],[.30,.215],[.38,.235],[.44,.20],[.47,.135]].map(([y,r])=>new THREE.Vector2(r,y));const jacket=mesh(new THREE.LatheGeometry(points,24),this.orange,this.torso,0,0,0);jacket.scale.z=.73;
    mesh(new RoundedBoxGeometry(.37,.035,.31,1,.01),this.dark,this.torso,0,.015,0);
    mesh(new THREE.BoxGeometry(.012,.37,.012),this.dark,this.torso,0,.235,.155);mesh(new THREE.BoxGeometry(.065,.082,.012),this.white,this.torso,-.105,.315,.155);
    this.pack=mesh(new RoundedBoxGeometry(.30,.36,.155,2,.045),this.dark,this.torso,0,.23,-.218);
    for(const side of [-1,1]){const strap=mesh(new THREE.BoxGeometry(.031,.39,.025),this.dark,this.torso,side*.145,.22,.155);strap.rotation.z=side*.10;mesh(new THREE.BoxGeometry(.039,.043,.03),this.steel,this.torso,side*.16,.17,.17);mesh(new THREE.BoxGeometry(.025,.29,.02),this.orange,this.pack,side*.10,0,-.087);}
    const rope=new THREE.Group();this.pack.add(rope);rope.position.set(.105,-.075,-.10);for(let i=0;i<3;i++){const loop=mesh(new THREE.TorusGeometry(.074+i*.005,.010,5,20),new THREE.MeshStandardMaterial({color:0xb5ab8b,roughness:1}),rope,i*.007,0,-i*.008);loop.scale.y=1.5;}
    this.head=new THREE.Group();this.head.position.set(0,.615,.012);this.torso.add(this.head);
    const helmet=mesh(new THREE.SphereGeometry(.183,28,20),this.white,this.head);helmet.scale.set(.98,1.04,1.02);
    const seam=mesh(new THREE.TorusGeometry(.174,.009,6,32),this.dark,this.head,0,-.025,.005);seam.rotation.x=Math.PI/2;seam.scale.z=.94;
    const goggles=new THREE.ShaderMaterial({uniforms:{},vertexShader:`varying vec3 vNormal,vWorld;void main(){vNormal=normalize(mat3(modelMatrix)*normal);vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}`,fragmentShader:`varying vec3 vNormal,vWorld;void main(){vec3 eye=normalize(cameraPosition-vWorld),r=reflect(-eye,normalize(vNormal));vec3 col=mix(vec3(.025,.10,.16),vec3(.36,.62,.67),smoothstep(-.1,.4,r.y));col+=vec3(1.2,.65,.25)*exp(-pow((r.y-.05)*22.,2.));float rim=pow(1.-max(dot(eye,normalize(vNormal)),0.),3.);gl_FragColor=vec4(col+rim*.2,1.);}`});const visor=mesh(new THREE.SphereGeometry(.187,24,16,0,Math.PI*2,Math.PI*.37,Math.PI*.24),goggles,this.head,0,.004,.018);visor.scale.set(1,.90,1.04);
    mesh(new RoundedBoxGeometry(.16,.078,.06,2,.018),this.dark,this.head,0,-.104,.163);
    for(const side of [-1,1]){const filter=mesh(new THREE.CylinderGeometry(.033,.037,.035,12),this.steel,this.head,side*.079,-.105,.158);filter.rotation.x=Math.PI/2;mesh(new THREE.BoxGeometry(.016,.028,.16),this.orange,this.head,side*.07,.169,-.015);}
    this.limbs={};for(const name of ['thighL','thighR','shinL','shinR','upperL','upperR','foreL','foreR']){
      const radius=name.startsWith('thigh')?.090:name.startsWith('shin')?.069:name.startsWith('upper')?.067:.054;
      this.limbs[name]=mesh(new THREE.CylinderGeometry(radius*.84,radius,1,12,3),this.orange,this.pose);
    }
    this.knees=[];for(let i=0;i<2;i++){const knee=mesh(new THREE.SphereGeometry(1,14,10),this.worn,this.pose);knee.scale.set(.074,.083,.029);this.knees.push(knee);}
    this.gloves=[];this.fingers=[];for(const side of [-1,1]){const glove=new THREE.Group();this.pose.add(glove);mesh(new RoundedBoxGeometry(.095,.07,.12,1,.018),this.dark,glove);for(let i=0;i<5;i++){const joint=new THREE.Group();joint.position.set((i-2)*.020,-.012,i===0?0:.056);if(i===0){joint.position.x=-.06;joint.rotation.z=.6;}glove.add(joint);const finger=mesh(new THREE.CapsuleGeometry(.011,i===0?.026:.042,3,6),this.dark,joint,0,0,.026);finger.rotation.x=Math.PI/2;this.fingers.push(joint);}this.gloves.push(glove);}
    this.crouch=0;this.lean=0;this.squash=0;this.hipSpring=0;this.hipVelocity=0;this.previousGround=null;this.crashed=false;
  }
  segment(name,from,to){const m=this.limbs[name];a.set(...from);b.set(...to);m.position.copy(a).add(b).multiplyScalar(.5);delta.copy(b).sub(a);m.scale.y=delta.length();m.quaternion.setFromUnitVectors(up,delta.normalize());}
  update(dt,state,time){
    if(this.crashed)return;this.pose.visible=true;this.root.position.copy(state.position);this.crouch=damp(this.crouch,state.crouch?1:0,11,dt);this.lean=damp(this.lean,state.steer,9,dt);this.squash=damp(this.squash,0,9,dt);
    const groundChange=this.previousGround===null?0:clamp(state.ground-this.previousGround,-.12,.12);this.previousGround=state.ground;
    this.hipVelocity+=(-this.hipSpring*95-this.hipVelocity*15-groundChange*7)*dt;this.hipSpring=clamp(this.hipSpring+this.hipVelocity*dt,-.05,.05);
    const crouch=this.crouch*.27+this.squash*.14,hipY=.96-crouch+this.hipSpring;
    this.root.rotation.y=-this.lean*.30+(state.spin||0);this.root.rotation.x=(state.pitch??.26)+(state.flip||0);this.root.rotation.z=this.lean*.18+(state.bank||0);
    this.hips.position.set(-this.lean*.09,hipY,-.055-this.crouch*.08);this.torso.position.set(-this.lean*.09,hipY+.025,-.05);this.torso.rotation.x=.11+this.crouch*.42;this.torso.rotation.z=-this.lean*.13;
    this.head.rotation.y=damp(this.head.rotation.y,state.lookBack?1.55:this.lean*.25,6,dt);this.head.rotation.x=-this.crouch*.10;
    for(let i=0;i<2;i++){
      const side=i?1:-1,foot=[side*.06,.27,side*.47],hip=[side*.13-this.lean*.09,hipY,-.055+side*.10],joint=knee(hip,foot);
      this.segment(i?'thighR':'thighL',hip,joint);this.segment(i?'shinR':'shinL',joint,foot);this.knees[i].position.set(joint[0],joint[1],joint[2]+.065);
      const shoulder=[side*.21-this.lean*.09,hipY+.375,-.04],elbow=[side*(.34-this.crouch*.05)-this.lean*.08,hipY+.10,.12+this.crouch*.15],hand=[side*(.38-this.crouch*.08)-this.lean*.1,hipY-.02,.24+this.crouch*.15];
      if(state.grab&&i===0){elbow.splice(0,3,-.27,.44,.05);hand.splice(0,3,-.23,.12,.14);}
      if(state.celebrate&&i===1){elbow.splice(0,3,.31,hipY+.57,.1);hand.splice(0,3,.24,hipY+.90,.1);}
      this.segment(i?'upperR':'upperL',shoulder,elbow);this.segment(i?'foreR':'foreL',elbow,hand);this.gloves[i].position.set(...hand);this.gloves[i].rotation.set(state.grab?-.5:.2,0,side*.13);
    }
    this.fingers.forEach((f,i)=>{f.rotation.x=damp(f.rotation.x,state.grab?.85:.24+Math.sin(time*.65+i)*.025,10,dt);});
  }
  fallParts(){
    this.root.updateWorldMatrix(true,true);const parts=[];
    const add=(name,mesh,extent,mass,jointTo)=>{const p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();mesh.matrixWorld.decompose(p,q,s);parts.push({name,mesh,extent,mass,jointTo,position:p.toArray(),quaternion:q.toArray(),scale:s});};
    add('torso',this.torso,[.24,.47,.21],28);add('hips',this.hips,[.22,.14,.17],10,'torso');add('board',this.board,[.23,.05,1.06],5);
    for(const [name,m] of Object.entries(this.limbs)){const isLeg=name.startsWith('thigh')||name.startsWith('shin'),side=name.endsWith('L')?'L':'R';add(name,m,[isLeg?.075:.05,m.scale.y*.48,isLeg?.075:.05],isLeg?5:2,name.startsWith('thigh')?'hips':name.startsWith('shin')?'thigh'+side:name.startsWith('upper')?'torso':'upper'+side);}
    this.boots.forEach((m,i)=>add('boot'+i,m,[.10,.13,.16],2,i?'shinR':'shinL'));this.gloves.forEach((m,i)=>add('glove'+i,m,[.055,.045,.08],.4,i?'foreR':'foreL'));
    this.crashed=true;this.pose.visible=false;return parts;
  }
  reset(){this.crashed=false;this.pose.visible=true;this.previousGround=null;this.hipSpring=this.hipVelocity=0;}
  equip(save){this.orange.color.set(SUITS[save.suit].color);this.wood.color.set(BOARDS[save.board].color);}
}
