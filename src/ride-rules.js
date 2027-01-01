import {clamp} from './core.js';

export const STYLES={
  flow:{name:'Flow',ashSpeed:19.5,ashStart:100,landingAssist:14,impactGrace:1.6},
  eruption:{name:'Eruption',ashSpeed:23,ashStart:65,landingAssist:8,impactGrace:1.0}
};
// A scraped edge is a speed/score cost. Only a square, fast impact can end an Eruption run.
export function impactResponse({style,speed,offset,radius}){
  const frontal=Math.abs(offset)<Math.max(.25,radius*.48);
  return {fatal:style==='eruption'&&frontal&&speed>24,retainedSpeed:frontal?.64:.83};
}
export function landingQuality(spin,flip){
  const error=Math.max(Math.abs(Math.atan2(Math.sin(spin),Math.cos(spin))),Math.abs(Math.atan2(Math.sin(flip),Math.cos(flip))));
  return error<.55?'perfect':error<1.65?'clean':'sketchy';
}
export function updateBurn(value,onLava,dt,boosting=false){
  return clamp(value+(onLava?dt:-(boosting?2.4:1.15)*dt),0,3.1);
}
export function rideGoals(){return [
  {id:'clean',label:'Keep a clean line for 12 seconds',target:12,value:0,done:false},
  {id:'air',label:'Land two jumps',target:2,value:0,done:false},
  {id:'style',label:'Earn 800 style points',target:800,value:0,done:false}
];}
export function medalFor(goals){return ['EXPLORER','BRONZE','SILVER','GOLD'][goals.filter(g=>g.done).length];}
