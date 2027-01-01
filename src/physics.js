import initJolt from 'jolt-physics/wasm';
import wasmUrl from 'jolt-physics/jolt-physics.wasm.wasm?url';
import {groundHeight} from './core.js';
import {SAMPLES} from './world.js';

export class Physics{
  constructor(){this.cache=new Map();this.active=[];this.ragdoll=[];this.constraints=[];this.origin=0;this.maxBuildMs=0;this.bodyCount=0;this.radius=.20;}
  async init(){
    const J=this.J=await initJolt({locateFile:()=>wasmUrl});const settings=new J.JoltSettings();settings.mMaxWorkerThreads=0;
    const pairs=new J.ObjectLayerPairFilterTable(3);pairs.EnableCollision(0,1);pairs.EnableCollision(0,2);pairs.EnableCollision(1,1);
    const broad=new J.BroadPhaseLayerInterfaceTable(3,2),still=new J.BroadPhaseLayer(0),moving=new J.BroadPhaseLayer(1);broad.MapObjectToBroadPhaseLayer(0,still);broad.MapObjectToBroadPhaseLayer(1,moving);broad.MapObjectToBroadPhaseLayer(2,moving);
    settings.mObjectLayerPairFilter=pairs;settings.mBroadPhaseLayerInterface=broad;settings.mObjectVsBroadPhaseLayerFilter=new J.ObjectVsBroadPhaseLayerFilterTable(broad,2,pairs,3);
    this.jolt=new J.JoltInterface(settings);J.destroy(settings);J.destroy(still);J.destroy(moving);this.system=this.jolt.GetPhysicsSystem();this.bi=this.system.GetBodyInterface();
    this.pos=new J.RVec3();this.quat=new J.Quat(0,0,0,1);this.vel=new J.Vec3();this.angular=new J.Vec3();this.force=new J.Vec3();this.gravity=new J.Vec3(0,-16,0);this.system.SetGravity(this.gravity);this.vector=new J.Vec3();
    return this;
  }
  makeBody(shape,position,motion,layer=0,options={}){
    const J=this.J;this.pos.Set(...position);this.quat.Set(0,0,0,1);const creation=new J.BodyCreationSettings(shape,this.pos,this.quat,motion,layer);
    creation.mFriction=options.friction??.08;creation.mRestitution=options.bounce??0;
    if(motion===J.EMotionType_Dynamic){creation.mAllowSleeping=false;creation.mLinearDamping=options.damping??0;creation.mAngularDamping=options.angularDamping??.8;creation.mOverrideMassProperties=J.EOverrideMassProperties_CalculateInertia;creation.mMassPropertiesOverride.mMass=options.mass??78;}
    if(options.locked)creation.mAllowedDOFs=J.EAllowedDOFs_TranslationX|J.EAllowedDOFs_TranslationY|J.EAllowedDOFs_TranslationZ;
    if(options.float)creation.mGravityFactor=0;
    const body=this.bi.CreateBody(creation);J.destroy(creation);return {body,base:position.slice(),active:false};
  }
  build(world){
    this.clearRagdoll();for(const item of this.active){this.bi.RemoveBody(item.body.GetID());item.active=false;}this.active=[];
    this.world=world;this.length=world.length;this.origin=0;
    if(!this.cache.has(world.length))this.cache.set(world.length,{tiles:new Map(),obstacles:new Map(),slabs:[]});this.record=this.cache.get(world.length);
    if(!this.rider){const J=this.J,extent=new J.Vec3(.19,.18,.77),shape=new J.BoxShape(extent,.08);this.rider=this.makeBody(shape,[0,groundHeight(0,0,world.length)+this.radius,0],J.EMotionType_Dynamic,1,{locked:true,mass:78});J.destroy(extent);this.body=this.rider.body;}
    this.reset(world.length);this.sync(world,0);
    if(!this.record.deck){const ext=new this.J.Vec3(11.5,.30,21);this.record.deck=this.makeBody(new this.J.BoxShape(ext,.05),[0,3.3,world.end+50],this.J.EMotionType_Static);this.J.destroy(ext);}this.activate(this.record.deck);
    if(!this.record.slabs.length)for(const mesh of world.slabs){const home=mesh.userData.home;const shape=new this.J.CylinderShape(.30,3.2,.05);const item=this.makeBody(shape,[home.x,home.y,home.z],this.J.EMotionType_Dynamic,1,{float:true,mass:190,damping:.35,angularDamping:1.4,friction:.28});item.mesh=mesh;this.record.slabs.push(item);}
    for(const item of this.record.slabs)this.activate(item);this.bodyCount=this.active.length;
  }
  activate(item){
    if(item.active)return;this.pos.Set(item.base[0],item.base[1],item.base[2]-this.origin);this.quat.Set(0,0,0,1);this.bi.SetPositionAndRotation(item.body.GetID(),this.pos,this.quat,this.J.EActivation_DontActivate);this.bi.AddBody(item.body.GetID(),this.J.EActivation_Activate);item.active=true;this.active.push(item);
  }
  sync(world,z){
    const before=performance.now();
    for(const chunk of world.chunks){
      if(chunk.finish<z-70||chunk.start>z+165)continue;
      for(const tile of chunk.tiles){const key=`${tile.left}:${tile.start}`;if(!this.record.tiles.has(key)){
        const J=this.J,s=new J.HeightFieldShapeSettings();s.mSampleCount=SAMPLES;s.mBlockSize=4;s.mBitsPerSample=16;s.mOffset.Set(tile.left,0,tile.start);s.mScale.Set(tile.step,1,tile.step);s.mHeightSamples.resize(tile.heights.length);
        J.HEAPF32.set(tile.heights,J.getPointer(s.mHeightSamples.data())/4);
        const result=s.Create();if(result.HasError())throw new Error('Terrain heightfield creation failed.');
        const item=this.makeBody(result.Get(),[0,0,0],J.EMotionType_Static);item.start=chunk.start;item.finish=chunk.finish;this.record.tiles.set(key,item);J.destroy(result);J.destroy(s);
      }this.activate(this.record.tiles.get(key));}
      for(const h of chunk.hazards){if(!this.record.obstacles.has(h.id)){
        const J=this.J,y=groundHeight(h.x,h.z,world.length);let shape,settings,result;
        if(h.type==='house'){
          settings=new J.ConvexHullShapeSettings();settings.mPoints.resize(9);let i=0;for(const yy of [0,h.height-1.9])for(const xx of [-1,1])for(const zz of [-1,1])settings.mPoints.at(i++).Set(xx*h.width*.5,yy,zz*h.width*.5);settings.mPoints.at(8).Set(0,h.height,0);settings.mMaxConvexRadius=.025;result=settings.Create();shape=result.Get();
        }else if(h.type==='bus'){const ext=new J.Vec3(h.radius,h.height*.5,h.halfZ);shape=new J.BoxShape(ext,.08);J.destroy(ext);}else shape=new J.CylinderShape(h.height*.5,h.radius,.03);
        const item=this.makeBody(shape,[h.x,h.type==='house'?y:y+h.height*.5,h.z],J.EMotionType_Static);item.start=h.z-8;item.finish=h.z+8;this.record.obstacles.set(h.id,item);if(result)J.destroy(result);if(settings)J.destroy(settings);
      }this.activate(this.record.obstacles.get(h.id));}
    }
    for(let i=this.active.length-1;i>=0;i--){const item=this.active[i];if(item===this.rider||item.mesh)continue;if(item.finish<z-90||item.start>z+225){this.bi.RemoveBody(item.body.GetID());item.active=false;this.active.splice(i,1);}}
    this.bodyCount=this.active.length;this.maxBuildMs=Math.max(this.maxBuildMs,performance.now()-before);
  }
  reset(length){
    this.clearRagdoll();if(this.origin)this.shiftOrigin(-this.origin);
    for(const item of this.record?.slabs||[]){this.pos.Set(...item.base);this.quat.Set(0,0,0,1);this.bi.SetPositionAndRotation(item.body.GetID(),this.pos,this.quat,this.J.EActivation_DontActivate);this.vel.Set(0,0,0);this.bi.SetLinearVelocity(item.body.GetID(),this.vel);this.bi.SetAngularVelocity(item.body.GetID(),this.vel);}
    this.origin=0;this.rider.base=[0,groundHeight(0,0,length)+this.radius,0];this.activate(this.rider);this.pos.Set(...this.rider.base);this.quat.Set(0,0,0,1);this.bi.SetPositionAndRotation(this.body.GetID(),this.pos,this.quat,this.J.EActivation_Activate);this.setVelocity(0,0,0);
  }
  orient(yaw,pitch){
    const sy=Math.sin(yaw*.5),cy=Math.cos(yaw*.5),sx=Math.sin(pitch*.5),cx=Math.cos(pitch*.5);this.quat.Set(sx*cy,cx*sy,-sx*sy,cx*cy);this.bi.SetRotation(this.body.GetID(),this.quat,this.J.EActivation_Activate);
  }
  setVelocity(x,y,z){this.vel.Set(x,y,z);this.bi.SetLinearVelocity(this.body.GetID(),this.vel);}
  place(x,y,z){this.pos.Set(x,y+this.radius,z);this.bi.SetPosition(this.body.GetID(),this.pos,this.J.EActivation_Activate);}
  read(out){this.bi.GetPositionAndRotation(this.body.GetID(),this.pos,this.quat);this.bi.GetLinearAndAngularVelocity(this.body.GetID(),this.vel,this.angular);out.set(this.pos.GetX(),this.pos.GetY()-this.radius,this.pos.GetZ());return {x:this.vel.GetX(),y:this.vel.GetY(),z:this.vel.GetZ()};}
  step(dt){
    for(const item of this.record.slabs){
      this.bi.GetPositionAndRotation(item.body.GetID(),this.pos,this.quat);this.bi.GetLinearAndAngularVelocity(item.body.GetID(),this.vel,this.angular);
      this.force.Set((item.base[0]-this.pos.GetX())*4500-this.vel.GetX()*750,(item.base[1]-this.pos.GetY())*8500-this.vel.GetY()*1300,(item.base[2]-this.origin-this.pos.GetZ())*4500-this.vel.GetZ()*750);this.bi.AddForce(item.body.GetID(),this.force,this.J.EActivation_Activate);
      this.force.Set(-this.quat.GetX()*1250-this.angular.GetX()*140,-this.quat.GetY()*900-this.angular.GetY()*140,-this.quat.GetZ()*1250-this.angular.GetZ()*140);this.bi.AddTorque(item.body.GetID(),this.force,this.J.EActivation_Activate);
    }
    this.jolt.Step(dt,1);
    for(const item of this.record.slabs){this.bi.GetPositionAndRotation(item.body.GetID(),this.pos,this.quat);item.mesh.position.set(this.pos.GetX(),this.pos.GetY(),this.pos.GetZ()+this.origin);item.mesh.quaternion.set(this.quat.GetX(),this.quat.GetY(),this.quat.GetZ(),this.quat.GetW());}
  }
  shiftOrigin(amount){for(const item of this.active){this.bi.GetPositionAndRotation(item.body.GetID(),this.pos,this.quat);this.pos.Set(this.pos.GetX(),this.pos.GetY(),this.pos.GetZ()-amount);this.bi.SetPositionAndRotation(item.body.GetID(),this.pos,this.quat,this.J.EActivation_DontActivate);}this.origin+=amount;}
  crash(rider,velocity){
    this.clearRagdoll();const J=this.J,parts=rider.fallParts();
    this.bi.RemoveBody(this.body.GetID());this.rider.active=false;this.active=this.active.filter(i=>i!==this.rider);
    for(const part of parts){const size=new J.Vec3(...part.extent),shape=new J.BoxShape(size,.025),item=this.makeBody(shape,part.position,J.EMotionType_Dynamic,2,{friction:.6,bounce:.15,mass:part.mass||5,damping:.08});J.destroy(size);item.name=part.name;item.jointTo=part.jointTo;item.mesh=part.mesh;item.originalParent=part.mesh.parent;item.originalMatrix=part.mesh.matrix.clone();this.bi.AddBody(item.body.GetID(),J.EActivation_Activate);item.active=true;this.active.push(item);this.quat.Set(...part.quaternion);this.bi.SetRotation(item.body.GetID(),this.quat,J.EActivation_Activate);this.setPartVelocity(item,velocity);this.ragdoll.push(item);item.name=part.name;item.jointTo=part.jointTo;part.mesh.removeFromParent();rider.scene.add(part.mesh);part.mesh.scale.copy(part.scale);}
    for(const item of this.ragdoll){const parent=this.ragdoll.find(r=>r.name===item.jointTo);if(!parent)continue;const c=new J.PointConstraintSettings();c.mSpace=J.EConstraintSpace_WorldSpace;const a=item.base,b=parent.base;const point=new J.RVec3((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5);c.mPoint1=point;c.mPoint2=point;const joint=c.Create(parent.body,item.body);joint.AddRef();this.system.AddConstraint(joint);this.constraints.push(joint);J.destroy(point);J.destroy(c);}
  }
  setPartVelocity(item,v){this.vel.Set(v.x+(Math.random()-.5)*2,v.y+1,v.z);this.bi.SetLinearVelocity(item.body.GetID(),this.vel);this.vel.Set((Math.random()-.5)*4,Math.random()*3,(Math.random()-.5)*3);this.bi.SetAngularVelocity(item.body.GetID(),this.vel);}
  updateRagdoll(){for(const item of this.ragdoll){this.bi.GetPositionAndRotation(item.body.GetID(),this.pos,this.quat);item.mesh.position.set(this.pos.GetX(),this.pos.GetY(),this.pos.GetZ());item.mesh.quaternion.set(this.quat.GetX(),this.quat.GetY(),this.quat.GetZ(),this.quat.GetW());}}
  clearRagdoll(){
    for(const c of this.constraints){this.system.RemoveConstraint(c);c.Release();}this.constraints=[];
    for(const item of this.ragdoll){this.bi.RemoveBody(item.body.GetID());this.bi.DestroyBody(item.body.GetID());this.active=this.active.filter(i=>i!==item);item.originalParent.add(item.mesh);item.mesh.matrix.copy(item.originalMatrix);item.mesh.matrix.decompose(item.mesh.position,item.mesh.quaternion,item.mesh.scale);}
    this.ragdoll=[];
  }
}
