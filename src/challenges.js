import {clamp} from './core.js';

const challenges = [
  {id:'first-air',title:'First flight',label:'Land one jump',metric:'landings',target:1,tip:'Hold jump, release, then let the board settle.'},
  {id:'spark-hunter',title:'Follow the fire',label:'Collect 5 sparks in one ride',metric:'sparks',target:5,tip:'The glowing diamonds refill heat. Carve through them.'},
  {id:'clean-line',title:'Find your flow',label:'Ride 15 seconds without scraping',metric:'clean',target:15,tip:'Use soft turns and leave room around rocks.'},
  {id:'double-air',title:'Frequent flyer',label:'Land 3 jumps in one ride',metric:'landings',target:3,tip:'Small hops count. Orange flags mark bigger jumps.'},
  {id:'style',title:'Make a statement',label:'Earn 800 style points in one ride',metric:'style',target:800,tip:'Hold GRAB in the air, or skim rocks for close calls.'},
  {id:'spark-line',title:'Light the mountain',label:'Collect 10 sparks in one ride',metric:'sparks',target:10,tip:'Watch for the next trail, then line up early.'},
  {id:'close-calls',title:'Living on the edge',label:'Make 3 close calls in one ride',metric:'nearMisses',target:3,tip:'Pass beside rocks without touching them.'},
  {id:'rescue',title:'The great escape',label:'Reach the rescue ship',metric:'rescues',target:1,tip:'Keep speed over the final lip and aim for the deck.'}
];

export function challengeAt(completed=0){
  const index=Math.max(0,Math.floor(completed)),lap=Math.floor(index/challenges.length);
  const base=challenges[index%challenges.length];
  return {...base,number:index+1,target:base.target+(base.metric==='rescues'?0:Math.min(lap,3)*Math.ceil(base.target*.25)),reward:500+Math.min(lap,3)*250};
}
export function challengeValue(challenge,metrics){return clamp(Math.floor(metrics[challenge.metric]||0),0,challenge.target);}
export function riderTitle(completed){return completed>=16?'VOLCANO LEGEND':completed>=8?'ASH RIDER':completed>=4?'TRAILBLAZER':completed>=1?'SPARK SEEKER':'NEW ARRIVAL';}

// Integrate distance at the current multiplier. A scrape cannot erase points
// already earned, and a late trick cannot multiply the entire descent.
export function distancePoints(previous,current,multiplier){return Math.max(0,current-previous)*clamp(multiplier,1,5);}
