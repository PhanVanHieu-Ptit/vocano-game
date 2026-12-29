import initJolt from 'jolt-physics/wasm';
import wasmUrl from 'jolt-physics/jolt-physics.wasm.wasm?url';
import { groundHeight } from './core.js';

export class Physics {
  async init() {
    const J = this.J = await initJolt({ locateFile: () => wasmUrl });
    const settings = new J.JoltSettings(); settings.mMaxWorkerThreads = 0;
    const pair = new J.ObjectLayerPairFilterTable(2); pair.EnableCollision(0,1); pair.EnableCollision(1,1);
    const broad = new J.BroadPhaseLayerInterfaceTable(2,2), still = new J.BroadPhaseLayer(0), moving = new J.BroadPhaseLayer(1);
    broad.MapObjectToBroadPhaseLayer(0,still); broad.MapObjectToBroadPhaseLayer(1,moving);
    settings.mObjectLayerPairFilter=pair;settings.mBroadPhaseLayerInterface=broad;settings.mObjectVsBroadPhaseLayerFilter=new J.ObjectVsBroadPhaseLayerFilterTable(broad,2,pair,2);
    this.jolt = new J.JoltInterface(settings); J.destroy(settings); J.destroy(still); J.destroy(moving);
    this.system=this.jolt.GetPhysicsSystem();this.bi=this.system.GetBodyInterface();
    const gravity=new J.Vec3(0,-14,0);this.system.SetGravity(gravity);J.destroy(gravity);
    this.pos=new J.RVec3();this.quat=new J.Quat(0,0,0,1);this.vel=new J.Vec3();this.angular=new J.Vec3();this.terrainBodies=[];
    return this;
  }
  build(world) {
    const J=this.J;this.clear();this.origin=0;
    for(const chunk of world.chunks){
      const settings=new J.MeshShapeSettings(),vertices=chunk.geometry.attributes.position.array,indices=chunk.geometry.index.array;
      settings.mTriangleVertices.resize(vertices.length/3);for(let i=0;i<vertices.length;i+=3){const v=settings.mTriangleVertices.at(i/3);v.x=vertices[i];v.y=vertices[i+1];v.z=vertices[i+2];}
      settings.mIndexedTriangles.resize(indices.length/3);for(let i=0;i<indices.length;i+=3){const tri=settings.mIndexedTriangles.at(i/3);for(let k=0;k<3;k++)tri.set_mIdx(k,indices[i+k]);tri.mMaterialIndex=0;}
      const result=settings.Create();if(result.HasError())throw new Error('Could not build terrain collisions.');
      this.pos.Set(0,0,0);const creation=new J.BodyCreationSettings(result.Get(),this.pos,this.quat,J.EMotionType_Static,0);creation.mFriction=0;
      const body=this.bi.CreateBody(creation);this.bi.AddBody(body.GetID(),J.EActivation_DontActivate);this.terrainBodies.push(body);
      J.destroy(creation);J.destroy(result);J.destroy(settings);
    }
    const sphere=new J.SphereShape(.38),creation=new J.BodyCreationSettings(sphere,new J.RVec3(0,groundHeight(0,0,world.length)+.45,0),this.quat,J.EMotionType_Dynamic,1);
    creation.mFriction=0;creation.mRestitution=0;creation.mLinearDamping=0;creation.mAngularDamping=1;creation.mAllowSleeping=false;creation.mAllowedDOFs=J.EAllowedDOFs_TranslationX|J.EAllowedDOFs_TranslationY|J.EAllowedDOFs_TranslationZ;creation.mMotionQuality=J.EMotionQuality_LinearCast;
    this.body=this.bi.CreateBody(creation);this.bi.AddBody(this.body.GetID(),J.EActivation_Activate);J.destroy(creation);
    this.reset(world.length);
  }
  reset(length) {
    if(this.origin)this.shiftOrigin(-this.origin);
    this.pos.Set(0,groundHeight(0,0,length)+.43,0);this.bi.SetPositionAndRotation(this.body.GetID(),this.pos,this.quat,this.J.EActivation_Activate);this.setVelocity(0,0,0);
  }
  setVelocity(x,y,z){this.vel.Set(x,y,z);this.bi.SetLinearVelocity(this.body.GetID(),this.vel);}
  read(out){this.bi.GetPositionAndRotation(this.body.GetID(),this.pos,this.quat);this.bi.GetLinearAndAngularVelocity(this.body.GetID(),this.vel,this.angular);out.set(this.pos.GetX(),this.pos.GetY()-.38,this.pos.GetZ());return { x:this.vel.GetX(),y:this.vel.GetY(),z:this.vel.GetZ() };}
  step(dt){this.jolt.Step(dt,1);}
  shiftOrigin(amount){const J=this.J;for(const body of [...this.terrainBodies,this.body]){this.bi.GetPositionAndRotation(body.GetID(),this.pos,this.quat);this.pos.Set(this.pos.GetX(),this.pos.GetY(),this.pos.GetZ()-amount);this.bi.SetPositionAndRotation(body.GetID(),this.pos,this.quat,J.EActivation_Activate);}this.origin+=amount;this.quat.Set(0,0,0,1);}
  clear(){for(const body of [...this.terrainBodies,...(this.body?[this.body]:[])]){this.bi.RemoveBody(body.GetID());this.bi.DestroyBody(body.GetID());}this.terrainBodies=[];this.body=null;}
}
