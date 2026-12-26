// creatures.js — animals, predators, Sarah (companion AI), birds, river fish
// and THE GUARDIAN boss. All low-poly procedural meshes with leg-swing / flap
// animation; behaviour is a small state machine (graze, flee, stalk, attack).
import * as THREE from 'three';
import { groundHeightZone } from './terrain.js';


let _blobTex=null;
function blobTex(){
  if(_blobTex) return _blobTex;
  const c=document.createElement('canvas'); c.width=c.height=128;
  const g=c.getContext('2d'); const gr=g.createRadialGradient(64,64,6,64,64,62);
  gr.addColorStop(0,'rgba(0,0,0,0.85)'); gr.addColorStop(0.7,'rgba(0,0,0,0.4)'); gr.addColorStop(1,'rgba(0,0,0,0)');
  g.fillStyle=gr; g.fillRect(0,0,128,128);
  _blobTex=new THREE.CanvasTexture(c); return _blobTex;
}
// Soft contact shadow disc that grounds characters/creatures (cheap AO underfoot).
export function addBlobShadow(group, radius=1, opacity=0.36){
  const m=new THREE.Mesh(new THREE.CircleGeometry(radius,20),
    new THREE.MeshBasicMaterial({map:blobTex(),transparent:true,opacity,depthWrite:false}));
  m.rotation.x=-Math.PI/2; m.position.y=0.06; m.renderOrder=1; group.add(m); return m;
}

const M = (c,r=0.95)=>new THREE.MeshStandardMaterial({color:c,roughness:r,flatShading:true});
function mesh(geo,mat,x=0,y=0,z=0,parent){ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; if(parent)parent.add(m); return m; }
function leg(mat,len=0.8,r=0.11){ const g=new THREE.Group(); const m=mesh(new THREE.CylinderGeometry(r,r*1.25,len,6),mat,0,-len/2,0,g); return g; }

export function makeHumanMesh(o={}){
  const skin=M(o.skin||0xc98d64,0.55), shirt=M(o.shirt||0x7a5a38,0.9), pants=M(o.pants||0x3d4a3a,0.95),
        hairM=M(o.hair||0x2b1d12,0.95), boot=M(0x2a2018,1);
  const g=new THREE.Group();
  const hips=new THREE.Group(); hips.position.y=0.98; g.add(hips);
  const pelvis=mesh(new THREE.SphereGeometry(0.21,12,10),pants,0,0.03,0,hips);
  pelvis.scale.set(o.female?1.14:1.0,0.78,0.84);
  const abdomen=mesh(new THREE.CylinderGeometry(0.20,0.235,0.30,12),shirt,0,0.23,0,hips); abdomen.scale.z=0.76;
  const chest=mesh(new THREE.CylinderGeometry(0.245,0.205,0.34,12),shirt,0,0.51,0,hips); chest.scale.set(o.female?1.06:1.0,1,0.74);
  const headG=new THREE.Group(); headG.position.y=0.72; hips.add(headG);
  mesh(new THREE.CylinderGeometry(0.075,0.095,0.17,10),skin,0,0.01,0,headG);
  const head=mesh(new THREE.SphereGeometry(0.205,16,13),skin,0,0.19,0,headG); head.scale.set(0.92,1.1,0.97);
  const jaw=mesh(new THREE.SphereGeometry(0.15,12,10),skin,0,0.06,0.035,headG); jaw.scale.set(0.84,0.78,0.9);
  if(o.cap){
    const hc=mesh(new THREE.SphereGeometry(0.215,14,10),hairM,0,0.24,-0.02,headG); hc.scale.set(0.97,0.78,1.0);
    mesh(new THREE.CylinderGeometry(0.225,0.235,0.11,14),M(o.cap,0.9),0,0.33,0,headG);
    mesh(new THREE.BoxGeometry(0.23,0.035,0.24),M(o.cap,0.9),0,0.29,0.25,headG);
  } else if(o.longHair){
    const hc=mesh(new THREE.SphereGeometry(0.218,14,12),hairM,0,0.23,-0.03,headG); hc.scale.set(0.99,1.22,1.02);
    mesh(new THREE.SphereGeometry(0.095,10,8),hairM,0,0.37,-0.14,headG);
    const fall=mesh(new THREE.CylinderGeometry(0.085,0.045,0.44,9),hairM,0,0.0,-0.185,headG); fall.rotation.x=0.14;
  } else {
    const hc=mesh(new THREE.SphereGeometry(0.215,14,10),hairM,0,0.24,-0.02,headG); hc.scale.set(0.98,0.82,1.01);
  }
  const eyeM=new THREE.MeshBasicMaterial({color:0x181818});
  [-0.075,0.075].forEach(x=>{ const e=new THREE.Mesh(new THREE.SphereGeometry(0.027,8,8),eyeM); e.position.set(x,0.20,0.185); headG.add(e); });
  const mkArm=(side)=>{
    const sh=new THREE.Group(); sh.position.set((o.female?0.285:0.315)*side,0.57,0); hips.add(sh);
    const capS=mesh(new THREE.SphereGeometry(0.105,10,8),shirt,0,-0.02,0,sh); capS.scale.set(1,1.12,1);
    mesh(new THREE.CylinderGeometry(0.082,0.068,0.30,10),shirt,0,-0.17,0,sh);
    const fo=new THREE.Group(); fo.position.set(0,-0.31,0); fo.rotation.x=-0.16; sh.add(fo);
    mesh(new THREE.CylinderGeometry(0.058,0.046,0.32,10),skin,0,-0.15,0,fo);
    const hand=mesh(new THREE.SphereGeometry(0.075,10,8),skin,0,-0.35,0.01,fo); hand.scale.set(0.72,1.15,0.55);
    return sh;
  };
  const armL=mkArm(-1), armR=mkArm(1);
  const mkLeg=(side)=>{
    const hip=new THREE.Group(); hip.position.set((o.female?0.145:0.13)*side,0.0,0); hips.add(hip);
    mesh(new THREE.CylinderGeometry(0.115,0.09,0.46,10),pants,0,-0.23,0,hip);
    mesh(new THREE.CylinderGeometry(0.086,0.062,0.42,10),o.shorts?skin:pants,0,-0.66,0,hip);
    mesh(new THREE.SphereGeometry(0.062,8,7),o.shorts?skin:pants,0,-0.88,0,hip);
    mesh(new THREE.BoxGeometry(0.13,0.085,0.27),o.shorts?skin:boot,0,-0.93,0.055,hip);
    return hip;
  };
  const legL=mkLeg(-1), legR=mkLeg(1);
  if(o.pack!==false){
    const pk=M(o.pack||0x5a6b3a,0.95);
    mesh(new THREE.BoxGeometry(0.42,0.52,0.22),pk,0,0.36,-0.30,hips);
    mesh(new THREE.BoxGeometry(0.46,0.10,0.25),pk,0,0.63,-0.30,hips);
    const roll=mesh(new THREE.CylinderGeometry(0.085,0.085,0.46,9),M(0x8a7a5a,0.95),0,0.74,-0.30,hips); roll.rotation.z=Math.PI/2;
    mesh(new THREE.BoxGeometry(0.30,0.22,0.10),pk,0,0.28,-0.44,hips);
  }
  g.userData.parts={hips,headG,armL,armR,legL,legR,torso:chest};
  return g;
}
export function animateHuman(g, speed01, dt, opts={}){
  const p=g.userData.parts; if(!p) return;
  g.userData.walkPhase=(g.userData.walkPhase||0)+dt*(4+speed01*9)*speed01;
  const ph=g.userData.walkPhase, s=Math.sin(ph)*0.62*speed01;
  p.legL.rotation.x=s; p.legR.rotation.x=-s;
  if(opts.attackT>0){
    p.armR.rotation.x=-2.1*opts.attackT; p.armR.rotation.z=-0.4*opts.attackT;
  } else {
    p.armR.rotation.x=-s*0.75; p.armR.rotation.z=0.08;
  }
  p.armL.rotation.x=s*0.75;
  p.hips.position.y=0.98+Math.abs(Math.sin(ph))*0.055*speed01+(opts.swim?-0.35:0);
  p.hips.rotation.z=Math.sin(ph)*0.045*speed01;
  if(opts.aim){ p.armR.rotation.x=-1.5; p.armL.rotation.x=-1.5; p.headG.rotation.x*=0.3; }
}

export function makeQuadMesh(type,o={}){
  const g=new THREE.Group();
  const fur=M(o.color||0x8a6a48), dark=M(o.dark||0x5a4430), belly=M(o.belly||0xa8845e);
  const body=new THREE.Group(); body.position.y=o.bodyY||1.05; g.add(body);
  const torso=mesh(new THREE.SphereGeometry(0.72,14,12),fur,0,0,0,body);
  torso.scale.set(o.slim?0.78:1, o.slim?0.85:0.95, o.long?1.5:1.15);
  // head forward +Z
  const head=new THREE.Group(); head.position.set(0,o.headY||0.18,(o.long?1.15:0.85)); body.add(head);
  mesh(new THREE.BoxGeometry(0.5,0.46,0.55),fur,0,0,0.1,head);
  const snout=mesh(new THREE.BoxGeometry(0.3,0.26,0.34),belly,0,-0.08,0.42,head);
  const eyeM=new THREE.MeshBasicMaterial({color:o.eye||0x141210});
  [-0.14,0.14].forEach(x=>{ const e=new THREE.Mesh(new THREE.SphereGeometry(0.055,8,8),eyeM); e.position.set(x,0.08,0.39); head.add(e); });
  [-0.16,0.16].forEach(x=>{ const ear=mesh(new THREE.ConeGeometry(0.13,0.34,5),dark,x,0.38,0.02,head); ear.rotation.z=x>0?-0.25:0.25; });
  if(type==='boar'){
    [-0.18,0.18].forEach(x=>{ const t=mesh(new THREE.ConeGeometry(0.07,0.42,6),M(0xe8ddc4),x,-0.1,0.52,head); t.rotation.x=Math.PI/2.3; });
    const mane=mesh(new THREE.BoxGeometry(0.18,0.5,1.1),dark,0,0.55,-0.1,body); mane.rotation.x=0.2;
  }
  if(type==='cat'||type==='wolf'){
    const tail=mesh(new THREE.CylinderGeometry(0.08,0.12,1.1,6),fur,0,0.18,-1.15,body); tail.rotation.x=type==='cat'?-0.9:0.5;
    if(type==='cat'){ [-0.15,0.15].forEach(x=>{ const t=mesh(new THREE.ConeGeometry(0.06,0.2,5),M(0xe8ddc4),x,-0.12,0.5,head); t.rotation.x=Math.PI/2.2; }); }
    if(type==='wolf'){ const jaw=mesh(new THREE.BoxGeometry(0.26,0.12,0.4),belly,0,-0.2,0.4,head); }
  }
  if(type==='deer'){
    [-0.16,0.16].forEach(x=>{ for(let i=0;i<3;i++){ const a=mesh(new THREE.CylinderGeometry(0.03,0.045,0.6,5),M(0xcbb99a),x*1.4,0.55+i*0.12,0.05*i-0.05,head); a.rotation.z=x>0?-0.5-i*0.25:0.5+i*0.25; } });
  }
  const legs=[];
  [[-0.4,0.5],[0.4,0.5],[-0.4,-0.55],[0.4,-0.55]].forEach(([x,z],i)=>{
    const l=leg(dark,o.legLen||0.85,o.legR||0.1); l.position.set(x,-0.45,z*(o.long?1.25:1)); body.add(l); legs.push(l);
  });
  // tail nub
  if(!['cat','wolf'].includes(type)){ const t=mesh(new THREE.CylinderGeometry(0.06,0.1,0.5,6),dark,0,0.15,-0.95,body); t.rotation.x=0.7; }
  g.userData.parts={body,head,legs,torso};
  if(o.scale) g.scale.setScalar(o.scale);
  return g;
}
export function animateQuad(g,speed01,dt,t=0){
  const p=g.userData.parts; if(!p) return;
  g.userData.ph=(g.userData.ph||0)+dt*(5+speed01*8)*Math.max(0.15,speed01);
  const ph=g.userData.ph, a=Math.sin(ph)*0.55*speed01;
  if(p.legs){ p.legs[0].rotation.x=a; p.legs[3].rotation.x=a; p.legs[1].rotation.x=-a; p.legs[2].rotation.x=-a; }
  p.body.position.y=(1.05)+Math.abs(Math.sin(ph))*0.05*speed01;
  p.head.rotation.x=Math.sin(t*0.7)*0.05+ (speed01<0.1?0.25:0);
}

const TYPES = {
  crab:      { hp:18,  dmg:6,  speed:2.2, aggro:2.2, scale:1 },
  deer:      { hp:45,  dmg:0,  speed:5.2, aggro:0,   scale:1 },
  boar:      { hp:75,  dmg:12, speed:4.6, aggro:3.2, scale:1 },
  mutatedBoar:{hp:130, dmg:20, speed:5.4, aggro:11,  scale:1.25 },
  cat:       { hp:60,  dmg:15, speed:5.8, aggro:13,  scale:0.95 },
  wolf:      { hp:90,  dmg:17, speed:6.0, aggro:10,  scale:1.1 },
};
export class Creature {
  constructor(scene,type,x,z,opts={}){
    this.type=type; const cfg=TYPES[type]; this.cfg=cfg;
    this.maxHp=cfg.hp*(opts.hpMul||1); this.hp=this.maxHp; this.dmg=cfg.dmg; this.speedMul=opts.speedMul||1;
    this.zone=opts.zone||'surface';
    this.home=new THREE.Vector3(x,0,z); this.state='wander'; this.stateT=Math.random()*4;
    this.vel=new THREE.Vector3(); this.yaw=Math.random()*6.28; this.dead=false; this.hitFlash=0;
    this.attackCd=0;
    if(type==='crab'){ this.mesh=this.makeCrab(opts); }
    else {
      const look={
        deer:{color:0xa87c50,dark:0x7a5a38,belly:0xd8c4a0,slim:true,long:true,legLen:1.0,headY:0.3},
        boar:{color:0x6e5138,dark:0x46331f,belly:0x8a6c4c},
        mutatedBoar:{color:0x4a3a30,dark:0x2c2018,belly:0x6b4a3a,eye:0xff3322,scale:1.22},
        cat:{color:0xb08a4e,dark:0x7a5c30,belly:0xd8bc88,slim:true,long:true,eye:0xffcc33},
        wolf:{color:0x5a5e66,dark:0x3a3e44,belly:0x8a8f96,eye:0xff5533,long:true},
      }[type]||{};
      this.mesh=makeQuadMesh(type==='mutatedBoar'?'boar':type,look);
    }
    const gy=groundHeightZone(x,z,this.zone);
    this.mesh.position.set(x,gy,z); this.mesh.rotation.y=this.yaw;
    this.mesh.traverse(m=>{ m.userData.creature=this; });
    scene.add(this.mesh);
    this.radius=(type==='crab'?0.7:0.9)*(this.mesh.scale.x||1);
    addBlobShadow(this.mesh, this.radius*1.55, type==='crab'?0.3:0.38);
    this.flashMats=[]; this.mesh.traverse(m=>{ if(m.isMesh&&m.material&&m.material.emissive!==undefined){ if(m.material.userData.origHex===undefined)m.material.userData.origHex=m.material.emissive.getHex(); this.flashMats.push({m:m.material}); } });
  }
  makeCrab(opts){
    const g=new THREE.Group(); const shell=M(0xc05a38,0.7);
    const body=mesh(new THREE.SphereGeometry(0.62,14,10),shell,0,0.42,0,g); body.scale.set(1.25,0.5,0.9);
    [-1,1].forEach(s=>{
      const claw=mesh(new THREE.SphereGeometry(0.3,10,8),shell,s*0.55,0.42,0.62,g); claw.scale.set(1,0.8,1.25);
      const tip=mesh(new THREE.ConeGeometry(0.14,0.4,6),M(0xe0a37a),s*0.55,0.5,0.95,g); tip.rotation.x=Math.PI/2.4;
      for(let i=0;i<3;i++){ const l=leg(M(0xa04a2e),0.55,0.045); l.position.set(s*0.6,0.4,-0.3+i*0.3); l.rotation.z=s*0.9; g.add(l); }
    });
    const eyeM=new THREE.MeshBasicMaterial({color:0x111111});
    [-0.18,0.18].forEach(x=>{ const e=new THREE.Mesh(new THREE.SphereGeometry(0.06,8,8),eyeM); e.position.set(x,0.62,0.5); g.add(e); });
    g.userData.parts={body,legs:[]};
    return g;
  }
  get pos(){ return this.mesh.position; }
  damage(amount,fromPos){
    if(this.dead) return false;
    this.hp-=amount; this.hitFlash=0.18;
    this.flashMats.forEach(f=>{ if(f.m.emissive) f.m.emissive.setHex(0xaa2222); });
    if(fromPos){ const d=new THREE.Vector3().subVectors(this.pos,fromPos); d.y=0; d.normalize(); this.vel.addScaledVector(d,3); }
    if(this.hp<=0){ this.dead=true; return true; }
    // being hurt enrages neutral animals
    if(this.aggroRange===undefined) this.aggroRange=this.cfg.aggro;
    this.state='attack'; this.stateT=0;
    return false;
  }
  update(dt,ctx){
    const t=ctx.time;
    if(this.hitFlash>0){ this.hitFlash-=dt; if(this.hitFlash<=0) this.flashMats.forEach(f=>{ if(f.m.emissive) f.m.emissive.setHex(f.m.userData?.origHex||0x000000); }); }
    if(this.dead){
      this.mesh.rotation.z=Math.min(1.45,this.mesh.rotation.z+dt*3);
      this.mesh.position.y=groundHeightZone(this.pos.x,this.pos.z,this.zone)+0.15;
      return;
    }
    this.attackCd-=dt; this.stateT+=dt;
    const toPlayer=new THREE.Vector3().subVectors(ctx.playerPos,this.pos); toPlayer.y=0;
    const distP=toPlayer.length();
    const nightBoost=ctx.isNight?1.5:1;
    const aggroR=(this.cfg.aggro||0)*nightBoost*(this.type==='boar'&&ctx.region==='dark'?2.2:1);
    let moveDir=null, speed=0;
    const fleeing=this.type==='deer'||(this.type==='boar'&&ctx.isNight===false&&distP<4&&this.state!=='attack'&&this.hp<this.maxHp*0.7);
    if(ctx.peaceful) this.state='wander';
    if(this.state==='attack' && ctx.playerAlive && !ctx.peaceful && this.zone===ctx.playerZone){
      moveDir=toPlayer.clone().normalize(); speed=this.cfg.speed*this.speedMul;
      if(distP<this.radius+1.7 && this.attackCd<=0){
        this.attackCd=this.type==='crab'?0.9:1.25;
        ctx.damagePlayer(this.dmg,this);
        // lunge
        this.vel.addScaledVector(moveDir,4.5);
      }
      if(distP>26||!ctx.playerAlive) this.state='wander';
    } else if(distP<aggroR && this.cfg.aggro>0 && ctx.playerAlive && !ctx.peaceful && this.zone===ctx.playerZone && !(this.type==='boar'&&distP>2.6&&!ctx.isNight)){
      this.state='attack'; this.stateT=0;
      moveDir=toPlayer.clone().normalize(); speed=this.cfg.speed*this.speedMul*0.8;
    } else if(fleeing && distP<13 && this.zone===ctx.playerZone){
      moveDir=toPlayer.clone().multiplyScalar(-1).normalize(); speed=this.cfg.speed*this.speedMul*1.15;
      const side=new THREE.Vector3(-moveDir.z,0,moveDir.x).multiplyScalar(Math.sin(t*0.9+this.home.x)*0.5);
      moveDir.add(side).normalize();
    } else {
      // wander around home
      if(this.stateT>3+((this.home.x*13)%3+3)){ this.stateT=0; this.yaw=Math.random()*6.28; this.wanderTarget=null; }
      if(!this.wanderTarget || this.pos.distanceTo(this.wanderTarget)<1.5){
        const a=Math.random()*6.28, r=2+Math.random()*9;
        this.wanderTarget=new THREE.Vector3(this.home.x+Math.cos(a)*r,0,this.home.z+Math.sin(a)*r);
      }
      const wd=new THREE.Vector3().subVectors(this.wanderTarget,this.pos); wd.y=0;
      if(wd.length()>0.4){ moveDir=wd.normalize(); speed=this.cfg.speed*0.3*this.speedMul; }
    }
    if(moveDir){
      const targetYaw=Math.atan2(moveDir.x,moveDir.z);
      let dy=targetYaw-this.yaw; while(dy>Math.PI)dy-=6.283; while(dy<-Math.PI)dy+=6.283;
      this.yaw+=dy*Math.min(1,dt*4);
      this.vel.x+=moveDir.x*speed*dt*3; this.vel.z+=moveDir.z*speed*dt*3;
    }
    // integrate + friction + ground
    this.vel.multiplyScalar(Math.max(0,1-dt*3.2));
    const maxV=this.cfg.speed*this.speedMul*1.6;
    if(this.vel.length()>maxV) this.vel.setLength(maxV);
    this.pos.addScaledVector(this.vel,dt);
    // keep near home / island
    const dh=Math.hypot(this.pos.x-this.home.x,this.pos.z-this.home.z);
    if(dh>34){ const back=new THREE.Vector3(this.home.x-this.pos.x,0,this.home.z-this.pos.z).normalize(); this.pos.addScaledVector(back,dt*4); this.wanderTarget=null; }
    const gy=groundHeightZone(this.pos.x,this.pos.z,this.zone);
    // avoid deep water (except crab)
    if(this.type!=='crab' && gy<-0.6){ this.pos.add(new THREE.Vector3(-this.vel.x,0,-this.vel.z).multiplyScalar(dt*2)); this.vel.multiplyScalar(0.5); }
    if(ctx.colliders) ctx.colliders.resolve(this.pos,this.radius);
    this.pos.y=groundHeightZone(this.pos.x,this.pos.z,this.zone)+(this.type==='crab'?0:0.02);
    this.mesh.rotation.y=this.yaw;
    const sp01=Math.min(1,this.vel.length()/3);
    if(this.type==='crab'){ this.mesh.rotation.y=this.yaw+Math.sin(t*3+this.home.x)*0.14; this.mesh.position.y+=Math.abs(Math.sin(t*9))*0.03; }
    else animateQuad(this.mesh,sp01,dt,t+this.home.x);
    // Sarah may fight back — handled by her AI in main; creature exposes takeDamageFromSarah via damage()
  }
  loot(){ return this.type==='deer'?{hide:1,bone:1,rawMeat:2}: this.type==='crab'?{rawMeat:1}:
    this.type==='cat'?{hide:1,bone:1,rawMeat:1}: this.type==='wolf'?{hide:1,bone:2,rawMeat:1}:
    {hide:1,bone:1,rawMeat:2}; }
}

export class Sarah {
  constructor(scene){
    this.mesh=makeHumanMesh({skin:0xe8b48c,shirt:0x2e7d74,pants:0x3a3f4a,hair:0x4a2c18,longHair:true,female:true,shorts:true,pack:0x8a5a34});
    this.hp=120; this.maxHp=120; this.zone='surface'; this.active=false; this.attackCd=0; this.walkPh=0;
    this.mesh.visible=false; scene.add(this.mesh);
    // bow in right hand
    const bow=new THREE.Mesh(new THREE.TorusGeometry(0.55,0.035,6,14,Math.PI*1.25), M(0x8a6a42));
    bow.position.set(0,-0.62,0.1); bow.rotation.set(0,0,Math.PI/2); this.mesh.userData.parts.armR.add(bow);
    this.radius=0.55; addBlobShadow(this.mesh,0.9,0.4);
  }
  get pos(){ return this.mesh.position; }
  place(x,z,zone){ this.zone=zone; this.mesh.position.set(x,groundHeightZone(x,z,zone),z); this.mesh.visible=true; this.active=true; }
  teleportToPlayer(p,zone){
    const a=Math.random()*6.28;
    const x=p.x+Math.cos(a)*2.4, z=p.z+Math.sin(a)*2.4;
    this.zone=zone; this.pos.set(x,groundHeightZone(x,z,zone),z);
  }
  update(dt,ctx){
    if(!this.active) return;
    this.attackCd-=dt;
    const target=ctx.playerPos;
    const d=new THREE.Vector3().subVectors(target,this.pos); d.y=0; const dist=d.length();
    let speed01=0; let moving=false;
    if(this.zone!==ctx.playerZone){ this.teleportToPlayer(target,ctx.playerZone); }
    else if(dist>3.4){
      const desired=Math.atan2(d.x,d.z);
      const sp= dist>14? 9.5 : dist>7? 5.6 : 3.4;      // jog to catch up
      const dir=d.normalize();
      this.pos.addScaledVector(dir,sp*dt);
      if(ctx.colliders) ctx.colliders.resolve(this.pos,this.radius);
      this.pos.y=groundHeightZone(this.pos.x,this.pos.z,this.zone);
      this.mesh.rotation.y+= (desired-this.mesh.rotation.y)*Math.min(1,dt*6);
      speed01=Math.min(1,sp/6); moving=true;
      if(dist>46) this.teleportToPlayer(target,ctx.playerZone);
    } else {
      // face movement / nearest enemy, idle breathing
      const e=ctx.nearestEnemy&&ctx.nearestEnemy(this.pos,16);
      if(e){ const desired=Math.atan2(e.pos.x-this.pos.x,e.pos.z-this.pos.z); this.mesh.rotation.y+=(desired-this.mesh.rotation.y)*Math.min(1,dt*5); }
      else this.mesh.rotation.y+= (ctx.playerYaw-this.mesh.rotation.y)*Math.min(1,dt*1.5);
    }
    // combat: shoot nearest hostile (if ctx provides shooter)
    const enemy=ctx.nearestEnemy&&ctx.nearestEnemy(this.pos,17);
    let atkT=0;
    if(enemy&&this.attackCd<=0&&ctx.sarahShoot){
      this.attackCd=1.7;
      ctx.sarahShoot(this.pos.clone().add(new THREE.Vector3(0,1.45,0)), enemy);
      atkT=1;
    }
    animateHuman(this.mesh, moving?speed01:0.04, dt, {attackT:atkT, aim:!!enemy});
  }
  damage(n){ this.hp=Math.max(1,this.hp-n); }   // Sarah never dies — she falls back hurt
}

// birds: simple flapping triangles circling thermals
export class Birds {
  constructor(scene,n=14){
    this.flock=[]; this.group=new THREE.Group(); scene.add(this.group);
    const mat=new THREE.MeshBasicMaterial({color:0x2c343c,side:THREE.DoubleSide});
    for(let i=0;i<n;i++){
      const b=new THREE.Group();
      const wgeo=new THREE.BufferGeometry();
      wgeo.setAttribute('position',new THREE.Float32BufferAttribute([-1.1,0,0, 0,0,0.18, 0,0,-0.25,  1.1,0,0, 0,0,-0.25, 0,0,0.18],3));
      wgeo.setIndex([0,1,2,3,4,5]); wgeo.computeVertexNormals();
      const body=new THREE.Mesh(new THREE.ConeGeometry(0.14,0.9,6),mat); body.rotation.x=Math.PI/2; b.add(body);
      const wings=new THREE.Mesh(wgeo,mat); b.add(wings);
      this.group.add(b);
      this.flock.push({g:b,wings,r:26+Math.random()*45,h:26+Math.random()*22,cx:(Math.random()*2-1)*90,cz:(Math.random()*2-1)*90,ph:Math.random()*6.28,sp:0.05+Math.random()*0.05,dir:Math.random()<0.5?1:-1});
    }
  }
  update(dt,t,isNight){
    this.group.visible=!isNight;
    for(const b of this.flock){
      const a=b.ph+t*b.sp*b.dir*3;
      const x=b.cx+Math.cos(a)*b.r, z=b.cz+Math.sin(a)*b.r;
      const y=groundHeightZone(b.cx,b.cz,'surface')+b.h+Math.sin(t*0.7+b.ph)*2;
      b.g.position.set(x,y,z);
      b.g.rotation.y=-a+(b.dir>0?0:Math.PI);
      const flap=Math.sin(t*9+b.ph*7)*0.55;
      b.wings.rotation.x=0; b.wings.scale.y=1;
      b.wings.rotation.z=flap*0.4;
      b.wings.geometry.attributes.position.setY(0,flap*0.6);
      b.wings.geometry.attributes.position.setY(3,flap*0.6);
      b.wings.geometry.attributes.position.needsUpdate=true;
    }
  }
}
// river fish: little arcs leaping at fixed spots
export class RiverFish {
  constructor(scene){
    this.items=[]; const mat=M(0x7ab8c9,0.4);
    const spots=[[13.1,-28.4],[12.9,13.1],[33.1,48.7],[63.1,75.4],[78.3,99.2]]; // exact river centreline samples
    spots.forEach(([x,z],i)=>{
      const m=mesh(new THREE.ConeGeometry(0.16,0.75,7),mat,0,0,0,scene);
      m.rotation.x=Math.PI/2;
      this.items.push({m,x,z,ph:i*1.7,period:7+i*2.3});
    });
  }
  update(t){
    for(const f of this.items){
      const lt=((t+f.ph)%f.period)/f.period;
      if(lt<0.28){
        const k=lt/0.28;
        f.m.visible=true;
        f.m.position.set(f.x, groundHeightZone(f.x,f.z,'surface')+1.15+Math.sin(k*Math.PI)*1.1, f.z+k*2.4);
        f.m.rotation.x=Math.PI/2 - (k-0.5)*2.2;
      } else f.m.visible=false;
    }
  }
}

// ---------------- THE GUARDIAN ----------------
export class Guardian {
  constructor(scene,x,z){
    this.zone='underground'; this.maxHp=900; this.hp=900; this.dead=false;
    this.posRef=new THREE.Vector3(x,0,z); this.yaw=Math.PI; this.vel=new THREE.Vector3();
    this.attackCd=2; this.phase=0; this.hitFlash=0; this.radius=3.4; this.dmg=26;
    this.state='dormant'; this.stateT=0;
    const g=new THREE.Group(); scene.add(g); this.mesh=g;
    const hide=M(0x3d3a38,0.9), hide2=M(0x5a4c40,0.95);
    const bodyG=new THREE.Group(); bodyG.position.y=4.2; g.add(bodyG); this.bodyG=bodyG;
    const torso=mesh(new THREE.SphereGeometry(3.1,20,16),hide,0,0,0,bodyG); torso.scale.set(1.05,0.95,1.45);
    // glowing cracks
    const crackMat=new THREE.MeshStandardMaterial({color:0x66eaff,emissive:0x22aacc,emissiveIntensity:2.2,roughness:0.4});
    this.crackMat=crackMat;
    for(let i=0;i<10;i++){
      const a=i/10*6.28;
      const c=mesh(new THREE.BoxGeometry(0.16,1.6+((i*17)%5)*0.3,0.16),crackMat,Math.cos(a)*2.9,((i*23)%5)-2,Math.sin(a)*3.4,bodyG);
      c.rotation.set(Math.sin(a)*0.4,a,Math.cos(a)*0.4);
    }
    // crystal spine
    const spikeMat=new THREE.MeshStandardMaterial({color:0x66eaff,emissive:0x1899bb,emissiveIntensity:1.3,roughness:0.3,flatShading:true});
    for(let i=0;i<7;i++){
      const sp=mesh(new THREE.ConeGeometry(0.55,1.4+((i*31)%4)*0.5,5),spikeMat,0,2.6,-2.6+i*0.85,bodyG);
      sp.rotation.x=-0.25-i*0.03;
    }
    // neck + head
    const neck=new THREE.Group(); neck.position.set(0,1.6,3.6); bodyG.add(neck); this.neck=neck;
    mesh(new THREE.CylinderGeometry(1.0,1.5,3.2,10),hide2,0,0.9,0.8,neck).rotation.x=0.5;
    const head=new THREE.Group(); head.position.set(0,2.2,2.0); neck.add(head); this.head=head;
    const skull=mesh(new THREE.BoxGeometry(1.9,1.35,2.6),hide,0,0,0.3,head);
    const jaw=new THREE.Group(); jaw.position.set(0,-0.55,0.4); head.add(jaw); this.jaw=jaw;
    mesh(new THREE.BoxGeometry(1.5,0.5,2.2),hide2,0,-0.2,0.7,jaw);
    for(let i=0;i<6;i++){ [-0.45,0.45].forEach(x=>{ const tooth=mesh(new THREE.ConeGeometry(0.13,0.7,5),M(0xe8e0cc),x,-0.5,0.3+i*0.35,jaw); tooth.rotation.x=Math.PI; }); }
    const eyeMat=new THREE.MeshBasicMaterial({color:0x66eeff});
    [-0.6,0.6].forEach(x=>{ const e=new THREE.Mesh(new THREE.SphereGeometry(0.22,10,10),eyeMat); e.position.set(x,0.25,1.45); head.add(e);
      const horn=mesh(new THREE.ConeGeometry(0.3,1.8,6),spikeMat,x*1.3,0.9,-0.4,head); horn.rotation.set(-0.7,0,x>0?-0.4:0.4); });
    // crown crystal
    const crown=mesh(new THREE.OctahedronGeometry(0.7),spikeMat,0,1.6,-0.2,head); crown.rotation.x=0.4;
    // legs
    this.legs=[];
    [[-1.9,2.3],[1.9,2.3],[-1.9,-2.5],[1.9,-2.5]].forEach(([x,z])=>{
      const lg=new THREE.Group(); lg.position.set(x,-2.2,z); bodyG.add(lg);
      mesh(new THREE.CylinderGeometry(0.75,0.55,3.6,9),hide,0,-1.7,0,lg);
      mesh(new THREE.BoxGeometry(1.3,0.7,1.7),hide2,0,-3.6,0.25,lg);
      [-0.4,0,0.4].forEach(cx=>{ const claw=mesh(new THREE.ConeGeometry(0.2,0.9,5),M(0xd8cfb8),cx,-3.7,1.2,lg); claw.rotation.x=Math.PI/2.2; });
      this.legs.push(lg);
    });
    // tail segments
    this.tailSegs=[];
    let parent=bodyG, pz=-4.2;
    for(let i=0;i<4;i++){
      const seg=new THREE.Group(); seg.position.set(0,i?-1.1:0.4,pz); parent.add(seg);
      mesh(new THREE.SphereGeometry(1.15-i*0.22,12,10),hide2,0,0,-0.9,seg).scale.set(1,0.85,1.3);
      const sp=mesh(new THREE.ConeGeometry(0.3,1.0,5),spikeMat,0,0.9,-0.9,seg); sp.rotation.x=-0.4;
      this.tailSegs.push(seg); parent=seg; pz=-1.7;
    }
    // front arms / claws raised
    this.armL=new THREE.Group(); this.armL.position.set(-2.4,-0.6,3.0); bodyG.add(this.armL);
    this.armR=new THREE.Group(); this.armR.position.set(2.4,-0.6,3.0); bodyG.add(this.armR);
    [this.armL,this.armR].forEach(a=>{
      mesh(new THREE.CylinderGeometry(0.42,0.3,3.0,8),hide,0,-1.3,0.4,a).rotation.x=0.35;
      [-0.35,0,0.35].forEach(cx=>{ const claw=mesh(new THREE.ConeGeometry(0.18,1.3,5),M(0xd8cfb8),cx,-2.9,1.0,a); claw.rotation.x=Math.PI/1.7; });
    });
    g.position.set(x,groundHeightZone(x,z,'underground'),z);
    addBlobShadow(g,5.4,0.42);
    this.flashMats=[]; g.traverse(m=>{ if(m.isMesh&&m.material&&m.material.emissive!==undefined&&m.material!==crackMat){ if(m.material.userData.origHex===undefined)m.material.userData.origHex=m.material.emissive.getHex(); this.flashMats.push(m.material); } });
    this.mesh.traverse(m=>{ m.userData.guardian=this; });
  }
  get pos(){ return this.mesh.position; }
  wake(){ this.state='fight'; this.stateT=0; }
  damage(amount){
    if(this.dead||this.state==='dormant') return false;
    this.hp-=amount; this.hitFlash=0.25;
    this.flashMats.forEach(m=>m.emissive&&m.emissive.setHex(0x225577));
    if(this.hp<=0){ this.dead=true; this.state='dead'; return true; }
    const frac=this.hp/this.maxHp;
    const newPhase= frac>0.66?0: frac>0.33?1:2;
    if(newPhase!==this.phase){ this.phase=newPhase; if(this.onPhase) this.onPhase(this.phase); }
    return false;
  }
  update(dt,ctx){
    const t=ctx.time;
    if(this.hitFlash>0){ this.hitFlash-=dt; if(this.hitFlash<=0) this.flashMats.forEach(m=>m.emissive&&m.emissive.setHex(m.userData.origHex||0x000000)); }
    const gy=groundHeightZone(this.pos.x,this.pos.z,'underground');
    if(this.dead){
      this.bodyG.rotation.z=Math.min(0.9,(this.bodyG.rotation.z||0)+dt*0.7);
      this.bodyG.position.y=4.2-dt*0.4>1.6?4.2-dt*0.4:1.6;
      this.crackMat.emissiveIntensity=Math.max(0.1,this.crackMat.emissiveIntensity-dt*1.5);
      return;
    }
    if(this.state==='dormant'){
      this.bodyG.position.y=3.1+Math.sin(t*0.8)*0.12;   // breathing sleep
      this.head.rotation.x=0.55; this.jaw.rotation.x=0.25;
      this.neck.rotation.x=0.35;
      return;
    }
    this.stateT+=dt; this.attackCd-=dt;
    const toP=new THREE.Vector3().subVectors(ctx.playerPos,this.pos); toP.y=0;
    const dist=toP.length();
    const desiredYaw=Math.atan2(toP.x,toP.z);
    let dy=desiredYaw-this.yaw; while(dy>Math.PI)dy-=6.283; while(dy<-Math.PI)dy+=6.283;
    this.yaw+=dy*Math.min(1,dt*(dist<10?1.4:2.2));
    // movement: stalk, faster in later phases
    const speed=[2.0,2.8,3.6][this.phase];
    if(dist>7){ this.pos.addScaledVector(toP.normalize(),speed*dt); }
    if(ctx.colliders) ctx.colliders.resolve(this.pos,this.radius);
    // keep inside arena & away from heart platform
    const dc=Math.hypot(this.pos.x,this.pos.z);
    if(dc>44){ this.pos.x*=44/dc; this.pos.z*=44/dc; }
    if(this.pos.z<-24 && Math.abs(this.pos.x)<13){ this.pos.z=-24; }
    this.pos.y=groundHeightZone(this.pos.x,this.pos.z,'underground');
    this.mesh.rotation.y=this.yaw;
    // gait
    const ph=t*(3+this.phase)+this.stateT;
    const moving=dist>7;
    const amp=moving?0.42:0.06;
    this.legs[0].rotation.x=Math.sin(ph)*amp; this.legs[3].rotation.x=Math.sin(ph)*amp;
    this.legs[1].rotation.x=-Math.sin(ph)*amp; this.legs[2].rotation.x=-Math.sin(ph)*amp;
    this.bodyG.position.y=4.2+Math.abs(Math.sin(ph))*(moving?0.22:0.06);
    this.bodyG.rotation.z=Math.sin(ph)*0.03*(moving?1:0.3);
    this.head.rotation.x=0.12+Math.sin(t*1.3)*0.06;
    this.neck.rotation.x=0.1;
    this.jaw.rotation.x=0.12+Math.sin(t*2.2)*0.08;
    this.tailSegs.forEach((s,i)=>{ s.rotation.y=Math.sin(t*2-i*0.8)*0.22; s.rotation.x=0.12; });
    // attacks
    if(this.attackCd<=0 && dist<26){
      const roll=dist<8.5?Math.random(): (Math.random()<0.55?'bolt':'bolt');
      if(dist<8.5 && roll!== 'bolt'){
        // claw sweep
        this.attackCd=[2.6,2.1,1.7][this.phase];
        if(this.onClaw) this.onClaw(this);
        this.armR.rotation.x=-1.9; this.armL.rotation.x=-1.4;
      } else {
        // energy bolt barrage (spit multiple in phase 2/3)
        this.attackCd=[3.0,2.4,1.9][this.phase];
        const n=1+this.phase;
        if(this.onBolt){ for(let i=0;i<n;i++) setTimeout(()=>this.onBolt&&this.onBolt(this), i*180); }
        this.head.rotation.x=-0.25; this.jaw.rotation.x=0.55;
      }
    }
    this.armR.rotation.x+=(0-this.armR.rotation.x)*Math.min(1,dt*3);
    this.armL.rotation.x+=(0-this.armL.rotation.x)*Math.min(1,dt*3);
    if(Math.random()<dt*0.12 && this.onRoar) this.onRoar();
  }
}
