import {racingLine,jumpSections,turnSections,WORLD_SCALE} from '../src/core.js';
import {makeCourse} from '../src/course.js';

export class TestRider{
  constructor(page,length){this.page=page;this.length=length;this.bus=makeCourse(length).hazards.find(h=>h.type==='bus');this.steer=0;this.boost=false;this.jumpHeld=false;this.jumpTarget=null;this.jumpGroundTime=0;this.lastStepTime=0;this.jumped=new Set();}
  async reset(){for(const key of ['KeyA','KeyD','Space','ShiftLeft','ArrowUp'])await this.page.keyboard.up(key);this.steer=0;this.boost=false;this.jumpHeld=false;this.jumpTarget=null;this.jumpGroundTime=0;this.lastStepTime=0;this.jumped.clear();await this.page.keyboard.down('ArrowUp');}
  async step(s){
    const page=this.page,z=s.position.z;
    const dt=Math.max(0,Math.min(.1,s.routeTime-this.lastStepTime));this.lastStepTime=s.routeTime;if(this.jumpHeld&&s.grounded)this.jumpGroundTime+=dt;
    let target=racingLine(Math.min(this.length*WORLD_SCALE,z+s.speed*.30),this.length);
    if(this.length<2000){const turns=turnSections(this.length);let turn=z<turns[0].z+4?turns[0]:turns.find(t=>z>=t.z-26&&z<t.z+4);if(!s.grounded&&this.jumped.size){const landingTurn=turns.filter(t=>t.z>z&&t.z-z<s.speed*2.4).at(-1);if(landingTurn)turn=landingTurn;}if(turn)target=racingLine(turn.z,this.length);}
    const busDistance=z-this.bus.z,busJump=this.length<2000&&busDistance>-38&&busDistance<43&&(!s.grounded||this.jumpHeld),busWeight=busJump?0:Math.exp(-Math.pow(busDistance/(busDistance>0?8:20),4)),safeBusX=this.bus.x+(this.bus.x<0?1:-1)*(this.bus.radius+3.4);target+=(safeBusX-target)*busWeight;
    const error=target-s.position.x,next=error>1.1?-1:error< -1.1?1:0;
    if(next!==this.steer){if(this.steer)await page.keyboard.up(this.steer===1?'KeyD':'KeyA');if(next)await page.keyboard.down(next===1?'KeyD':'KeyA');this.steer=next;}
    for(const [i,section] of jumpSections(this.length).entries()){
      if(section.kind==='bus'&&this.length>2000)continue;
      const gap=section.z-z,threshold=section.kind==='bus'?Math.max(38,s.speed*1.45):Math.max(25,s.speed*1.05);
      if(!this.jumped.has(i)&&!this.jumpHeld&&s.grounded&&gap>0&&gap<threshold){this.jumpHeld=true;this.jumpTarget=section;this.jumpGroundTime=0;this.jumped.add(i);await page.keyboard.down('Space');}
    }
    if(this.jumpHeld&&s.grounded){const gap=this.jumpTarget.z-z,releaseGap=this.jumpTarget.kind==='bus'?16:12,minCharge=this.jumpTarget.kind==='bus'?.65:.28;if(gap<releaseGap&&(this.jumpGroundTime>minCharge||gap<8)){await page.keyboard.up('Space');this.jumpHeld=false;}}
    const wantBoost=s.ashGap<85&&s.heat>.12&&!this.jumpHeld&&z<this.length*WORLD_SCALE-65;
    if(wantBoost!==this.boost){if(wantBoost)await page.keyboard.down('ShiftLeft');else await page.keyboard.up('ShiftLeft');this.boost=wantBoost;}
  }
}
