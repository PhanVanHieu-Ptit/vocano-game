import * as THREE from 'three';
import {noise2,hash} from './core.js';

const noiseGLSL=`
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise21(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),u.x),mix(hash21(i+vec2(0.,1.)),hash21(i+1.),u.x),u.y);}
float fbm(vec2 p){return noise21(p)*.55+noise21(p*2.03+7.)*.28+noise21(p*4.07+19.)*.13;}`;

export function makeMaterials(){
  const terrain=new THREE.MeshStandardMaterial({color:0x383e48,roughness:.92,metalness:.055});
  terrain.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vAsh;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAsh=position;');
    shader.fragmentShader='varying vec3 vAsh;\n'+noiseGLSL+'\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float broad=fbm(vAsh.xz*.027);float fine=fbm(vAsh.xz*.61);float rills=sin(vAsh.z*.38+fbm(vAsh.xz*.14)*10.+vAsh.x*1.3);
      diffuseColor.rgb*=.62+broad*.60+fine*.20+rills*.025;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.88,.81,1.08),smoothstep(.38,.73,broad)*.35);
      float grain=hash21(floor(vAsh.xz*48.));float aa=1.-smoothstep(.3,1.8,max(fwidth(vAsh.x*48.),fwidth(vAsh.z*48.)));
      diffuseColor.rgb+=(pow(grain,100.)*.018)*aa;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float relief=fbm(vAsh.xz*1.8)*.023+noise21(vAsh.xz*12.)*.002;
      vec3 surfX=dFdx(-vViewPosition),surfY=dFdy(-vViewPosition);vec3 r1=cross(surfY,normal),r2=cross(normal,surfX);float det=dot(surfX,r1);
      normal=normalize(abs(det)*normal-sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2));`);
  };
  const basalt=new THREE.MeshStandardMaterial({color:0x252832,roughness:.93,metalness:.08});
  const pale=new THREE.MeshStandardMaterial({color:0xa5aaa8,roughness:.94});
  const steel=new THREE.MeshStandardMaterial({color:0x667982,roughness:.46,metalness:.78});
  const wall=new THREE.MeshStandardMaterial({color:0x9c9586,roughness:.93});
  const roof=new THREE.MeshStandardMaterial({color:0x654b46,roughness:.91});
  const glass=new THREE.MeshStandardMaterial({color:0x223d49,metalness:.65,roughness:.20});
  const ember=new THREE.MeshStandardMaterial({color:0x342a29,emissive:0xff5014,emissiveIntensity:.7,roughness:.8});
  const glow=new THREE.MeshBasicMaterial({color:new THREE.Color(3.5,.55,.07),toneMapped:false});
  const lava=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{uTime:{value:0}},vertexShader:`varying vec3 vLava;void main(){vLava=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vLava;uniform float uTime;${noiseGLSL}
    void main(){vec2 p=vLava.xz*.48;p+=vec2(fbm(p*.31+uTime*.025),fbm(p*.31+17.-uTime*.02))*2.3;p.y-=uTime*.045;
    vec2 cell=floor(p),f=fract(p);float a=20.,b=20.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 n=vec2(float(x),float(y));vec2 q=n+vec2(hash21(cell+n),hash21(cell+n+71.))-f;float d=dot(q,q);if(d<a){b=a;a=d;}else b=min(b,d);}
    float line=1.-smoothstep(.018,.095,b-a);float molten=smoothstep(.55,.79,fbm(vLava.xz*.073+uTime*.015));
    float vein=max(line,molten*.50);vec3 crust=vec3(.028,.022,.026)*(1.+noise21(p*4.)*.7);
    vec3 col=mix(crust,vec3(4.8,.53,.018)*( .82+.18*sin(p.y+uTime)),vein);
    gl_FragColor=vec4(col,1.);}`});
  const tube=new THREE.MeshStandardMaterial({color:0x163b40,emissive:0x052427,emissiveIntensity:.7,roughness:.64,metalness:.15,side:THREE.DoubleSide});
  const flag=new THREE.MeshStandardMaterial({color:0xf48a43,emissive:0x6e2810,emissiveIntensity:.22,roughness:.8,side:THREE.DoubleSide});
  return {terrain,basalt,pale,steel,wall,roof,glass,ember,glow,lava,tube,flag};
}

export function rockGeometry(seed=0){
  const geo=new THREE.IcosahedronGeometry(1,2),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);const n=.78+noise2(x*2+seed,z*2+y)*.35+noise2(x*7+y,z*6)*.08;p.setXYZ(i,x*n,y*n,z*n);}
  geo.computeVertexNormals();return geo;
}

export function islandGeometry(width,height,depth,seed){
  const geo=new THREE.PlaneGeometry(width,depth,40,28);geo.rotateX(-Math.PI/2);const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)/width,z=p.getZ(i)/depth;
    const peak=Math.exp(-((x+.14)**2*16+(z+.02)**2*13))*.78+Math.exp(-((x-.18)**2*28+(z-.08)**2*22))*.50;
    const edge=Math.max(0,1-Math.pow(Math.abs(x)*2,4))*Math.max(0,1-Math.pow(Math.abs(z)*2,4));
    const erosion=.65+noise2(x*11+seed,z*12)*.35+noise2(x*35,z*35+seed)*.08;
    p.setY(i,-19+peak*height*erosion*edge);
  }geo.computeVertexNormals();return geo;
}

export function makeNoiseVolume(){
  const size=48,data=new Uint8Array(size**3);
  for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++)data[x+size*(y+size*z)]=Math.floor(hash(x+y*size,z)*255);
  const texture=new THREE.Data3DTexture(data,size,size,size);texture.format=THREE.RedFormat;texture.type=THREE.UnsignedByteType;texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.wrapS=texture.wrapT=texture.wrapR=THREE.RepeatWrapping;texture.unpackAlignment=1;texture.needsUpdate=true;return texture;
}

export function createSky(){
  const material=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{uTime:{value:0},uNight:{value:0}},vertexShader:`varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec3 vDir;uniform float uTime,uNight;${noiseGLSL}
    void main(){vec3 d=normalize(vDir);float h=max(d.y,0.);vec3 top=mix(vec3(.085,.16,.28),vec3(.012,.022,.055),uNight);vec3 horizon=mix(vec3(.68,.41,.26),vec3(.045,.075,.12),uNight);
    vec3 col=mix(horizon,top,smoothstep(0.,.60,h));vec3 sun=normalize(vec3(-.32,.065,1.));float dotSun=max(dot(d,sun),0.);
    col+=vec3(.75,.31,.085)*pow(dotSun,22.)*(1.-uNight);col+=vec3(2.,1.22,.50)*smoothstep(.99960,.99985,dotSun)*(1.-uNight);
    vec2 q=d.xz/max(.12,d.y)*.65;float clouds=fbm(q+vec2(uTime*.001,0.));float wisps=smoothstep(.48,.67,clouds)*smoothstep(.05,.2,h)*(1.-smoothstep(.3,.75,h));col=mix(col,col*.55+vec3(.055,.06,.075),wisps*.50);
    gl_FragColor=vec4(col,1.);}`});
  return new THREE.Mesh(new THREE.SphereGeometry(7000,32,16),material);
}

export function createOcean(){
  const material=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uNight:{value:0}},vertexShader:`varying vec3 vWater;void main(){vWater=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWater,1.);}`,fragmentShader:`varying vec3 vWater;uniform float uTime,uNight;${noiseGLSL}
    void main(){vec2 p=vWater.xz;float t=uTime;vec3 n=normalize(vec3(sin(p.x*.043+p.y*.067+t*.45)*.042+sin(p.x*.113-p.y*.039-t*.65)*.028,1.,cos(p.y*.072+t*.41)*.05+sin(p.x*.09+p.y*.12+t*.62)*.02));
    vec3 view=normalize(cameraPosition-vWater);float fres=pow(1.-max(dot(view,n),0.),4.);vec3 col=mix(vec3(.025,.10,.13),vec3(.22,.31,.36),fres);
    vec3 sun=normalize(vec3(-.32,.065,1.));float reflection=pow(max(dot(reflect(-sun,n),view),0.),170.);col+=vec3(2.5,1.15,.35)*reflection*(1.-uNight);
    float far=smoothstep(1400.,6500.,length(p-cameraPosition.xz));col=mix(col,vec3(.38,.35,.34),far);col*=1.-uNight*.75;
    gl_FragColor=vec4(col,1.);}`});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(15000,15000),material);mesh.rotation.x=-Math.PI/2;mesh.position.y=-8;return mesh;
}
