// Original Sound-generated score plus filtered ash, breathing and volcanic impacts.
export class AudioWorld {
  constructor(){this.enabled=false;this.ctx=null;}
  async enable(enabled){
    this.enabled=enabled;
    if(enabled&&!this.ctx){
      const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext)return;
      this.ctx=new AudioContext();const ctx=this.ctx;this.master=ctx.createGain();this.master.gain.value=.4;this.master.connect(ctx.destination);
      const buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=(last+Math.random()*.04-.02)/1.02;data[i]=last*7;}
      const noise=ctx.createBufferSource();noise.buffer=buffer;noise.loop=true;
      const wind=ctx.createBiquadFilter();wind.type='lowpass';wind.frequency.value=450;this.wind=ctx.createGain();this.wind.gain.value=.01;noise.connect(wind).connect(this.wind).connect(this.master);
      const low=ctx.createBiquadFilter();low.type='lowpass';low.frequency.value=95;this.rumble=ctx.createGain();this.rumble.gain.value=.15;noise.connect(low).connect(this.rumble).connect(this.master);
      this.breath=ctx.createGain();this.breath.gain.value=.01;const breathFilter=ctx.createBiquadFilter();breathFilter.type='bandpass';breathFilter.frequency.value=320;breathFilter.Q.value=.6;noise.connect(breathFilter).connect(this.breath).connect(this.master);noise.start();
    }
    if(this.ctx){if(enabled){await this.ctx.resume();this.master.gain.setTargetAtTime(.4,this.ctx.currentTime,.15);this.loadScore();}else this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.1);}
  }
  async loadScore(){
    if(this.scoreLoading)return;this.scoreLoading=true;
    try{const response=await fetch(new URL(import.meta.env.BASE_URL+'audio/ashfall-score.mp3',document.baseURI));if(!response.ok)return;const buffer=await this.ctx.decodeAudioData(await response.arrayBuffer());this.music=this.ctx.createBufferSource();this.music.buffer=buffer;this.music.loop=true;this.musicGain=this.ctx.createGain();this.musicGain.gain.value=0;this.music.connect(this.musicGain).connect(this.master);this.music.start();}catch{ /* Environmental sound remains available when a media request fails. */ }
  }
  update(speed,ashGap,time,active,finalJump=false){if(!this.ctx||!this.enabled)return;const now=this.ctx.currentTime,pressure=Math.max(0,Math.min(1,(120-ashGap)/120));this.wind.gain.setTargetAtTime(active&&!finalJump?.025+speed*.005:.018,now,.15);this.rumble.gain.setTargetAtTime(finalJump?.001:.12+Math.max(0,100-ashGap)*.003,now,.25);this.breath.gain.setTargetAtTime(active?.025+(Math.sin(time*2.2)*.5+.5)*.09:.01,now,.1);if(this.musicGain){this.musicGain.gain.setTargetAtTime(active&&!finalJump?.18+pressure*.22:0,now,finalJump?.10:.4);this.music.playbackRate.setTargetAtTime(.93+speed*.0028+pressure*.04,now,.5);}}
  impact(strength=1){if(!this.ctx||!this.enabled)return;const ctx=this.ctx,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.setValueAtTime(78,ctx.currentTime);osc.frequency.exponentialRampToValueAtTime(24,ctx.currentTime+.4);gain.gain.setValueAtTime(.28*strength,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.6);osc.connect(gain).connect(this.master);osc.start();osc.stop(ctx.currentTime+.65);osc.onended=()=>{osc.disconnect();gain.disconnect();};}
}
