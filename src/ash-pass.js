import * as THREE from 'three';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {makeNoiseVolume} from './materials.js';

export class AshPass extends Pass{
  constructor(camera,world){
    super();this.camera=camera;this.world=world;
    this.target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
    this.material=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{
      uNoise:{value:makeNoiseVolume()},uDepth:{value:null},uInverse:{value:camera.projectionMatrixInverse},uCamera:{value:camera.matrixWorld},uEye:{value:camera.position},uCloud:{value:new THREE.Vector3()},uPlume:{value:new THREE.Vector3()},uTime:{value:0},uNear:{value:0}
    },vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`precision highp sampler3D;varying vec2 vUv;uniform sampler3D uNoise;uniform sampler2D uDepth;uniform mat4 uInverse,uCamera;uniform vec3 uEye,uCloud,uPlume;uniform float uTime,uNear;
    float noise3(vec3 p){return texture(uNoise,p*.0016).r;}
    float fbm(vec3 p){return noise3(p)*.57+noise3(p*2.07+11.)*.28+noise3(p*4.1+23.)*.15;}
    vec2 boxHit(vec3 ro,vec3 rd,vec3 b){vec3 inv=1./rd,a=(-b-ro)*inv,c=(b-ro)*inv,mn=min(a,c),mx=max(a,c);return vec2(max(max(mn.x,mn.y),mn.z),min(min(mx.x,mx.y),mx.z));}
    vec4 march(vec3 rd,vec3 center,vec3 bounds,float maxDistance,bool plume){
      vec3 ro=uEye-center;vec2 hit=boxHit(ro,rd,bounds);float start=max(hit.x,0.),stop=min(hit.y,maxDistance);if(stop<=start)return vec4(0.);
      float stepSize=(stop-start)/24.;vec4 sum=vec4(0.);float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.54);
      float flash=pow(max(sin(uTime*1.7+sin(uTime*.9)*3.),0.),65.);
      for(int i=0;i<24;i++){
        vec3 p=ro+rd*(start+(float(i)+jitter)*stepSize),q=p+vec3(uTime*2.5,-uTime*3.,uTime*1.1);
        float n=fbm(q*2.);float mask;
        if(plume){float y=p.y/bounds.y;float radius=.32+.40*(y*.5+.5);mask=1.-smoothstep(radius-.15,radius+.12,length(p.xz/bounds.xz));mask*=1.-smoothstep(.76,1.,abs(y));}
        else {vec3 shape=p/bounds;float lobes=sin(p.x*.06+uTime*.3)*.08+sin(p.y*.11-uTime*.5)*.05;mask=(1.-smoothstep(.68,1.,abs(shape.x)))*(1.-smoothstep(.72,1.,abs(shape.y)))*(1.-smoothstep(.58+lobes,.96+lobes,abs(shape.z)));}
        float density=max(0.,n-.28)*mask*(plume?.48:.42);float alpha=1.-exp(-density*stepSize);
        float lighting=clamp(.42+p.y/bounds.y*.22+n*.22,0.,1.);vec3 color=mix(vec3(.020,.024,.033),vec3(.24,.25,.28),lighting);color+=vec3(.36,.38,.49)*flash*n*(plume?.1:1.);
        sum.rgb+=(1.-sum.a)*color*alpha;sum.a+=(1.-sum.a)*alpha;if(sum.a>.985)break;
      }return sum;
    }
    void main(){vec4 farPoint=uInverse*vec4(vUv*2.-1.,1.,1.);vec3 ray=normalize((uCamera*vec4(farPoint.xyz/farPoint.w,1.)).xyz-uEye);
      float depth=texture2D(uDepth,vUv).x;vec4 view=uInverse*vec4(vUv*2.-1.,depth*2.-1.,1.);vec3 surface=(uCamera*vec4(view.xyz/view.w,1.)).xyz;float maxD=depth>.99999?8500.:length(surface-uEye);
      vec4 cloud=march(ray,uCloud,vec3(155.,110.,100.),maxD,false),plume=march(ray,uPlume,vec3(32.,88.,32.),maxD,true);
      vec4 total=cloud+plume*(1.-cloud.a);gl_FragColor=total;
    }`});
    this.quad=new FullScreenQuad(this.material);
    this.composite=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{uScene:{value:null},uCloud:{value:this.target.texture},uPressure:{value:0}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`varying vec2 vUv;uniform sampler2D uScene,uCloud;uniform float uPressure;void main(){vec4 base=texture2D(uScene,vUv),cloud=texture2D(uCloud,vUv);vec3 col=base.rgb*(1.-cloud.a)+cloud.rgb;col=mix(col,col*vec3(.65,.45,.31),uPressure*.65);gl_FragColor=vec4(col,1.);}`});
    this.compositeQuad=new FullScreenQuad(this.composite);
  }
  setSize(w,h){this.target.setSize(Math.max(1,Math.floor(w*.5)),Math.max(1,Math.floor(h*.5)));}
  render(renderer,write,read){
    this.material.uniforms.uDepth.value=read.depthTexture;this.material.uniforms.uTime.value=this.world.time;
    this.material.uniforms.uCloud.value.copy(this.world.cloudPosition);this.material.uniforms.uPlume.value.copy(this.world.plumePosition);
    renderer.setRenderTarget(this.target);renderer.clear();this.quad.render(renderer);
    this.composite.uniforms.uScene.value=read.texture;this.composite.uniforms.uPressure.value=this.world.ashPressure;
    renderer.setRenderTarget(this.renderToScreen?null:write);this.compositeQuad.render(renderer);
  }
}
