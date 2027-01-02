export const WORLD_SCALE = 0.32;
export const ROUTES = { full: { length: 3600, label: 'The full descent' }, rush: { length: 1100, label: 'The rush' } };
export const ZONES = ['CRATER RIM', 'BOMB FIELDS', 'LAVA RIVER', 'WHITE FOREST', 'THE LAVA TUBE', 'GHOST VILLAGE', 'THE LAST LEAP'];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export function hash(a, b = 0) { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); }
export function zoneAt(distance, length) { return Math.min(6, Math.floor(clamp(distance / length, 0, .9999) * 7)); }
export const smooth = (a,b,v) => { const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t); };
export function noise2(x,z) {
  const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  return lerp(lerp(hash(ix,iz),hash(ix+1,iz),u),lerp(hash(ix,iz+1),hash(ix+1,iz+1),u),v);
}
export function routeCenter(z,length) {
  const p=clamp(z/(length*WORLD_SCALE),0,1),fade=smooth(0,.08,p)*(1-smooth(.89,1,p));
  return (Math.sin(p*Math.PI*3)*9+Math.sin(p*Math.PI*9)*3)*fade;
}
export function turnSections(length) {
  const ratios=length>2000?[.09,.175,.265,.455,.515,.785,.85,.935]:[.15,.26,.47,.79,.9];
  return ratios.map((p,i)=>({z:p*length*WORLD_SCALE,side:length<2000&&i===0?-1:i%2?-1:1,amplitude:length<2000&&i===0?12.5:10.5,width:length>2000?23:13}));
}
export function racingLine(z,length) {
  let x=routeCenter(z,length);
  for(const turn of turnSections(length))x+=turn.side*turn.amplitude*Math.exp(-Math.pow((z-turn.z)/turn.width,4));
  return x;
}
export function jumpSections(length) {
  const lava=(length>2000?[.232,.342,.399]:[.235,.405]).map((p,i)=>({z:p*length*WORLD_SCALE,halfWidth:i?4:2.8,slab:i>0,kind:'lava',x:racingLine(p*length*WORLD_SCALE,length)}));
  const busZ=(5/7+.55/7)*length*WORLD_SCALE;
  return [...lava,{z:busZ,halfWidth:4.5,slab:false,kind:'bus',x:racingLine(busZ,length)}];
}
const kickerCache=new Map();
export function kickerSections(length){
  if(kickerCache.has(length))return kickerCache.get(length);
  const sections=(length>2000?[.045,.14,.30,.60,.89]:[.075,.31,.62]).map((p,i)=>{
    const z=p*length*WORLD_SCALE;return {id:`kicker-${i}`,z,x:routeCenter(z,length)+(i%2?-1:1)*7,width:3.5};
  });
  kickerCache.set(length,sections);return sections;
}
export function groundHeight(x, z, length) {
  const end=length*WORLD_SCALE,p=z/end,dx=x-routeCenter(z,length),edge=smooth(35,210,Math.abs(dx));
  const base=18+(end-z)*.27;
  const mountains=edge*(18+noise2(x*.014+12,z*.019)*44)+edge*edge*noise2(x*.07,z*.06)*12;
  const dunes=(noise2(x*.046,z*.04)-.5)*3.2+(noise2(x*.14+10,z*.11)-.5)*.6;
  const bank=Math.pow(Math.max(0,Math.min(Math.abs(dx),27)-7),2)*.10*smooth(4/7,4/7+.018,p)*(1-smooth(5/7-.018,5/7,p));
  const lip=smooth(end-11,end,z)*3.5;
  const craterR=Math.hypot((x-60)/40,(z-25)/78),bowl=-70*(1-smooth(.68,1.05,craterR))+4*Math.exp(-Math.pow((craterR-1.08)/.10,2));
  let kick=0;for(const k of kickerSections(length))if(Math.abs(z-k.z)<7&&Math.abs(x-k.x)<5)kick+=1.6*smooth(k.z-7,k.z,z)*(1-smooth(k.z,k.z+1.5,z))*(1-smooth(2.8,5,Math.abs(x-k.x)));
  return base+mountains+dunes+bank+lip+bowl+kick;
}
export function lavaLine(z,lane=0,length=3600) { return routeCenter(z,length)+(lane===0?-23+Math.sin(z*.027)*5:24+Math.sin(z*.021+2)*5); }
export function lavaWidth(z,length,lane=0) { const zone=zoneAt(z/WORLD_SCALE,length);return zone===2?(lane===0?8.5:6):zone===4?.7:lane===0?2.1:1.2; }
export function onSlab(x,z,length) { return jumpSections(length).some(s=>s.slab&&Math.abs(z-s.z)<3.3&&Math.abs(x-s.x)<3.1); }
export function isLava(x,z,length) {
  if(onSlab(x,z,length))return false;
  if(jumpSections(length).some(s=>s.kind==='lava'&&Math.abs(z-s.z)<s.halfWidth&&Math.abs(x-routeCenter(z,length))<40))return true;
  return [0,1].some(l=>Math.abs(x-lavaLine(z,l,length))<lavaWidth(z,length,l));
}
export function formatDistance(n) { return Math.floor(n).toLocaleString('en-US'); }
export function formatTime(seconds) { return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`; }
export const BOARDS = [{ name: 'The Original', color: '#be8d5d', unlock: 0 },{ name: 'Cinder', color: '#30343c', unlock: 1500 },{ name: 'Drifter', color: '#668e91', unlock: 5000 },{ name: 'Hotline', color: '#e96e42', unlock: 10000 },{ name: 'Afterglow', color: '#e7d9b6', unlock: 20000 }];
export const SUITS = [{ name: 'Rescue orange', color: '#ed7135', unlock: 0 },{ name: 'Glacier', color: '#b9d5d6', unlock: 2500 },{ name: 'Ash black', color: '#434a50', unlock: 8000 },{ name: 'Sulphur', color: '#d6b74b', unlock: 15000 }];
export const TIMES = [{ name: 'Golden hour', unlock: 0 },{ name: 'Blue hour', unlock: 6000 },{ name: 'Nightfall', unlock: 12000 }];
export const defaultSave = () => ({ totalDistance: 0, best: { full: 0, rush: 0 }, records:{flow:{full:0,rush:0},eruption:{full:0,rush:0}},medals:{full:0,rush:0},challenges:0,challengeBest:0,attempts:0,board: 0, suit: 0, time: 0, sound: false });
export function sanitizeSave(data) {
  const save = defaultSave(); if (!data || typeof data !== 'object') return save;
  if (Number.isFinite(data.totalDistance)) save.totalDistance = Math.max(0, data.totalDistance);
  for (const r of ['full','rush']) if (Number.isFinite(data.best?.[r])) save.best[r] = Math.max(0, data.best[r]);
  for(const style of ['flow','eruption'])for(const r of ['full','rush']){const n=data.records?.[style]?.[r]??(style==='flow'?save.best[r]:0);if(Number.isFinite(n))save.records[style][r]=Math.max(0,n);}
  for(const r of ['full','rush'])if(Number.isInteger(data.medals?.[r]))save.medals[r]=clamp(data.medals[r],0,3);
  for(const key of ['challenges','challengeBest','attempts'])if(Number.isSafeInteger(data[key]))save[key]=clamp(data[key],0,1000000);
  for (const [key, choices] of [['board',BOARDS],['suit',SUITS],['time',TIMES]]) if (Number.isInteger(data[key]) && choices[data[key]]?.unlock <= save.totalDistance) save[key] = data[key];
  save.sound = data.sound === true; return save;
}
export function loadSave() { try { return sanitizeSave(JSON.parse(localStorage.getItem('ashfall-v1'))); } catch { return defaultSave(); } }
export function writeSave(save) { try { localStorage.setItem('ashfall-v1', JSON.stringify(save)); } catch { /* Storage may be disabled. The ride still works. */ } }
