// audio.js — procedural WebAudio engine.
// Ambience loops are the generated WAVs in assets/audio/ (ocean/wind/rain/fire).
// Everything else (chop, craft, thunder, radio, roar, UI, generative music) is
// synthesized live so it needs no files and syncs exactly to gameplay.
export class SoundEngine {
  constructor(){
    this.ctx=null; this.master=null; this.muted=false; this.loaded=false;
    this.loops={}; this.musicOn=true;
  }
  init(){
    if(this.ctx) { if(this.ctx.state==='suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value=0.9;
    this.master.connect(this.ctx.destination);
    this.loadLoops();
    this.startDrone();
  }
  async loadLoops(){
    const defs=[['ocean','assets/audio/ocean.wav',0.5],['wind','assets/audio/wind.wav',0.25],
                ['rain','assets/audio/rain.wav',0],['fire','assets/audio/campfire.wav',0]];
    for(const [name,url,vol] of defs){
      try{
        const buf=await (await fetch(url)).arrayBuffer();
        const audio=await this.ctx.decodeAudioData(buf);
        const src=this.ctx.createBufferSource(); src.buffer=audio; src.loop=true;
        const g=this.ctx.createGain(); g.gain.value=vol;
        src.connect(g); g.connect(this.master); src.start();
        this.loops[name]={src,g}; 
      }catch(e){ /* synth fallbacks below still cover most cues */ }
    }
    this.loaded=true;
  }
  setLoop(name, vol){
    const L=this.loops[name]; if(!L||!this.ctx) return;
    L.g.gain.setTargetAtTime(this.muted?0:Math.max(0,Math.min(1,vol)), this.ctx.currentTime, 0.6);
  }
  noiseBurst(dur=0.15, freq=800, gain=0.4, type='bandpass'){
    if(!this.ctx||this.muted) return;
    const c=this.ctx, t=c.currentTime;
    const len=Math.floor(c.sampleRate*dur);
    const buf=c.createBuffer(1,len,c.sampleRate); const d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
    const src=c.createBufferSource(); src.buffer=buf;
    const f=c.createBiquadFilter(); f.type=type; f.frequency.value=freq; f.Q.value=0.9;
    const g=c.createGain(); g.gain.setValueAtTime(gain,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
  }
  tone(freq,dur=0.15,type='sine',gain=0.25,slideTo=null,delay=0){
    if(!this.ctx||this.muted) return;
    const c=this.ctx,t=c.currentTime+delay;
    const o=c.createOscillator(), g=c.createGain();
    o.type=type; o.frequency.setValueAtTime(freq,t);
    if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20,slideTo),t+dur);
    g.gain.setValueAtTime(gain,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t+dur+0.02);
  }
  // ---- named game cues ----
  click(){ this.tone(880,0.06,'triangle',0.12); }
  pickup(){ this.tone(520,0.09,'sine',0.2,760); this.tone(1040,0.1,'sine',0.12,null,0.05); }
  chop(){ this.noiseBurst(0.09,300,0.6,'lowpass'); this.tone(120,0.08,'triangle',0.35,60); }
  mine(){ this.noiseBurst(0.08,1800,0.4); this.tone(2200,0.06,'square',0.08,1400); }
  hitFlesh(){ this.noiseBurst(0.12,500,0.5,'lowpass'); }
  swing(){ this.noiseBurst(0.14,1200,0.16); }
  craft(){ this.noiseBurst(0.07,900,0.3); this.delayed(()=>this.noiseBurst(0.07,700,0.3),90); this.tone(660,0.12,'triangle',0.15,880,0.12); }
  eat(){ this.noiseBurst(0.08,700,0.25); this.delayed(()=>this.noiseBurst(0.08,600,0.25),160); }
  drink(){ this.tone(320,0.18,'sine',0.18,180); this.delayed(()=>this.tone(260,0.15,'sine',0.15,150),180); }
  hurt(){ this.tone(180,0.2,'sawtooth',0.3,90); }
  splash(){ this.noiseBurst(0.35,900,0.35); }
  jump(){ this.noiseBurst(0.1,500,0.1); }
  land(){ this.tone(90,0.1,'sine',0.25,50); }
  thunder(){ this.noiseBurst(1.6,120,0.9,'lowpass'); this.delayed(()=>this.noiseBurst(0.8,80,0.6,'lowpass'),260); }
  shoot(){ this.noiseBurst(0.18,2600,0.7,'highpass'); this.tone(160,0.12,'square',0.3,60); }
  bow(){ this.tone(240,0.08,'triangle',0.25,90); this.noiseBurst(0.06,2000,0.15); }
  arrowHit(){ this.noiseBurst(0.1,900,0.4); }
  explosion(){ this.noiseBurst(2.2,90,1.0,'lowpass'); this.tone(55,1.6,'sine',0.7,28); }
  roar(){ if(!this.ctx||this.muted) return; const c=this.ctx;
    [70,95,140].forEach((f,i)=>{ this.tone(f,1.6,'sawtooth',0.28,f*0.45,i*0.03); });
    this.noiseBurst(1.4,300,0.5,'lowpass'); }
  animalCall(){ this.tone(700,0.15,'sine',0.08,1100); this.delayed(()=>this.tone(900,0.12,'sine',0.07,600),200); }
  quest(){ [523,659,784].forEach((f,i)=>this.tone(f,0.22,'triangle',0.16,null,i*0.09)); }
  radioStatic(dur=1.2){ this.noiseBurst(dur,1600,0.16,'bandpass'); }
  radioBeep(){ this.tone(1200,0.08,'square',0.1); }
  guardianHit(){ this.tone(140,0.25,'sawtooth',0.3,60); this.noiseBurst(0.2,800,0.3); }
  heartbeat(){ this.tone(55,0.12,'sine',0.5,40); this.delayed(()=>this.tone(50,0.1,'sine',0.35,38),180); }
  delayed(fn,ms){ setTimeout(fn,ms); }
  // ---- generative ambient music: soft drone + sparse pentatonic plucks ----
  startDrone(){
    if(!this.ctx) return;
    const c=this.ctx;
    const g=c.createGain(); g.gain.value=0.035; g.connect(this.master);
    [110,164.8,220].forEach(f=>{ const o=c.createOscillator(); o.type='sine'; o.frequency.value=f; o.connect(g); o.start(); });
    const scale=[261.6,293.7,329.6,392,440,523.3,587.3];
    const pluck=()=>{
      if(!this.muted && this.musicOn && document.visibilityState==='visible'){
        const f=scale[Math.floor(Math.random()*scale.length)];
        this.tone(f,1.4,'triangle',0.045);
        if(Math.random()<0.3) this.tone(f*2,0.8,'sine',0.02,null,0.15);
      }
      this._musicTimer=setTimeout(pluck, 2600+Math.random()*4200);
    };
    pluck();
    this._droneGain=g;
  }
  setTension(v){ // boss/storm: raise drone slightly
    if(this._droneGain&&this.ctx) this._droneGain.gain.setTargetAtTime(0.035+v*0.05,this.ctx.currentTime,1);
  }
  setMuted(m){ this.muted=m; if(this.master&&this.ctx) this.master.gain.setTargetAtTime(m?0:0.9,this.ctx.currentTime,0.2); }
}
