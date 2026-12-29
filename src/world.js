import * as THREE from 'three';
import { groundHeight, lavaLine, lavaWidth, WORLD_SCALE, hash, zoneAt, clamp } from './core.js';

const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x343237, roughness: 1, flatShading: true });
const paleMaterial = new THREE.MeshStandardMaterial({ color: 0xb9b5ac, roughness: 1, flatShading: true });
const steelMaterial = new THREE.MeshStandardMaterial({ color: 0x696f70, metalness: .65, roughness: .55 });
const basaltMaterial = new THREE.MeshStandardMaterial({ color: 0x292a30, roughness: 1, flatShading: true });
const dummy = new THREE.Object3D();

export class World {
  constructor(scene) {
    this.scene = scene; this.root = new THREE.Group(); scene.add(this.root);
    this.length = 3600; this.chunks = []; this.hazards = []; this.rails = []; this.goats = []; this.slabs = []; this.bombs = [];
    this.makeSky(); this.makeOcean(); this.makeCloud(); this.makeParticles();
    this.sunLight = new THREE.DirectionalLight(0xffc49b, 2.6); this.sunLight.position.set(-100, 180, 250); scene.add(this.sunLight);
    this.ambient = new THREE.HemisphereLight(0xaabada, 0x302430, 1.7); scene.add(this.ambient);
    this.lavaLight = new THREE.PointLight(0xff5722, 48, 35, 1.3); scene.add(this.lavaLight);
    this.riderLight = new THREE.PointLight(0xffd5b1, 9, 14, 1.4); scene.add(this.riderLight);
    scene.fog = new THREE.FogExp2(0xc3a99d, .00135);
  }
  makeSky() {
    this.skyMaterial = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
      uniforms: { uNight: { value: 0 } },
      vertexShader: `varying vec3 vPosition; void main(){vPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 vPosition; uniform float uNight;
        void main(){vec3 d=normalize(vPosition);float h=max(d.y,0.);vec3 low=vec3(.84,.56,.41),high=vec3(.19,.28,.39);
        vec3 col=mix(low,high,smoothstep(0.,.7,h));col=mix(col,vec3(.10,.15,.25)+h*.02,uNight);
        vec3 sun=normalize(vec3(-.24,.075,1.));float sd=dot(d,sun);float glow=pow(max(sd,0.),22.);col+=vec3(.4,.15,.04)*glow*(1.-uNight*.8);
        col=mix(col,vec3(1.,.89,.66),smoothstep(.9997,.99985,sd)*(1.-uNight));
        float bands=sin(d.x*18.+d.z*7.+sin(d.x*11.)*2.);col+=vec3(.07,.035,.03)*smoothstep(.7,1.,bands)*smoothstep(.22,.05,h);
        gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 16), this.skyMaterial); this.scene.add(this.sky);
  }
  makeOcean() {
    this.oceanMaterial = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
      vertexShader: `varying vec3 vWorld;void main(){vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}`,
      fragmentShader: `varying vec3 vWorld;uniform float uTime;uniform float uNight;
      void main(){vec3 p=vWorld;float wave=sin(p.x*.13+p.z*.18+uTime*.65)*.5+sin(p.z*.39-p.x*.04+uTime)*.3+sin(p.x*.73+p.z*.21+uTime)*.2;
      float streak=exp(-pow((p.x+190.)/(70.+abs(p.z-1400.)*.12),2.));float sparkle=pow(max(wave,0.),4.);
      vec3 col=mix(vec3(.12,.23,.27),vec3(.32,.43,.44),.45+wave*.18);col+=vec3(.76,.40,.16)*streak*(.12+sparkle*.9);col*=1.-uNight*.65;
      float horizon=smoothstep(1800.,6500.,length(p.xz-cameraPosition.xz));col=mix(col,vec3(.68,.58,.52)*(1.-uNight*.7),horizon);
      gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
    });
    this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), this.oceanMaterial); this.ocean.rotation.x = -Math.PI / 2; this.ocean.position.y = -9; this.scene.add(this.ocean);
  }
  build(length) {
    this.clear(); this.length = length; this.end = length * WORLD_SCALE;
    for (let start = -128; start < this.end; start += 64) this.makeChunk(start);
    this.makeIslands(); this.makeShip(); this.makeCrater();
    this.makeForest(); this.makeTube(); this.makeVillage();
    this.makeBombs(); this.origin = 0;
  }
  clear() {
    const geometries = new Set(), materials = new Set();
    this.root.traverse(o => { if (o.geometry && ![rockGeometry].includes(o.geometry)) geometries.add(o.geometry); if (o.userData.ownMaterial) materials.add(o.material); });
    geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
    this.root.clear(); this.chunks = []; this.hazards = []; this.rails = []; this.goats = []; this.slabs = []; this.bombs = [];
  }
  makeChunk(start) {
    const group = new THREE.Group(); this.root.add(group);
    const cols = 60, rows = 24, width = 180, finish = Math.min(start + 64, this.end), positions = [], colors = [], indices = [];
    const base = new THREE.Color(), purple = new THREE.Color(0x2c2937), charcoal = new THREE.Color(0x414147);
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const x = (i / cols - .5) * width, z = start + j / rows * (finish - start), y = groundHeight(x, z, this.length);
      positions.push(x, y, z); const n = hash(i + Math.floor(start) * 3, j);
      base.copy(charcoal).lerp(purple, hash(Math.floor(x / 6), Math.floor(z / 8)) * .7).multiplyScalar(.63 + n * .45);
      if (Math.abs(x - lavaLine(z)) < lavaWidth(z, this.length) + 1.2) base.lerp(new THREE.Color(0x602c2b), .3);
      colors.push(base.r, base.g, base.b);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; indices.push(a,b,a+1,b,b+1,a+1); }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3)); geometry.setIndex(indices); geometry.computeVertexNormals();
    if (!this.terrainMaterial) {
      this.terrainMaterial = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.98, flatShading:true });
      this.terrainMaterial.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 vTerrain;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrain=position;');
        shader.fragmentShader = 'varying vec3 vTerrain;\nfloat terrainHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat grit=terrainHash(floor(vTerrain.xz*35.));float strata=sin(vTerrain.x*.8+vTerrain.z*.23+sin(vTerrain.z*.4));diffuseColor.rgb*=.88+grit*.15+strata*.035;diffuseColor.rgb+=pow(grit,100.)*.028;');
      };
    }
    const mesh = new THREE.Mesh(geometry,this.terrainMaterial); group.add(mesh);
    const chunk = { start, finish, group, geometry }; this.chunks.push(chunk);
    for (let lane = 0; lane < 2; lane++) this.makeLava(group,start,finish,lane);
    const rocks = new THREE.InstancedMesh(rockGeometry,rockMaterial,35);
    for (let i = 0; i < 35; i++) {
      const id = start * 17 + i, x = (hash(id,3) - .5) * 172, z = start + hash(id,7) * (finish-start), size = .2 + Math.pow(hash(id,4),3) * 3.2;
      const keepMiddle = Math.abs(x) < 8 ? .22 : 1;
      dummy.position.set(x,groundHeight(x,z,this.length)+size*.1,z); dummy.rotation.set(hash(id)*2,hash(id,1)*6,hash(id,2)); dummy.scale.set(size*1.3*keepMiddle,size*.8*keepMiddle,size*keepMiddle); dummy.updateMatrix(); rocks.setMatrixAt(i,dummy.matrix);
      if(size>1.35 && Math.abs(x)>9 && start>35) this.hazards.push({x,z,radius:size*.85,type:'rock'});
    }
    group.add(rocks);
    // Long broken ridges frame the drop without closing off the ocean.
    for (const side of [-1,1]) {
      const ridge = new THREE.Mesh(mountainGeometry(55+hash(start,2)*30,35+hash(start,4)*35,start+side),basaltMaterial);
      ridge.position.set(side*(120+hash(start,side)*30),groundHeight(side*90,start,this.length)+9,start+28); ridge.rotation.y=hash(start,3)*6; ridge.scale.z=1.5; group.add(ridge);
    }
    if (zoneAt((start+32)/WORLD_SCALE,this.length) === 2) {
      for(let i=0;i<3;i++) { const z=start+10+i*17, x=lavaLine(z)+(i-1)*3; const slab = new THREE.Mesh(new THREE.CylinderGeometry(2.6,2.9,.55,6),basaltMaterial); slab.position.set(x,groundHeight(x,z,this.length)+.24,z); group.add(slab); this.slabs.push(slab); }
    }
  }
  makeLava(group,start,finish,lane) {
    const p=[],uv=[],idx=[]; const count=32;
    for(let j=0;j<=count;j++) { const z=start+(finish-start)*j/count,c= lavaLine(z,lane),w=lavaWidth(z,this.length,lane); for(const side of [-1,1]) { const x=c+side*w*(.85+.15*Math.sin(z*1.1));p.push(x,groundHeight(x,z,this.length)+.045,z);uv.push((side+1)*.5,z*.15); } }
    for(let j=0;j<count;j++) { const a=j*2;idx.push(a,a+2,a+1,a+2,a+3,a+1); }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
    if(!this.lavaMaterial) this.lavaMaterial=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{uTime:{value:0}},vertexShader:`varying vec2 vUv;varying vec3 vWorld;void main(){vUv=uv;vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}`,fragmentShader:`varying vec2 vUv;varying vec3 vWorld;uniform float uTime;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}void main(){vec2 p=vec2(vUv.x*5.,vUv.y*1.2-uTime*.055);p+=vec2(sin(p.y*.7),cos(p.x*.9))*.35;vec2 cell=floor(p),f=fract(p);float first=10.,second=10.;for(int y=-1;y<=1;y++){for(int x=-1;x<=1;x++){vec2 n=vec2(float(x),float(y));vec2 point=n+vec2(h(cell+n),h(cell+n+23.))-f;float d=dot(point,point);if(d<first){second=first;first=d;}else second=min(second,d);}}float vein=1.-smoothstep(.025,.17,second-first);float heat=.8+.2*sin(vUv.y*2.+uTime);vec3 color=mix(vec3(.055,.027,.029),vec3(3.1,.46,.025)*heat,vein);gl_FragColor=vec4(color,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});
    group.add(new THREE.Mesh(geo,this.lavaMaterial));
  }
  makeIslands() {
    const material=new THREE.MeshStandardMaterial({color:0x66636b,roughness:1,flatShading:true});
    for(let i=0;i<12;i++) {const x=(i-5.5)*250+hash(i,3)*130,z=this.end+350+hash(i,4)*1100,r=70+hash(i,5)*150,height=30+hash(i,7)*140;const island=new THREE.Mesh(mountainGeometry(r,height,i+10),material);island.position.set(x,height*.35-20,z);island.rotation.y=hash(i)*6;island.scale.z=1.3;island.userData.ownMaterial=true;this.root.add(island);}
  }
  makeCrater() {
    const y=groundHeight(-65,-85,this.length);
    const lake=new THREE.Mesh(new THREE.CircleGeometry(50,40),this.lavaMaterial);lake.rotation.x=-Math.PI/2;lake.position.set(-92,y-1,-90);lake.scale.set(1,1.8,1);this.root.add(lake);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(48,9,6,40),basaltMaterial);rim.rotation.x=Math.PI/2;rim.position.set(-92,y-3,-90);rim.scale.y=1.8;this.root.add(rim);
    this.fountain=new THREE.Group();this.fountain.position.set(-91,y+5,-92);this.root.add(this.fountain);
    const sparkMat=new THREE.MeshBasicMaterial({color:0xff6324});
    for(let i=0;i<18;i++){const spark=new THREE.Mesh(new THREE.IcosahedronGeometry(.7+hash(i)*.7,0),sparkMat);spark.userData.seed=i;this.fountain.add(spark);}
  }
  makeForest() {
    const start=this.end*3/7,finish=this.end*4/7;
    const stems=new THREE.InstancedMesh(new THREE.CylinderGeometry(.17,.3,1,5),paleMaterial,144),branches=new THREE.InstancedMesh(new THREE.CylinderGeometry(.06,.15,1,4),paleMaterial,288);
    for(let i=0;i<144;i++){const x=(hash(i,18)-.5)*125,z=start+hash(i,25)*(finish-start),h=3+hash(i,3)*7;if(Math.abs(x)<8){dummy.scale.setScalar(0);dummy.updateMatrix();stems.setMatrixAt(i,dummy.matrix);for(let k=0;k<2;k++)branches.setMatrixAt(i*2+k,dummy.matrix);continue;}const y=groundHeight(x,z,this.length);dummy.position.set(x,y+h/2,z);dummy.scale.set(1,h,1);dummy.rotation.set(.05,0,(hash(i)-.5)*.14);dummy.updateMatrix();stems.setMatrixAt(i,dummy.matrix);for(let k=0;k<2;k++){dummy.position.set(x+(k?-.8:.8),y+h*.68,z);dummy.scale.set(1,h*.45,1);dummy.rotation.z=k?.65:-.65;dummy.updateMatrix();branches.setMatrixAt(i*2+k,dummy.matrix);}this.hazards.push({x,z,radius:.6,type:'tree'});}
    this.root.add(stems,branches);
    for(let i=0;i<7;i++){const goat=new THREE.Group(),body=new THREE.Mesh(new THREE.BoxGeometry(.45,.5,.9),paleMaterial);body.position.y=.62;goat.add(body);const head=new THREE.Mesh(new THREE.BoxGeometry(.25,.35,.35),paleMaterial);head.position.set(0,.9,.52);goat.add(head);for(let k=0;k<4;k++){const leg=new THREE.Mesh(new THREE.BoxGeometry(.09,.45,.09),rockMaterial);leg.position.set(k%2?.18:-.18,.23,k<2?.3:-.3);goat.add(leg);}goat.userData={x:(i%2?-1:1)*(9+i*1.4),z:start+i*12,phase:i};this.root.add(goat);this.goats.push(goat);}
  }
  makeTube() {
    const start=this.end*4/7,finish=this.end*5/7;this.tubeStart=start;this.tubeEnd=finish;
    const verts=[],idx=[];const rows=Math.ceil((finish-start)/7),sides=16;
    for(let j=0;j<=rows;j++) for(let i=0;i<=sides;i++){const a=i/sides*Math.PI,z=start+j/rows*(finish-start),r=17+Math.sin(z*.13)*1.2;verts.push(Math.cos(a)*r,groundHeight(0,z,this.length)+Math.sin(a)*r,z);}
    for(let j=0;j<rows;j++)for(let i=0;i<sides;i++){if((j%7===2||j%7===3)&&i>5&&i<10)continue;const a=j*(sides+1)+i,b=a+sides+1;idx.push(a,a+1,b,b,a+1,b+1);}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geometry.setIndex(idx);geometry.computeVertexNormals();
    const mat=new THREE.MeshStandardMaterial({color:0x234f52,emissive:0x083336,emissiveIntensity:.6,side:THREE.DoubleSide,roughness:.7,flatShading:true});const tube=new THREE.Mesh(geometry,mat);tube.userData.ownMaterial=true;this.root.add(tube);
    for(let i=0;i<5;i++){const z=start+(finish-start)*i/5;const ring=new THREE.Mesh(new THREE.TorusGeometry(16.7,.07,4,24,Math.PI),new THREE.MeshBasicMaterial({color:0x57b0ac}));ring.position.set(0,groundHeight(0,z,this.length),z);ring.userData.ownMaterial=true;this.root.add(ring);}
  }
  makeVillage() {
    const start=this.end*5/7,finish=this.end*6/7;
    const wallMat=new THREE.MeshStandardMaterial({color:0xa19889,roughness:1,flatShading:true}),roofMat=new THREE.MeshStandardMaterial({color:0x75534c,roughness:1,flatShading:true});
    for(let i=0;i<16;i++){const x=(i%2?-1:1)*(14+hash(i,5)*22),z=start+8+hash(i,4)*(finish-start-12),w=4+hash(i,2)*4,h=4+hash(i,3)*4,y=groundHeight(x,z,this.length);const group=new THREE.Group();group.position.set(x,y,z);const house=new THREE.Mesh(new THREE.BoxGeometry(w,h,w),wallMat);house.position.y=h/2;house.userData.ownMaterial=true;group.add(house);const roof=new THREE.Mesh(new THREE.ConeGeometry(w*.78,2.7,4),roofMat);roof.rotation.y=Math.PI/4;roof.position.y=h+1.1;roof.userData.ownMaterial=true;group.add(roof);for(let k=0;k<2;k++){const win=new THREE.Mesh(new THREE.PlaneGeometry(.9,1.2),basaltMaterial);win.position.set((k-.5)*w*.42,h*.58,-w/2-.02);win.rotation.y=Math.PI;group.add(win);}this.root.add(group);this.hazards.push({x,z,radius:w*.65,type:'house'});}
    const z=start+(finish-start)*.55,x=-9,y=groundHeight(x,z,this.length);const bus=new THREE.Group();bus.position.set(x,y+.5,z);const body=new THREE.Mesh(new THREE.BoxGeometry(3,2.7,9),new THREE.MeshStandardMaterial({color:0xb49b67,roughness:.9}));body.position.y=1.4;body.userData.ownMaterial=true;bus.add(body);for(let i=0;i<6;i++){for(const side of [-1,1]){const window=new THREE.Mesh(new THREE.BoxGeometry(.025,1,1),basaltMaterial);window.position.set(side*1.52,1.9,-3.2+i*1.3);bus.add(window);}}this.root.add(bus);this.hazards.push({x,z,radius:2.4,type:'bus'});
    for(const x of [-5,5]){const railZ=start+6,railEnd=finish-8,y=groundHeight(x,railZ,this.length)+.42;const rail=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,railEnd-railZ,6),steelMaterial);rail.rotation.x=Math.PI/2+.24;rail.position.set(x,y-(railEnd-railZ)*.12,(railZ+railEnd)/2);this.root.add(rail);this.rails.push({x,start:railZ,end:railEnd});}
    const churchZ=finish-12,churchY=groundHeight(37,churchZ,this.length);const tower=new THREE.Mesh(new THREE.BoxGeometry(4,14,4),wallMat);tower.position.set(37,churchY+7,churchZ);this.root.add(tower);const cap=new THREE.Mesh(new THREE.ConeGeometry(3.8,5,4),roofMat);cap.position.set(37,churchY+16,churchZ);cap.rotation.y=Math.PI/4;this.root.add(cap);const bell=new THREE.Mesh(new THREE.CylinderGeometry(.5,.8,.9,8),steelMaterial);bell.position.set(37,churchY+12,churchZ-2);this.root.add(bell);this.bell=bell;
  }
  makeShip() {
    this.ship=new THREE.Group();this.ship.position.set(0,0,this.end+38);this.root.add(this.ship);
    const hull=new THREE.Mesh(new THREE.BoxGeometry(25,9,45),new THREE.MeshStandardMaterial({color:0x43565b,metalness:.35,roughness:.75}));hull.position.y=-1;hull.userData.ownMaterial=true;this.ship.add(hull);
    const deck=new THREE.Mesh(new THREE.BoxGeometry(24,.5,44),steelMaterial);deck.position.y=3.6;this.ship.add(deck);
    const cabin=new THREE.Mesh(new THREE.BoxGeometry(13,8,9),new THREE.MeshStandardMaterial({color:0xd0ccc0,roughness:.8}));cabin.position.set(0,7.6,12);cabin.userData.ownMaterial=true;this.ship.add(cabin);
    const window=new THREE.Mesh(new THREE.BoxGeometry(11,2,9.2),new THREE.MeshStandardMaterial({color:0x42636c,metalness:.6,roughness:.2}));window.position.set(0,9,12);window.userData.ownMaterial=true;this.ship.add(window);
    const mast=new THREE.Mesh(new THREE.CylinderGeometry(.12,.18,17,6),steelMaterial);mast.position.set(0,16,15);this.ship.add(mast);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(4,.13,5,32),new THREE.MeshBasicMaterial({color:0xffb270}));ring.rotation.x=-Math.PI/2;ring.position.set(0,3.89,-7);ring.userData.ownMaterial=true;this.ship.add(ring);
    for(const side of [-1,1]){const rail=new THREE.Mesh(new THREE.BoxGeometry(.12,1,40),paleMaterial);rail.position.set(side*11.5,4.6,0);this.ship.add(rail);}
  }
  makeBombs(){
    for(let i=0;i<8;i++){const mesh=new THREE.Mesh(rockGeometry,new THREE.MeshStandardMaterial({color:0x3e2928,emissive:0xfc4c16,emissiveIntensity:.8,flatShading:true}));mesh.scale.setScalar(1+hash(i,2));mesh.userData.ownMaterial=true;mesh.visible=false;this.root.add(mesh);const marker=new THREE.Mesh(new THREE.RingGeometry(1.6,2,20),new THREE.MeshBasicMaterial({color:0xff702a,transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false}));marker.rotation.x=-Math.PI/2;marker.userData.ownMaterial=true;this.root.add(marker);this.bombs.push({mesh,marker,x:(hash(i,4)-.5)*65,z:this.end*(1.1+hash(i,5)*.85)/7,t:hash(i)*6,hit:false});}
  }
  makeCloud(){
    this.cloudMaterial=new THREE.ShaderMaterial({transparent:true,side:THREE.BackSide,depthWrite:false,uniforms:{uTime:{value:0},uCamera:{value:new THREE.Vector3()}},vertexShader:`varying vec3 vLocal;void main(){vLocal=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec3 vLocal;uniform vec3 uCamera;uniform float uTime;
    float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fbm(vec3 p){return noise(p)*.55+noise(p*2.07)*.28+noise(p*4.1)*.12;}
    void main(){vec3 rd=normalize(vLocal-uCamera),inv=1./rd;vec3 t0=(-vec3(130.,60.,65.)-uCamera)*inv,t1=(vec3(130.,60.,65.)-uCamera)*inv;vec3 mn=min(t0,t1),mx=max(t0,t1);float near=max(max(mn.x,mn.y),mn.z),far=min(min(mx.x,mx.y),mx.z);near=max(near,0.);float stepSize=(far-near)/28.;vec4 sum=vec4(0.);for(int i=0;i<28;i++){vec3 p=uCamera+rd*(near+(float(i)+.5)*stepSize);vec3 q=p*.045+vec3(0.,-uTime*.07,uTime*.10);float n=fbm(q);float edge=1.-smoothstep(.65,1.,length(p/vec3(160.,80.,90.)));float density=max(0.,n-.28)*edge*.36;float a=1.-exp(-density*stepSize);vec3 col=mix(vec3(.16,.135,.14),vec3(.46,.39,.35),clamp(p.y/100.+n*.5,0.,1.));float flash=pow(max(sin(uTime*1.9+sin(uTime*.9)*4.),0.),60.);col+=vec3(.58,.42,.4)*flash*n;sum.rgb+=(1.-sum.a)*col*a;sum.a+=(1.-sum.a)*a;if(sum.a>.98)break;}gl_FragColor=sum;}`});
    this.cloud=new THREE.Mesh(new THREE.BoxGeometry(260,120,130),this.cloudMaterial);this.scene.add(this.cloud);
  }
  makeParticles(){
    this.dustCount=280;this.dustPositions=new Float32Array(this.dustCount*3);this.dustLife=new Float32Array(this.dustCount);this.dustVelocity=new Float32Array(this.dustCount*3);this.dustIndex=0;
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(this.dustPositions,3));
    const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(16,16,0,16,16,16);gradient.addColorStop(0,'rgba(255,255,255,.5)');gradient.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,32,32);
    this.dust=new THREE.Points(geo,new THREE.PointsMaterial({color:0xb7a99f,size:.8,map:new THREE.CanvasTexture(canvas),transparent:true,opacity:.4,depthWrite:false}));this.scene.add(this.dust);
    const embers=new Float32Array(100*3);for(let i=0;i<100;i++){embers[i*3]=(hash(i,1)-.5)*180;embers[i*3+1]=hash(i,2)*90;embers[i*3+2]=(hash(i,3)-.5)*180;}const emberGeo=new THREE.BufferGeometry();emberGeo.setAttribute('position',new THREE.BufferAttribute(embers,3));this.embers=new THREE.Points(emberGeo,new THREE.PointsMaterial({color:0xffa05a,size:.11,transparent:true,opacity:.8,depthWrite:false}));this.scene.add(this.embers);
    this.trackPositions=new Float32Array(720*3);this.trackCount=0;const trackGeo=new THREE.BufferGeometry();trackGeo.setAttribute('position',new THREE.BufferAttribute(this.trackPositions,3));this.tracks=new THREE.LineSegments(trackGeo,new THREE.LineBasicMaterial({color:0x13141a,transparent:true,opacity:.45}));this.scene.add(this.tracks);this.lastTrack=null;
  }
  emitDust(position,steer,speed){
    for(let k=0;k<2+Math.floor(Math.abs(steer)*3);k++){const i=this.dustIndex++%this.dustCount,o=i*3;this.dustPositions[o]=position.x+(Math.random()-.5)*.7;this.dustPositions[o+1]=position.y+.12;this.dustPositions[o+2]=position.z-.5;this.dustLife[i]=.6+Math.random()*.6;this.dustVelocity[o]=-steer*4+(Math.random()-.5)*2;this.dustVelocity[o+1]=.7+Math.random()*1.5;this.dustVelocity[o+2]=-speed*.12;}
    if(this.lastTrack&&this.lastTrack.distanceTo(position)<3){const o=(this.trackCount++%360)*6;this.trackPositions.set([this.lastTrack.x,this.lastTrack.y+.03,this.lastTrack.z,position.x,position.y+.03,position.z],o);this.tracks.geometry.attributes.position.needsUpdate=true;}if(!this.lastTrack)this.lastTrack=new THREE.Vector3();this.lastTrack.copy(position);
  }
  update(time,dt,position,ashZ,camera,active){
    this.lavaMaterial.uniforms.uTime.value=time;this.oceanMaterial.uniforms.uTime.value=time;this.sky.position.copy(camera.position);
    this.lavaLight.position.set(lavaLine(position.z+this.origin),position.y+1,position.z+2);this.riderLight.position.copy(position).add(new THREE.Vector3(-2,4,-3));
    this.cloud.position.set(0,groundHeight(0,ashZ,this.length)+32,ashZ-this.origin-35);this.cloudMaterial.uniforms.uTime.value=time;this.cloudMaterial.uniforms.uCamera.value.copy(camera.position).sub(this.cloud.position);
    this.embers.position.copy(position);this.embers.rotation.y=time*.018;
    for(let i=0;i<this.dustCount;i++){const o=i*3;if(this.dustLife[i]>0){this.dustLife[i]-=dt;for(let a=0;a<3;a++)this.dustPositions[o+a]+=this.dustVelocity[o+a]*dt;}else{this.dustPositions[o+1]=-1000;}}this.dust.geometry.attributes.position.needsUpdate=true;
    const globalZ=position.z+this.origin;
    for(const chunk of this.chunks)chunk.group.visible=chunk.finish>globalZ-130&&chunk.start<globalZ+580;
    if(this.fountain)for(const spark of this.fountain.children){const seed=spark.userData.seed,t=(time*.45+hash(seed))%1;spark.position.set(Math.sin(seed*3)*t*14,t*(1-t)*105,Math.cos(seed*4)*t*13);spark.scale.setScalar(.4+(1-t)*.6);}
    for(const slab of this.slabs){slab.rotation.x=Math.sin(time+slab.position.z)*.06;slab.rotation.z=Math.sin(time*1.1+slab.position.z)*.06;}
    if(active)for(const goat of this.goats){const data=goat.userData;if(globalZ>this.end*3/7-15&&globalZ<this.end*4/7+5)data.z=Math.max(data.z,globalZ+8+data.phase*3);goat.position.set(data.x,groundHeight(data.x,data.z,this.length)+Math.abs(Math.sin(time*9+data.phase))*.22,data.z);goat.children.slice(2).forEach((leg,i)=>leg.rotation.x=Math.sin(time*12+i*Math.PI)*.5);}
    for(const bomb of this.bombs){const t=(time+bomb.t)%7;bomb.mesh.visible=t<3.5;bomb.marker.visible=t<3.5;bomb.mesh.position.set(bomb.x,groundHeight(bomb.x,bomb.z,this.length)+Math.max(0,60-t*t*5),bomb.z);bomb.marker.position.set(bomb.x,groundHeight(bomb.x,bomb.z,this.length)+.08,bomb.z);bomb.mesh.rotation.x=time;bomb.marker.scale.setScalar(.8+Math.sin(t*5)*.2);bomb.hit=t>3.2&&t<3.6;}
    if(this.bell)this.bell.rotation.z=Math.sin(time*2)*.2;
    if(this.ship)this.ship.rotation.z=Math.sin(time*.5)*.008;
  }
  setTime(index){const night=index===1?.55:index===2?1:0;this.skyMaterial.uniforms.uNight.value=night;this.oceanMaterial.uniforms.uNight.value=night;this.sunLight.intensity=2.6-night*2.3;this.ambient.intensity=1.7-night*.7;this.scene.fog.color.set(index===0?0xbba397:index===1?0x6c8298:0x2c354d);}
  shiftOrigin(amount){this.origin+=amount;this.root.position.z-=amount;for(let i=2;i<this.dustPositions.length;i+=3)this.dustPositions[i]-=amount;for(let i=2;i<this.trackPositions.length;i+=3)this.trackPositions[i]-=amount;this.tracks.geometry.attributes.position.needsUpdate=true;if(this.lastTrack)this.lastTrack.z-=amount;}
  resetEffects(){this.origin=0;this.dustLife.fill(0);this.trackPositions.fill(0);this.tracks.geometry.attributes.position.needsUpdate=true;this.trackCount=0;this.lastTrack=null;this.dust.position.z=0;this.tracks.position.z=0;this.root.position.z=0;}
}

function mountainGeometry(radius,height,seed){
  const geo=new THREE.ConeGeometry(radius,height,11,5),pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),angle=Math.atan2(z,x),f=1+Math.sin(angle*3+seed)*.18+Math.sin(angle*7+seed*2)*.1;pos.setXYZ(i,x*f+(y/height+.5)*radius*.20,y+(Math.sin(angle*5+seed)*.06)*height*(1-Math.abs(y/height)*2),z*f);}
  geo.computeVertexNormals();return geo;
}
