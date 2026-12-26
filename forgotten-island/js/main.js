// main.js — THE FORGOTTEN ISLAND game engine.
// Wires together: three.js renderer, procedural island (world.js), terrain
// heightfield physics (terrain.js + physics.js), survival stats, gathering,
// combat, crafting, building, Sarah AI, weather/day-night/lighting, the story
// quest chain (story.js), boss fight and the three endings. PC + mobile input.
import * as THREE from 'three';
import { groundHeight, groundHeightZone, riverDist, regionAt, slopeAt, WATER_Y, UNDERGROUND_Y, RIVER_PTS } from './terrain.js';
import { ITEMS, RECIPES, BUILDINGS, WEAPON_ORDER } from './items.js';
import { INTRO, CHAPTER_TITLES, DIALOGUES, RECORDINGS, ENDINGS, QUESTS } from './story.js';
import { World, setupLights, createSky, configureShadows } from './world.js';
import { Creature, Sarah, Birds, RiverFish, Guardian, makeHumanMesh, animateHuman, addBlobShadow } from './creatures.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { SoundEngine } from './audio.js';
import { ColliderGrid, stepActor, Projectiles, separation } from './physics.js';
import { UI } from './ui.js';

const $ = id => document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const dist2d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints>0;
const SAVE_KEY='forgottenIslandSaveV1';
const DAY_LENGTH=420; // seconds per full day (sunrise→sunrise playable pace)

// ---------------- game state (shared with UI/story) ----------------
const G = {
  inventory:{}, equipped:null,
  stats:{ health:100, hunger:82, thirst:78, energy:90, gatheredWood:0, gatheredStone:0 },
  flags:{ seals:0 },
  day:1, hour:8.4, clockText:'08:24', isNight:false,
  zone:'surface', playerPos:new THREE.Vector3(58,3,98), forward:new THREE.Vector3(0,0,-1), yaw:Math.PI,
  camYaw:0.5, camPitch:0.34,
  questIndex:0, currentQuest:QUESTS[0], objectivePos:QUESTS[0].target, objectiveDistText:'',
  region:null, markers:[], mapEntities:[], explored:new Set(['4,8']), sarahPos:null, nearCampfire:false, nearWorkbench:false,
  weather:'clear', weatherT:70, storm:0, soundMuted:false,
  settings:{ quality: isTouch?'low':'medium', sensitivity:1 },
  kills:0, visited:{}, peaceful:false, started:false,
};

// ---------------- renderer / scene ----------------
const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.12;
renderer.outputColorSpace=THREE.SRGBColorSpace;
$('app').appendChild(renderer.domElement);

const scene=new THREE.Scene();
scene.fog=new THREE.FogExp2(0xbfe3f2,0.0016);
const camera=new THREE.PerspectiveCamera(isTouch?68:62, innerWidth/innerHeight, 0.1, 1600);
camera.position.set(90,40,150);

const lights=setupLights(scene);
const sky=createSky(); sky.mesh.position.set(0,0,0); scene.add(sky.mesh);
const world=new World(scene);
// Image-based ambient lighting: PMREM environment baked from the sky dome (daytime).
try{
  const pmrem=new THREE.PMREMGenerator(renderer);
  const envScene=new THREE.Scene();
  const envSky=createSky();
  envSky.uniforms.uTop.value.set(0x2e7cd6); envSky.uniforms.uBottom.value.set(0xbfe6f5);
  envSky.uniforms.uSunDir.value.set(0.5,0.75,0.35).normalize();
  envScene.add(envSky.mesh);
  scene.environment=pmrem.fromScene(envScene,0.04).texture;
  pmrem.dispose();
}catch(e){ console.warn('sky environment unavailable',e); }
const sound=new SoundEngine();
const projectiles=new Projectiles(scene);
const envMats=new Set(); // standard materials whose env-light intensity follows time of day
// ---- Post-processing chain: Render -> SSAO (ambient occlusion) -> Output (ACES+sRGB) -> Grade.
// HDR half-float MSAA target; SSAO runs at half resolution (quality: high only),
// the grade pass (saturation/contrast/vignette) at medium+; low quality = direct render.
let composer=null, ssaoPass=null, gradePass=null, postOn=false;
function ssaoHalfSize(){ if(!ssaoPass) return; const prNow=renderer.getPixelRatio();
  ssaoPass.setSize(Math.max(2,(innerWidth*prNow/2)|0), Math.max(2,(innerHeight*prNow/2)|0)); }
try{
  composer=new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:4}));
  composer.setPixelRatio(Math.min(devicePixelRatio,2));
  composer.setSize(innerWidth,innerHeight);
  composer.addPass(new RenderPass(scene,camera));
  ssaoPass=new SSAOPass(scene,camera,Math.max(2,innerWidth>>1),Math.max(2,innerHeight>>1));
  ssaoPass.kernelRadius=0.85; ssaoPass.minDistance=0.08; ssaoPass.maxDistance=14;
  ssaoPass.enabled=false;
  composer.addPass(ssaoPass);
  composer.addPass(new OutputPass());
  gradePass=new ShaderPass({
    uniforms:{ tDiffuse:{value:null}, uSat:{value:1.10}, uCon:{value:1.06}, uVig:{value:0.12}, uWarm:{value:0} },
    vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`uniform sampler2D tDiffuse; uniform float uSat,uCon,uVig,uWarm; varying vec2 vUv;
      void main(){ vec4 c=texture2D(tDiffuse,vUv);
        float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722));
        c.rgb=mix(vec3(l),c.rgb,uSat);
        c.rgb=(c.rgb-0.5)*uCon+0.5;
        c.rgb=mix(c.rgb, clamp(c.rgb*vec3(1.14,1.03,0.88)+vec3(0.035,0.012,0.0),0.0,1.0), uWarm*0.55);
        float d=distance(vUv,vec2(0.5));
        c.rgb*=1.0-uVig*smoothstep(0.42,0.95,d);
        gl_FragColor=c; }`
  });
  composer.addPass(gradePass);
  ssaoHalfSize();
}catch(e){ console.warn('post-processing unavailable, direct rendering',e); composer=null; }
function renderFrame(){ if(postOn&&composer) composer.render(); else renderer.render(scene,camera); }
const ui=new UI(G, {
  onUseItem:useItem, onCraft:craftRecipe, onEquip:equipTool, onBuildSelect:startBuildMode,
  onToggleSound:toggleSound, onPause:pauseGame, onResume:resumeGame, onSave:(loud)=>{ saveGame(); if(loud)ui.toast('💾 Saved.'); },
  onQuit:quitToMenu, onRespawn:respawnPlayer, onFreeRoam:()=>{ /* continue free roam */ },
  onQuality:setQuality, onResetSave:()=>location.reload(),
  onPanelOpen:(open)=>{ if(open) document.exitPointerLock&&document.exitPointerLock(); },
  onDialogue:(on)=>{ if(on) document.exitPointerLock&&document.exitPointerLock(); },
  onClickSound:()=>sound.click(),
});

// player velocity / physics scratch
const playerVel=new THREE.Vector3();
const playerState={ onGround:false, swimming:false, landed:0 };
let iframes=0, lastDamageCause='the island', attackTimer=0, attackAnimT=0, bowCharge=0, bowDrawing=false;
let dead=false, paused=false, panelFrozen=false;
let locked=false, started=false, loadedSave=null;

// ---------------- player avatar (Alex) + held tool ----------------
const alex=makeHumanMesh({skin:0xc98d64, shirt:0xb35a2e, pants:0x3d4a3a, hair:0x241610, cap:0x8a8f96, pack:0x5a6b3a});
scene.add(alex);
addBlobShadow(alex,0.95,0.42);
const sunGlow=new THREE.Sprite(world.mats.glow.clone());
sunGlow.scale.set(320,320,1); sunGlow.visible=false; scene.add(sunGlow);
let heldTool=null, torchLight=null, torchFlame=null;
function buildToolMesh(id){
  const g=new THREE.Group();
  const wood=new THREE.MeshStandardMaterial({color:0x8a6a42,roughness:0.95});
  const stone=new THREE.MeshStandardMaterial({color:0x8a857a,roughness:1,flatShading:true});
  const metal=new THREE.MeshStandardMaterial({color:0xb8beb8,roughness:0.4,metalness:0.7});
  const add=(m)=>{ m.castShadow=true; g.add(m); return m; };
  if(id==='handAxe'){ const h=add(new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.045,0.85,7),wood)); h.rotation.z=0.4;
    const hd=add(new THREE.Mesh(new THREE.BoxGeometry(0.34,0.22,0.08),stone)); hd.position.set(0.15,0.38,0); }
  else if(id==='spear'){ const s=add(new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.04,2.3,7),wood)); s.rotation.x=Math.PI/2.4; s.position.set(0,0.1,0.7);
    const tip=add(new THREE.Mesh(new THREE.ConeGeometry(0.07,0.4,7),stone)); tip.rotation.x=Math.PI/2.4; tip.position.set(0,0.55,1.85); }
  else if(id==='machete'){ const b=add(new THREE.Mesh(new THREE.BoxGeometry(0.05,0.62,0.14),metal)); b.position.y=0.35;
    const h=add(new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.04,0.3,7),wood)); h.position.y=-0.1; }
  else if(id==='bow'){ const b=add(new THREE.Mesh(new THREE.TorusGeometry(0.62,0.04,6,16,Math.PI*1.3),wood)); b.rotation.z=-0.65; }
  else if(id==='rifle'){ const b=add(new THREE.Mesh(new THREE.BoxGeometry(0.09,0.16,1.05),metal)); b.position.set(0,0.1,0.45);
    const st=add(new THREE.Mesh(new THREE.BoxGeometry(0.09,0.2,0.4),wood)); st.position.set(0,0.02,-0.15); }
  else if(id==='torch'){ const s=add(new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.05,0.8,7),wood)); s.rotation.x=0.5;
    const fl=new THREE.Sprite(world.mats.flame); fl.scale.set(0.55,0.8,1); fl.position.set(0,0.5,0.25); g.add(fl); torchFlame=fl;
    torchLight=new THREE.PointLight(0xff9944,20,17,1.6); torchLight.position.set(0,0.6,0.3); g.add(torchLight); }
  else if(id==='raftKit'){ const r=add(new THREE.Mesh(new THREE.BoxGeometry(0.5,0.35,0.7),new THREE.MeshStandardMaterial({color:0x8a6a42,roughness:1}))); }
  return g;
}
function refreshHeldTool(){
  const arm=alex.userData.parts.armR;
  if(heldTool){ arm.remove(heldTool); heldTool=null; }
  torchLight=null; torchFlame=null;
  if(G.equipped && G.inventory[G.equipped]>0){
    heldTool=buildToolMesh(G.equipped);
    heldTool.position.set(0,-0.66,0.05); heldTool.rotation.x=0.35;
    if(G.equipped==='rifle'||G.equipped==='bow'){ heldTool.rotation.set(-Math.PI/2,0,0); heldTool.position.set(0,-0.62,0.25); }
    arm.add(heldTool);
  }
}

// ---------------- inventory helpers ----------------
function addItem(id,n=1,silent=false){
  if(!ITEMS[id]||n===0) return;
  G.inventory[id]=(G.inventory[id]||0)+n;
  if(!silent) ui.toast(`+${n} ${ITEMS[id].icon} ${ITEMS[id].name}`);
}
function removeItem(id,n=1){ G.inventory[id]=Math.max(0,(G.inventory[id]||0)-n); updateQuestTarget(); }
function hasItem(id){ return (G.inventory[id]||0)>0; }
function equipTool(id){
  if(!hasItem(id)) return;
  G.equipped=id; refreshHeldTool(); sound.click();
  ui.setToolTip(`${ITEMS[id].icon} ${ITEMS[id].name} equipped`);
  if(id==='raftKit') ui.setToolTip('🛶 Raft: stand in shallow water and press E to sail');
}
function useItem(id){
  const it=ITEMS[id]; if(!it||!hasItem(id)) return;
  if(it.tool){ equipTool(id); return; }
  let used=false;
  if(id==='bandage'){ if(G.stats.health>=100){ ui.toast('Health already full.'); return; } G.stats.health=clamp(G.stats.health+it.heal,0,100); used=true; }
  else if(it.food||it.water||it.heal){
    if(it.food) G.stats.hunger=clamp(G.stats.hunger+it.food,0,100);
    if(it.water) G.stats.thirst=clamp(G.stats.thirst+it.water,0,100);
    if(it.heal) G.stats.health=clamp(G.stats.health+it.heal,0,100);
    if(it.food) G.flags.ate=true;
    if(it.water) G.flags.drank=true;
    if((id==='rawMeat'||id==='rawFish') && Math.random()<0.35){ G.stats.health=clamp(G.stats.health-12,1,100); ui.toast('🤢 That was raw… you feel sick.'); }
    used=true;
    if(it.water&&!it.food) sound.drink(); else sound.eat();
  }
  if(used){ removeItem(id,1); sound.pickup(); checkQuests(); }
}

// ---------------- creatures & companions ----------------
const creatures=[];
function spawnCreature(type,x,z,opts={}){
  const c=new Creature(scene,type,x,z,opts); creatures.push(c); return c;
}
function populateIsland(){
  const put=(type,list,opts)=>list.forEach(([x,z])=>spawnCreature(type,x,z,opts));
  put('crab',[[50,108],[72,104],[40,116],[88,96],[30,100],[-20,120],[95,80],[15,125]]);
  put('deer',[[35,10],[55,-15],[20,35],[-10,55],[70,35],[-35,-15],[10,-45],[85,-10]]);
  put('boar',[[15,55],[-25,25],[60,60],[-55,45],[30,-25],[-70,-25]]);
  put('mutatedBoar',[[-80,-35],[-105,-55],[80,-75],[-40,-70],[45,-115],[-65,55]]);
  put('cat',[[-85,-40],[-100,-60],[-80,-15],[-115,-35],[-70,-70]]);
  put('wolf',[[-90,-55],[-60,-95],[0,-120],[88,-70],[55,-105],[-105,5]]);
  // underground lab remnants
  put('wolf',[[-30,25],[28,32],[-38,-8]],{zone:'underground'});
}
const sarah=new Sarah(scene);
sarah.mesh.position.copy(world.sarahSpot); sarah.mesh.rotation.y=2.4; sarah.mesh.visible=true;
G.sarahPos=sarah.pos;
const guardian=new Guardian(scene,0,-16);
guardian.onPhase=(ph)=>{ /* set in boss section */ };
window.__forgottenIsland={scene,camera,renderer,world,G,THREE,guardian,sarah,creatures,setQuality,postState:()=>({postOn,ssao:!!(ssaoPass&&ssaoPass.enabled)}),mist:()=>G.mistF||0}; // debug/testing handle
const birds=new Birds(scene,14);
const riverFish=new RiverFish(scene);

// ---------------- player spawn / respawn ----------------
let respawnPos=new THREE.Vector3(58,0,98);
function placePlayerAt(x,z,zone='surface',faceYaw=null){
  G.zone=zone;
  const y=groundHeightZone(x,z,zone);
  G.playerPos.set(x,y,z); playerVel.set(0,0,0);
  alex.position.copy(G.playerPos);
  if(faceYaw!==null){ G.camYaw=faceYaw; }
  if(zone==='underground') respawnPos.set(x,UNDERGROUND_Y+1,z);
}
function respawnPlayer(){
  dead=false; $('death-screen').classList.add('hidden');
  ui.fade(true);
  setTimeout(()=>{
    const spawn = G.zone==='underground' ? new THREE.Vector3(0,0,44) : respawnPos.clone();
    placePlayerAt(spawn.x,spawn.z,G.zone, G.zone==='underground'?Math.PI:0.5);
    if(sarah.active) sarah.teleportToPlayer(G.playerPos,G.zone);
    G.stats.health=Math.max(G.stats.health,68);
    G.stats.hunger=Math.max(G.stats.hunger,32); G.stats.thirst=Math.max(G.stats.thirst,30); G.stats.energy=Math.max(G.stats.energy,45);
    ui.fade(false); ui.toast('You wake up at camp, battered but alive.');
    if(!locked) hintClickToLook();
  },650);
}
// ---------------- crafting & building ----------------
function stationCheck(){
  G.nearCampfire=false; G.nearWorkbench=false;
  for(const p of world.placed){
    if(p.zone!==G.zone) continue;
    const d=dist2d(p.pos,G.playerPos);
    if(p.id==='campfire'&&d<4.2) G.nearCampfire=true;
    if(p.id==='workbench'&&d<4.2) G.nearWorkbench=true;
  }
}
function canAfford(of){ return Object.entries(of).every(([id,n])=>(G.inventory[id]||0)>=n); }
function pay(of){ for(const [id,n] of Object.entries(of)) removeItem(id,n); }
function craftRecipe(id){
  const r=RECIPES.find(x=>x.id===id); if(!r) return;
  stationCheck();
  if(r.unlock && !(hasItem(r.unlock)||G.flags['crafted_'+r.unlock])){ ui.toast('🔒 Locked.'); return; }
  if(r.station==='campfire'&&!G.nearCampfire){ ui.toast('🔥 Stand at a campfire to cook/craft that.'); return; }
  if(r.station==='workbench'&&!G.nearWorkbench){ ui.toast('🔨 Stand at a workbench.'); return; }
  if(!canAfford(r.of)){ ui.toast('Missing materials.'); return; }
  pay(r.of); addItem(r.out,1);
  G.flags['crafted_'+r.out]=true;
  if(ITEMS[r.out].tool && !G.equipped) equipTool(r.out);
  sound.craft(); ui.toast(`🔨 Crafted ${ITEMS[r.out].icon} ${ITEMS[r.out].name}`);
  checkQuests();
}
let buildMode=null, buildGhost=null, buildRot=0;
const GHOST_SIZE={campfire:[2.4,1.2,2.4],shelter:[5,2.6,4],wall:[4.6,2.8,0.6],storage:[1.8,1.3,1.8],bed:[3,1,1.6],farm:[3.2,0.8,2.4],workbench:[3,1.4,1.6],trap:[2.6,1.3,2.6],collector:[2,2.2,2],torchPost:[1,3,1]};
function startBuildMode(id){
  const b=BUILDINGS.find(x=>x.id===id); if(!b) return;
  cancelBuild(true);
  if(!canAfford(b.of)){ ui.toast('Missing materials to build.'); return; }
  buildMode={id,def:b}; buildRot=G.camYaw;
  const [w,h,d]=GHOST_SIZE[id]||[2,2,2];
  buildGhost=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
    new THREE.MeshBasicMaterial({color:0x33ff88,transparent:true,opacity:0.35,depthWrite:false}));
  scene.add(buildGhost);
  ui.setBuildPrompt(true); exitLock();
  ui.toast(`${b.icon} ${b.name}: click / tap ⚔ to build · R rotate · B cancel`);
}
function cancelBuild(silent=false){
  buildMode=null;
  if(buildGhost){ scene.remove(buildGhost); buildGhost=null; }
  ui.setBuildPrompt(false);
  if(!silent) sound.click();
}
function buildCandidatePos(){
  const f=forwardXZ();
  const x=G.playerPos.x+f.x*3.4, z=G.playerPos.z+f.z*3.4;
  const y=groundHeightZone(x,z,G.zone);
  return {x,z,y};
}
function buildValidAt(p){
  if(G.zone==='surface'){
    if(p.y<0.55) return false;                    // not in the sea
    if(riverDist(p.x,p.z)<3.4) return false;      // not in the river
  }
  if(slopeAt(p.x,p.z,G.zone)>0.85) return false;
  // not inside a collider / structure
  for(const c of world.colliders.near(p.x,p.z,4)){
    if(c.zone&&c.zone!==G.zone) continue;
    const r=c.r||1.2;
    if(Math.hypot(p.x-c.x,p.z-c.z)<r+0.9) return false;
  }
  for(const pl of world.placed){ if(pl.zone===G.zone&&dist2d(pl.pos,p)<2.2) return false; }
  if(G.zone==='underground'&&Math.hypot(p.x,p.z)>50) return false;
  return true;
}
function confirmBuild(){
  if(!buildMode) return;
  const p=buildCandidatePos();
  if(!buildValidAt(p)){ ui.toast('🚫 Can’t build there — flat dry land, clear of objects.'); sound.hurt(); return; }
  if(!canAfford(buildMode.def.of)){ ui.toast('Missing materials.'); cancelBuild(); return; }
  pay(buildMode.def.of);
  const pos=new THREE.Vector3(p.x,p.y,p.z);
  const dyn=world.buildPlaced(buildMode.id,pos,buildRot);
  G.built.push({id:buildMode.id,x:p.x,z:p.z,y:p.y,ry:buildRot,zone:G.zone});
  sound.craft();
  ui.toast(`${buildMode.def.icon} Built ${buildMode.def.name}`);
  if(buildMode.id==='campfire'){ G.flags.builtFire=true; }
  if(buildMode.id==='shelter'){ G.flags.builtShelter=true; respawnPos.set(p.x,0,p.z); }
  if(buildMode.id==='collector'){ dyn.lastCollect=0; }
  cancelBuild(true); checkQuests(); saveGame();
}
G.built=[];

// ---------------- gathering from nodes ----------------
function grantNode(node){
  node.amount--;
  const give=(id,n)=>addItem(id,n);
  switch(node.kind){
    case 'berryBush': give('berry',2); if(Math.random()<0.4)give('herbs',1); break;
    case 'fruitTree': give('mango',2); break;
    case 'coconutPalm': give('coconut',2); G.flags.ate=G.flags.ate||false; break;
    case 'stickPile': give('wood',2); G.stats.gatheredWood+=2; break;
    case 'stonePile': give('stone',2); G.stats.gatheredStone+=2; break;
    case 'mineralRock': give('stone',3); G.stats.gatheredStone+=3; sound.mine(); break;
    case 'crystalRock': give('stone',2); give('crystal',1); G.stats.gatheredStone+=2; break;
    case 'lootCrate': {
      const loot=node.loot||[];
      loot.forEach(id=>give(id,1));
      if(loot.includes('steelBlade')) ui.toast('🗡️ Found a steel blade — craft a Machete at a workbench/campfire? (Crafting: Machete)');
      node.available=false; node.timer=0;
      if(node.group) node.group.rotation.y+=0.7;
      sound.pickup(); checkQuests(); return;
    }
  }
  sound.pickup();
  if(node.amount<=0){ node.available=false; node.timer=0; }
  checkQuests();
}

// ---------------- combat ----------------
function aimDirection(){
  const d=new THREE.Vector3(); camera.getWorldDirection(d); return d;
}
function forwardXZ(){
  return new THREE.Vector3(-Math.sin(G.camYaw),0,-Math.cos(G.camYaw));
}
function weaponDamage(){
  const w=G.equipped;
  if(w&&ITEMS[w]) return ITEMS[w].dmg||10;
  return 8;
}
function tryMelee(){
  const w=G.equipped;
  const range = w==='spear'?3.4 : w==='handAxe'?2.7 : w==='rifle'?60 : 2.5;
  attackAnimT=0.28; iframes=Math.max(iframes,0);
  G.stats.energy=clamp(G.stats.energy-1.2,0,100);
  if(w==='rifle'){
    if((G.inventory.ammo||0)<=0){ sound.click(); ui.toast('No rifle ammo — loot the military base.'); return; }
    removeItem('ammo',1); sound.shoot();
    const dir=aimDirection();
    const origin=G.playerPos.clone().add(new THREE.Vector3(0,1.5,0));
    projectiles.spawn(origin,dir,70,'arrow',p=>damageProjectileHit(p),55);
    return;
  }
  if(w==='torch') sound.swing(); else sound.swing();
  const aim=aimDirection(); const fwd=new THREE.Vector3(aim.x,0,aim.z).normalize();
  if(fwd.lengthSq()<0.1) fwd.copy(forwardXZ());
  const center=G.playerPos.clone().addScaledVector(fwd,range*0.55); center.y=G.playerPos.y+1.2;
  let hitSomething=false;
  // creatures
  for(const c of creatures){
    if(c.dead||c.zone!==G.zone) continue;
    const to=new THREE.Vector3().subVectors(c.pos,G.playerPos); to.y=0;
    const d=to.length();
    if(d>range+c.radius) continue;
    if(d>1.4 && to.normalize().dot(fwd)<0.25) continue;
    hitCreature(c,weaponDamage(),G.playerPos); hitSomething=true;
  }
  // guardian
  if(G.zone==='underground'&&!guardian.dead&&guardian.state==='fight'){
    const to=new THREE.Vector3().subVectors(guardian.pos,G.playerPos); to.y=0;
    const d=to.length();
    if(d<range+guardian.radius && (d<2||to.normalize().dot(fwd)>0.15)){
      hitGuardian(weaponDamage()); hitSomething=true;
    }
  }
  // trees
  if(!hitSomething){
    let best=null,bd=1e9;
    for(const t of world.harvestTrees){
      const dx=t.x-G.playerPos.x,dz=t.z-G.playerPos.z; const d=Math.hypot(dx,dz);
      if(d<bd){bd=d;best=t;}
    }
    const toTree=new THREE.Vector3(best.x-G.playerPos.x,0,best.z-G.playerPos.z);
    if(best&&bd<3.0&&G.zone==='surface'&&(bd<1.3||toTree.normalize().dot(fwd)>0.15)){
      const now=performance.now()/1000;
      const key=best.x.toFixed(0)+','+best.z.toFixed(0);
      if(!G.treeCool||now>(G.treeCool[key]||0)){
        const mult= w==='handAxe'?2: w==='machete'?2:1;
        const woodN=mult+Math.floor(Math.random()*2);
        addItem('wood',woodN,true);
        G.stats.gatheredWood+=woodN;
        ui.toast(`🪵 +${woodN} Wood`); sound.chop();
        G.treeHits=G.treeHits||{}; G.treeHits[key]=(G.treeHits[key]||0)+1;
        if(G.treeHits[key]>=6){ G.treeCool=G.treeCool||{}; G.treeCool[key]=now+45; G.treeHits[key]=0; addItem('fiber',1); ui.toast('🌿 Tree felled — it will regrow. (+1 Fiber)'); }
        hitSomething=true; checkQuests();
      }
    }
  }
  // mineral nodes by melee
  if(!hitSomething){
    const node=nearestNode(3.4);
    if(node&&(node.kind==='mineralRock'||node.kind==='crystalRock'||node.kind==='stickPile'||node.kind==='stonePile')){ grantNode(node); hitSomething=true; }
  }
  // face camera forward while attacking
  alex.rotation.y=Math.atan2(fwd.x,fwd.z);
}
function hitCreature(c,dmg,fromPos){
  const died=c.damage(dmg,fromPos);
  sound.hitFlesh();
  if(died){
    const loot=c.loot();
    Object.entries(loot).forEach(([id,n])=>addItem(id,n,true));
    ui.toast(`🏆 ${c.type==='crab'?'Crab':c.type} down! +${Object.entries(loot).map(([id,n])=>`${n} ${ITEMS[id].name}`).join(', ')}`);
    G.kills++; c.deadTimer=0;
    sound.quest();
  }
}
function damageProjectileHit(){ /* replaced by hitTest logic in projectile update */ }
function hitGuardian(dmg){
  if(guardian.dead) return;
  if(bossShieldUp()){
    sound.guardianHit(); ui.setToolTip('🔷 Shield up! Destroy the 4 energy pylons first!');
    sparkAt(guardian.pos.clone().add(new THREE.Vector3(0,5,0)),0x55ddff);
    return;
  }
  const died=guardian.damage(dmg);
  sound.guardianHit(); sparkAt(guardian.pos.clone().add(new THREE.Vector3(0,5,0)),0xffdd88);
  if(died) onGuardianDown();
  updateBossBar();
}
function bossShieldUp(){ return G.zone==='underground' && guardian.state==='fight' && !guardian.dead && (G.pylonsDown||0)<4; }
let sparkPool=[];
function sparkAt(pos,color=0xffcc66){
  const m=new THREE.Mesh(new THREE.SphereGeometry(0.5,8,8),new THREE.MeshBasicMaterial({color,transparent:true}));
  m.position.copy(pos); scene.add(m);
  sparkPool.push({m,t:0});
}
function damagePlayer(amount,src=null){
  if(dead||iframes>0||ui.dlg.active||ui.cine.active) return;
  iframes=0.45;
  G.stats.health-=amount;
  if(src&&src.pos){ const d=new THREE.Vector3().subVectors(G.playerPos,src.pos); d.y=0; if(d.lengthSq()>0.01){ d.normalize(); playerVel.addScaledVector(d,5); } lastDamageCause=`attacked by a ${src.type||'creature'}`; }
  sound.hurt(); ui.damageFlash(clamp(amount/14,0.4,1.4));
  if(G.stats.health<=0){ G.stats.health=0; onPlayerDeath(); }
}
function healPlayer(n){ G.stats.health=clamp(G.stats.health+n,0,100); }

// ---------------- interact scanning ----------------
function nearestNode(maxR){
  let best=null,bd=1e9;
  for(const n of world.nodes){
    if(!n.available||n.zone!==G.zone) continue;
    const d=dist2d(n.pos,G.playerPos);
    if(d<bd&&d<n.radius+maxR){ bd=d; best=n; }
  }
  return best;
}
function findInteract(){
  if(buildMode) return null;
  // Story nodes outrank Sarah (she follows closely and must never block the tower/terminal/seals)
  let storyNode=null,sd=1e9;
  for(const nd of world.nodes){
    if(!nd.available||nd.zone!==G.zone||!nd.special) continue;
    const d=dist2d(nd.pos,G.playerPos);
    if(d<sd&&d<nd.radius+0.6){ sd=d; storyNode=nd; }
  }
  if(storyNode) return { label:storyNode.label, act:()=>interactNode(storyNode) };
  // Sarah (unfound talk / found chat)
  if(dist2d(sarah.pos,G.playerPos)<3.4&&sarah.mesh.visible&&G.zone===sarah.zone){
    return { label: G.flags.sarahFound?'Talk to Sarah':'Talk to Sarah ♥', act:()=>talkSarah() };
  }
  const n=nearestNode(0.6);
  if(n) return { label:n.label, act:()=>interactNode(n) };
  // placed structures
  for(const p of world.placed){
    if(p.zone!==G.zone) continue;
    const d=dist2d(p.pos,G.playerPos);
    if(p.id==='campfire'&&d<4) return { label:'Cook / Craft at campfire', act:()=>ui.openPanel('craft') };
    if(p.id==='shelter'&&d<3.6) return { label:'💤 Sleep (restore energy)', act:()=>sleepAt(p) };
    if(p.id==='bed'&&d<3.2) return { label:'💤 Sleep (restore energy, +health)', act:()=>sleepAt(p) };
    if(p.id==='collector'&&d<3) return { label:'🪣 Collect rain water', act:()=>collectWater(p) };
    if(p.id==='farm'&&d<3.2) return { label:'🌾 Harvest berries', act:()=>harvestFarm(p) };
    if(p.id==='storage'&&d<3) return { label:'📦 Storage crate', act:()=>ui.toast('Your supplies are stashed here. (Carried items are in your Inventory — I)') };
    if(p.id==='trap'&&d<2.6) return { label:'⚔️ Spike trap', act:()=>ui.toast('Spikes armed. Creatures that step here will regret it.') };
  }
  // anchored raft re-board
  if(G.raft&&G.raft.anchored&&dist2d(G.raft.group.position,G.playerPos)<3.6) return { label:'🛶 Sail the raft again', act:()=>{ G.raft.active=true; G.raft.anchored=false; G.playerPos.set(G.raft.group.position.x,0.55,G.raft.group.position.z); playerVel.set(0,0,0); sound.splash(); } };
  // river / waterfall drink
  if(G.zone==='surface'&&(riverDist(G.playerPos.x,G.playerPos.z)<4.6||dist2d(G.playerPos,{x:-18,z:-64})<8)){
    const gy=groundHeight(G.playerPos.x,G.playerPos.z);
    if(gy>-1.2) return { label: hasItem('filter')?'💧 Filter & fill fresh water':'💧 Drink river water', act:drinkRiver };
  }
  // raft
  if(G.raft&&G.raft.active) return { label:'🛶 Step off the raft', act:disembarkRaft };
  if(hasItem('raftKit')&&G.zone==='surface'){
    const gy=groundHeight(G.playerPos.x,G.playerPos.z);
    if(gy<-0.5&&gy>-3.2) return { label:'🛶 Deploy raft & sail', act:deployRaft };
  }
  return null;
}
function drinkRiver(){
  if(hasItem('filter')){
    addItem('freshWater',2); G.flags.drank=true; sound.drink(); ui.toast('💧 +2 Fresh Water (filtered)');
  } else {
    G.stats.thirst=clamp(G.stats.thirst+26,0,100); G.flags.drank=true; sound.drink();
    if(Math.random()<0.22){ G.stats.health=clamp(G.stats.health-6,1,100); ui.toast('💧 You drink… tastes foul. Craft a Water Filter (C).'); }
    else ui.toast('💧 Thirst quenched. A filter would make this safer.');
  }
  checkQuests();
}
function sleepAt(p){
  if(performance.now()- (G._sleptAt||0) < 5000){ ui.toast('You already rested.'); return; }
  G._sleptAt=performance.now();
  ui.fade(true); sound.click();
  setTimeout(()=>{
    const wasNight=G.hour>=17||G.hour<5;
    if(G.hour>=12) G.day++;
    G.hour=6.3;
    const healBonus=p.id==='bed'?26:14;
    G.stats.energy=100; G.stats.health=clamp(G.stats.health+healBonus,0,100);
    G.stats.hunger=clamp(G.stats.hunger-16,5,100); G.stats.thirst=clamp(G.stats.thirst-20,5,100);
    if(p.id==='shelter') respawnPos.set(p.pos.x,0,p.pos.z);
    newDayProcessing();
    ui.fade(false);
    ui.toast(`☀️ You slept through ${wasNight?'the night':'a rest'} and wake refreshed. Day ${G.day}.`);
    saveGame();
  },750);
}
function collectWater(p){
  const now=performance.now()/1000;
  if(p.lastCollect&&now-p.lastCollect<50){ ui.toast('🪣 The collector is still filling… wait a little.'); return; }
  p.lastCollect=now; addItem('freshWater',2); G.flags.drank=G.flags.drank; sound.drink();
  ui.toast('💧 +2 Fresh Water from the rain collector');
}
function harvestFarm(p){
  if(p.age<70){ ui.toast('🌾 Still growing… come back later.'); return; }
  p.age=0; addItem('berry',3); addItem('herbs',1); ui.toast('🌾 Harvested berries & herbs');
  sound.pickup();
}
function newDayProcessing(){
  // collectors slowly fill are dynamic-timed; farms grow via age. Just autosave + quest clock.
  saveGame();
}
// ---------------- story interactions ----------------
function teaser(text,ms=3200){ ui.toast(text,ms); }
function talkSarah(){
  if(!G.flags.sarahFound){
    ui.showDialogue(DIALOGUES.sarahFound,()=>{
      G.flags.sarahFound=true; sarah.active=true;
      teaser('♥ Sarah joined your party. She’ll fight beside you.');
      sound.quest(); checkQuests(); saveGame();
    });
    sound.radioBeep();
  } else {
    const tips=[
      'SARAH: “River Valley has the safest water. The military camp east has ammo.”',
      'SARAH: “Dark Forest shrine crystal glows orange. Night wolves hunt there.”',
      'SARAH: “If the Guardian’s shield is up, hit the pylons — bright cyan crystals.”',
      'SARAH: “We can sail to hidden beaches with a raft. Just saying.”',
      'SARAH: “Stay fed, stay hydrated. The island punishes the exhausted.”',
    ];
    const line=tips[Math.floor(Math.random()*tips.length)];
    const sp=line.split(': '); 
    ui.showDialogue([{speaker:sp[0],text:sp.slice(1).join(': ')}]);
  }
}
function interactNode(n){
  const sp=n.special;
  // generic resource / loot
  if(!sp){ grantNode(n); return; }
  if(sp==='notebook'){
    if(G.flags.notebook){ ui.showDialogue(DIALOGUES.notebook.slice(1)); return; }
    addItem('notebook',1,true);
    ui.showDialogue(DIALOGUES.notebook,()=>{ G.flags.notebook=true; sound.quest(); ui.toast('📓 Notebook added — press J for the Journal'); checkQuests(); saveGame(); });
    n.available=false;
    return;
  }
  if(sp==='radio'){
    sound.radioStatic(1.4); sound.delayed(()=>sound.radioBeep(),500);
    if(!G.flags.radioContact){
      ui.showDialogue(DIALOGUES.radioFirst,()=>{ G.flags.radioContact=true; sound.quest(); checkQuests(); saveGame(); });
      if(world.radioMat) world.radioMat.emissiveIntensity=1.2;
    } else ui.toast('📻 Only static… and Sarah’s last coordinates echo faintly. Follow the research station beacon.');
    return;
  }
  if(sp==='tower'){
    if(G.flags.towerRepaired){ ui.toast('📡 Tower repaired. Signal sent… then the storm came.'); return; }
    const scrap=G.inventory.metalScrap||0, wire=G.inventory.wire||0;
    if(scrap>=6&&wire>=2){
      removeItem('metalScrap',6); removeItem('wire',2);
      G.flags.towerRepaired=true; world.setTowerRepaired(true);
      sound.craft(); sound.radioBeep(); sound.quest();
      ui.showDialogue(DIALOGUES.towerDone,()=>{ setTimeout(triggerStorm,900); });
      checkQuests(); saveGame();
    } else ui.toast(`📡 Tower needs 6 Metal Scrap (you: ${scrap}) + 2 Copper Wire (you: ${wire}). Loot shipwreck/military/research crates.`);
    return;
  }
  if(sp==='map'){
    if(G.flags.ancientMap){ ui.openPanel('map'); return; }
    addItem('ancientMap',1,true); G.flags.ancientMap=true;
    ui.showDialogue(DIALOGUES.ancientMap,()=>{ ui.toast('🗺️ Ancient Map added — press M'); ui.openPanel('map'); checkQuests(); saveGame(); });
    n.available=false; return;
  }
  if(sp.startsWith('seal')){
    const i=parseInt(sp.slice(4));
    if(G.flags['seal'+i]){ ui.toast('🔷 This seal already hums with energy.'); return; }
    G.flags['seal'+i]=true; G.flags.seals=(G.flags.seals||0)+1;
    world.setSeal(i,true); addItem('crystal',1); sound.quest(); sparkAt(n.pos.clone(),0x66eaff);
    if(G.flags.seals>=3){ addItem('ancientKey',1); ui.toast('🔷🔷🔷 All seals lit! 🗝️ Ancient Key obtained.'); }
    else ui.toast(`🔷 Heart Seal ${G.flags.seals}/3 activated!`);
    n.available=false; checkQuests(); saveGame(); return;
  }
  if(sp==='caveCrystal'||sp==='mountainCave'){
    if(G.flags.caveCrystal){ ui.toast('🕳️ The mountain cave is empty now — only bones and echoes.'); return; }
    G.flags.caveCrystal=true; addItem('crystal',1); world.setMountainCrystal(true);
    ui.toast('🔷 Cave Crystal taken from the mountain cave.'); sound.pickup();
    const cn=world.nodes.find(x=>x.special==='caveCrystal'||x.special==='mountainCave'); if(cn)cn.available=false;
    checkQuests(); saveGame(); return;
  }
  if(sp==='shrineCrystal'){
    if(G.flags.shrineCrystal){ ui.toast('The shrine is quiet.'); return; }
    G.flags.shrineCrystal=true; addItem('crystal',1);
    if(world.shrineCrystal) world.shrineCrystal.visible=false;
    ui.toast('🟧 Shrine Crystal taken. Something in the dark… noticed.'); sound.quest();
    n.available=false; checkQuests(); saveGame(); return;
  }
  if(sp==='portal'){
    if(!world.fissureOpen){ ui.toast('🪨 Sealed by rock and strange roots. The island is holding its breath… repair the tower first?'); sound.mine(); return; }
    teleportToUnderground(); return;
  }
  if(sp==='underExit'){
    teleportToSurface(); return;
  }
  if(sp.startsWith('rec')){
    const i=parseInt(sp.slice(3)); const rec=RECORDINGS[i];
    sound.radioStatic(1.0);
    const lines=[{speaker:rec.title,text:rec.lines[0]},...rec.lines.slice(1).map(t=>({speaker:'',text:t}))];
    ui.showDialogue(lines,()=>{});
    if(!G.flags.truthHeard){ G.flags.truthHeard=true; checkQuests(); saveGame(); }
    if(world.recordings[i]) world.recordings[i].mat.emissiveIntensity=3.2;
    return;
  }
  if(sp.startsWith('pylon')){
    const i=parseInt(sp.slice(5));
    if(guardian.dead){ ui.toast('The pylons are dead and cold.'); return; }
    if(guardian.state!=='fight'){ ui.toast('🔷 The pylon hums… something huge breathes in the dark beyond it. Not yet.'); return; }
    destroyPylon(i,n); return;
  }
  if(sp==='terminal'){
    if(!G.flags.guardianDown){ ui.toast('Terminal locked. Organism readings: EXTREME. Defeat the Guardian first.'); return; }
    if(G.flags.endingChosen) return;
    openEndingChoice(); return;
  }
  grantNode(n);
}
function teleportToUnderground(){
  ui.fade(true); sound.roar();
  setTimeout(()=>{
    placePlayerAt(world.underSpawn.x,world.underSpawn.z,'underground',Math.PI);
    // face north toward the Heart (-Z): camera south of player looking north => camYaw 0
    G.camYaw=0;
    if(sarah.active) sarah.teleportToPlayer(G.playerPos,'underground');
    G.flags.enteredHeart=true;
    ui.fade(false);
    ui.banner('💠 THE HEART CHAMBER',3600);
    ui.showDialogue([...DIALOGUES.bunker]);
    checkQuests(); saveGame();
  },750);
}
function teleportToSurface(){
  ui.fade(true);
  setTimeout(()=>{
    const f=world.fissurePos;
    placePlayerAt(f.x+4,f.z+4,'surface',0.6);
    if(sarah.active) sarah.teleportToPlayer(G.playerPos,'surface');
    ui.fade(false); ui.toast('☀️ Back on the surface. The sky never looked so good.');
    saveGame();
  },750);
}
function openEndingChoice(){
  sound.radioBeep();
  ui.showDialogue(DIALOGUES.guardianDown,()=>{
    const modal=$('modal'), title=$('modal-title'), content=$('modal-content');
    title.textContent='💠 THE HEART MACHINE — CHOOSE';
    content.innerHTML=`<p>Alex’s hand hovers over the controls. The island’s heartbeat fills the chamber. Sarah watches, silent.</p>
      <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">
        <button class="menu-btn primary" data-end="escape">🛟 ENDING 1 · ESCAPE — shut the machine down &amp; be rescued</button>
        <button class="menu-btn" data-end="guardian">🌿 ENDING 2 · THE GUARDIAN — control the energy, become its protector</button>
        <button class="menu-btn" data-end="sacrifice">💥 ENDING 3 · THE SACRIFICE — trigger self-destruct so Sarah can escape</button>
      </div><p style="opacity:.75;font-size:12.5px;margin-top:12px">You can close this and keep exploring the chamber first. Surviving in free-roam remains possible after any ending.</p>`;
    modal.classList.remove('hidden'); document.exitPointerLock&&document.exitPointerLock();
    content.querySelectorAll('[data-end]').forEach(b=>b.onclick=()=>{ modal.classList.add('hidden'); chooseEnding(b.dataset.end); });
  });
}
function chooseEnding(key){
  if(G.flags.endingChosen) return;
  G.flags.endingChosen=true; G.ending=key;
  const e=ENDINGS[key];
  if(key==='escape'){
    sound.quest(); world.setBossShield(false,0);
    if(world.heartMat){ world.heartMat.color.set(0x88aacc); world.heartMat.emissive.set(0x224455); }
    G.peaceful=true;
    ui.showEnding(e);
  } else if(key==='guardian'){
    sound.quest();
    if(world.heartMat){ world.heartMat.color.set(0x7de08a); world.heartMat.emissive.set(0x2eaa55); }
    G.peaceful=true;
    ui.showDialogue([{speaker:'SARAH',text:'Alex… you’re staying. I understand. I really do. But I have to go home.'},{speaker:'ALEX',text:'Then go. I’ll watch over it.'}],()=>{
      sarah.active=false; sarah.mesh.visible=false; G.sarahGone=true;
      ui.showEnding(e);
    });
    return;
  } else if(key==='sacrifice'){
    sound.explosion(); ui.damageFlash(1.5);
    // collapse visuals: dim heart, shake handled by banner + fade to beach
    if(world.heartMat){ world.heartMat.emissive.set(0xff4400); }
    ui.fade(true);
    setTimeout(()=>{
      placePlayerAt(58,98,'surface',-2.35);
      G.zone='surface'; G.stats.health=100;
      sarah.active=false; sarah.mesh.visible=false; G.sarahGone=true;
      G.peaceful=true;
      ui.fade(false);
      ui.showEnding(e);
    },1400);
    return;
  }
  checkQuests(); saveGame();
}

// ---------------- the Great Storm ----------------
let stormActive=false, stormTimer=0, lightningTimer=3;
function triggerStorm(){
  if(stormActive||G.flags.stormSurvived) return;
  stormActive=true; stormTimer=75; lightningTimer=2.5;
  G.hour=17.4; // dusk — the storm owns the night
  setWeather('storm');
  ui.banner('⛈️ THE GREAT STORM ⛈️',4200);
  ui.showDialogue(DIALOGUES.stormStart);
  sound.thunder(); sound.setTension(0.7);
}
function endStorm(){
  stormActive=false; G.flags.stormSurvived=true;
  setWeather('rain');
  setTimeout(()=>{ if(!stormActive) setWeather('clear'); },20000);
  world.setFissureOpen(true);
  sound.setTension(0); sound.quest();
  ui.banner('✨ THE HEART CHAMBER HAS OPENED ✨',4500);
  ui.showDialogue(DIALOGUES.stormEnd);
  checkQuests(); saveGame();
}
function setWeather(w){ G.weather=w; }

// ---------------- Guardian boss wiring ----------------
G.pylonsDown=0;
function destroyPylon(i,node){
  world.setPylonOff(i);
  G.pylonsDown=(G.pylonsDown||0)+1;
  if(node) node.available=false;
  sound.explosion(); sparkAt(node?node.pos.clone():guardian.pos.clone(),0x66eaff);
  ui.damageFlash(0.7);
  const left=4-G.pylonsDown;
  if(left<=0){
    world.setBossShield(false,0);
    ui.banner('🔷 GUARDIAN SHIELD DOWN — STRIKE!',4000);
    ui.toast('Now! Attack the Guardian!');
    sound.quest();
  } else {
    world.setBossShield(true,left/4);
    ui.toast(`🔷 Pylon destroyed! ${left} shield pylons remain.`);
  }
  updateBossBar();
}
function updateBossBar(){
  if(!started||guardian.state!=='fight'||guardian.dead){ if(guardian.dead||guardian.state==='dormant') ui.setBoss(null); return; }
  const frac=clamp(guardian.hp/guardian.maxHp,0,1);
  const label=bossShieldUp()?`🔷 Shielded — ${4-(G.pylonsDown||0)} pylons remain (shoot/attack them)`:'STRIKE THE GUARDIAN!';
  ui.setBoss(frac,label);
}
function wakeGuardian(fromRecording=false){
  if(guardian.state==='fight'||guardian.dead) return;
  guardian.wake();
  sound.roar(); sound.setTension(1);
  ui.banner('💠 THE GUARDIAN AWAKENS 💠',4200);
  world.setBossShield(true,1);
  ui.showDialogue(DIALOGUES.guardianWake);
  updateBossBar();
}
guardian.onPhase=(ph)=>{
  if(ph===1){ ui.toast('💠 The Guardian screeches — mutated wolves crawl from the lab!',4200); sound.roar();
    [[-28,20],[26,26]].forEach(([x,z])=>spawnCreature('wolf',x,z,{zone:'underground'})); }
  if(ph===2){ ui.toast('💠 The Guardian is ENRAGED! Faster bolts, heavier strikes!',4200); sound.roar();
    [[-35,-15],[34,-12]].forEach(([x,z])=>spawnCreature('mutatedBoar',x,z,{zone:'underground'})); }
  updateBossBar();
};
guardian.onClaw=(g)=>{
  sound.roar();
  const to=new THREE.Vector3().subVectors(G.playerPos,g.pos); to.y=0;
  if(to.length()<9.5) damagePlayer([22,26,32][g.phase],g);
};
guardian.onBolt=(g)=>{
  // aim at player (mostly) or Sarah (sometimes); lead slightly
  const targetSarah = sarah.active && Math.random()<0.3;
  const tp = targetSarah? sarah.pos : G.playerPos;
  const from=g.pos.clone().add(new THREE.Vector3(0,6.8,0)).addScaledVector(new THREE.Vector3(Math.sin(g.yaw),0,Math.cos(g.yaw)),4);
  const aim=tp.clone().add(new THREE.Vector3(0,1.3,0));
  if(!targetSarah) aim.addScaledVector(playerVel,0.28);
  aim.x+=(Math.random()-0.5)*1.6; aim.z+=(Math.random()-0.5)*1.6;
  const dir=aim.sub(from).normalize();
  projectiles.spawn(from,dir,24,'bolt',null,20);
  sound.tone(700,0.25,'sawtooth',0.12,180);
};
guardian.onRoar=()=>sound.roar();
function onGuardianDown(){
  G.flags.guardianDown=true;
  sound.roar(); sound.explosion();
  ui.setBoss(null); sound.setTension(0.2);
  world.setBossShield(false,0);
  sparkAt(guardian.pos.clone().add(new THREE.Vector3(0,5,0)),0xffaa88);
  ui.banner('🏆 THE GUARDIAN HAS FALLEN',4500);
  setTimeout(()=>ui.showDialogue(DIALOGUES.guardianDown),700);
  checkQuests(); saveGame();
}

// ---------------- raft ----------------
G.raft=null;
function deployRaft(){
  if(G.raft&&G.raft.active) return;
  const grp=world.buildRaft();
  const gy=Math.max(groundHeight(G.playerPos.x,G.playerPos.z),-0.6);
  grp.position.set(G.playerPos.x,0.15,G.playerPos.z); grp.rotation.y=G.camYaw;
  scene.add(grp);
  G.raft={group:grp,active:true};
  sound.splash(); ui.toast('🛶 Raft deployed! Steer with movement. Press E near it to step off.');
}
function disembarkRaft(){
  if(!G.raft) return;
  G.raft.active=false;
  // keep raft in world where left; player steps into shallow water beside it
  const rp=G.raft.group.position;
  G.playerPos.set(rp.x+2.5, Math.max(groundHeight(rp.x+2.5,rp.z+1),-1.2), rp.z+1);
  playerVel.set(0,0,0); sound.splash();
  ui.toast('🛶 You step off. The raft stays anchored here — walk to it & press E to sail again.');
  // allow re-board: findInteract checks nearby raft below in scanning (handled by proximity to group)
  G.raft.anchored=true;
  G.raft.group.userData.pos=G.raft.group.position.clone();
}

// ---------------- quests ----------------
function updateQuestTarget(){
  G.currentQuest=QUESTS[Math.min(G.questIndex,QUESTS.length-1)];
  const q=G.currentQuest;
  const inHeart=G.zone==='underground';
  let target=q? q.target : null;
  if(q&&(q.id==='portal'||q.id==='truth'||q.id==='boss'||q.id==='choice')&&G.zone==='underground'){
    target = q.id==='choice'? {x:4,z:-28} : q.id==='truth'? {x:-12,z:-22} : {x:0,z:-24};
  }
  if(q&&q.id==='storm'){ target=null; }
  G.objectivePos=target;
  if(target){
    world.setObjectiveMarker(target,G.zone);
    const d=dist2d(target,G.playerPos);
    if(world.objectiveBeacon) world.objectiveBeacon.visible=d>14; // ring alone guides the last metres
    G.objectiveDistText = Math.round(d)+' m →';
  } else { world.setObjectiveMarker(null); G.objectiveDistText=''; }
  // minimap markers: campfires orange, shelter cyan
  G.markers=[];
  for(const p of world.placed){
    if(p.zone!==G.zone) continue;
    if(p.id==='campfire') G.markers.push({x:p.pos.x,z:p.pos.z,color:'#ff9540',r:4});
    if(p.id==='shelter') G.markers.push({x:p.pos.x,z:p.pos.z,color:'#4be1ff',r:4});
  }
}
function checkQuests(){
  if(!started) return;
  let guard=0;
  while(G.questIndex<QUESTS.length-1 && QUESTS[G.questIndex].done(G) && guard++<8){
    const done=QUESTS[G.questIndex];
    G.questIndex++;
    const cur=QUESTS[G.questIndex];
    if(cur.chapter!==done.chapter){
      ui.banner(CHAPTER_TITLES[cur.chapter],4200);
      sound.quest();
    } else {
      ui.toast(`✔ ${done.title} — next: ${cur.title}`);
      sound.quest();
    }
    saveGame();
  }
  updateQuestTarget();
}
// ---------------- input ----------------
const keys=new Set();
let attackHeld=false, jumpQueued=false, sprintToggle=false;
let currentInteract=null, interactTimer=0, questTimer=0, proxTimer=0, audioTimer=0, miniTimer=0, saveTimer=0;
const touchVec={x:0,y:0}; let lookPointer=null, lastLook={x:0,y:0};
let hintShown=false;
function hintClickToLook(){ if(hintShown||isTouch) return; hintShown=true; ui.toast('🖱️ Click the island to capture the mouse · WASD move · LMB attack/gather',4600); }
function exitLock(){ if(document.pointerLockElement) document.exitPointerLock(); }
function lockPointer(){ try{ const p=renderer.domElement.requestPointerLock(); if(p&&p.catch)p.catch(()=>{}); }catch(e){} }
document.addEventListener('pointerlockchange',()=>{
  locked=document.pointerLockElement===renderer.domElement;
  if(!locked&&started&&!paused&&!dead&&!ui.dlg.active&&!ui.cine.active&&!ui.panelOpen&&$('ending-screen').classList.contains('hidden')&&$('death-screen').classList.contains('hidden')){
    // losing capture mid-game => pause (Esc). Only if we had been locked:
    if(window._hadLock) pauseGame();
  }
  if(locked) window._hadLock=true;
});
document.addEventListener('mousemove',e=>{
  if(locked&&started&&!ui.cine.active){
    G.camYaw-=e.movementX*0.0021*G.settings.sensitivity;
    G.camPitch=clamp(G.camPitch+e.movementY*0.0018*G.settings.sensitivity,-0.22,1.25);
  }
});
renderer.domElement.addEventListener('click',e=>{
  sound.init();
  if(!started) return;
  if(ui.cine.active){ ui.advanceCinematic(); return; }
  if(ui.dlg.active){ ui.advanceDialogue(); return; }
  if(buildMode) return; // placement confirmed on mousedown below
  if(!locked&&!isTouch&&!ui.panelOpen&&!paused&&!dead) lockPointer();
});
renderer.domElement.addEventListener('mousedown',e=>{
  sound.init();
  if(!started||dead||paused||ui.panelOpen||ui.dlg.active||ui.cine.active) return;
  if(e.button!==0&&e.pointerType==='mouse') return;
  if(buildMode){ confirmBuild(); return; }
  if(!locked&&!isTouch){ lockPointer(); /* first click only locks */ return; }
  pressAttack();
});
addEventListener('mouseup',()=>releaseAttack());
renderer.domElement.addEventListener('pointerdown',e=>{
  sound.init();
  if(isTouch&&started&&!ui.panelOpen){
    if(lookPointer===null&&(e.pointerType==='touch')&&e.clientX>innerWidth*0.32){ lookPointer=e.pointerId; lastLook={x:e.clientX,y:e.clientY}; }
  }
});
addEventListener('pointermove',e=>{
  if(lookPointer===e.pointerId){
    const dx=e.clientX-lastLook.x, dy=e.clientY-lastLook.y; lastLook={x:e.clientX,y:e.clientY};
    G.camYaw-=dx*0.006*G.settings.sensitivity;
    G.camPitch=clamp(G.camPitch+dy*0.004*G.settings.sensitivity,-0.22,1.25);
  } else if(!locked&&e.pointerType==='mouse'&&e.buttons===1&&started&&!ui.panelOpen&&!ui.cine.active&&e.target===renderer.domElement){
    // drag-look fallback (e.g. embedded preview where pointer lock is blocked)
    G.camYaw-=e.movementX*0.004*G.settings.sensitivity;
    G.camPitch=clamp(G.camPitch+e.movementY*0.003*G.settings.sensitivity,-0.22,1.25);
  }
});
addEventListener('pointerup',e=>{ if(lookPointer===e.pointerId) lookPointer=null; });
addEventListener('pointercancel',e=>{ if(lookPointer===e.pointerId) lookPointer=null; });

function pressAttack(){
  if(buildMode&&!dead&&!paused){ confirmBuild(); return; }
  if(dead||paused||ui.panelOpen||ui.dlg.active||ui.cine.active) return;
  attackHeld=true;
  if(G.equipped==='bow'){ bowDrawing=true; bowCharge=0; sound.bow(); return; }
  tryMelee();
  attackTimer = G.equipped==='machete'?0.38 : G.equipped==='spear'?0.52 : G.equipped==='handAxe'?0.48 : G.equipped==='rifle'?0.95 : 0.42;
}
function releaseAttack(){
  if(bowDrawing){
    bowDrawing=false;
    if(bowCharge>0.06&&started&&!dead){
      const dir=aimDirection();
      const origin=G.playerPos.clone().add(new THREE.Vector3(0,1.5,0)).addScaledVector(dir,0.6);
      const dmg=Math.round(12+bowCharge*26);
      projectiles.spawn(origin,dir,20+bowCharge*18,'arrow',(p,hit)=>onArrowHit(p,hit,dmg),dmg);
      sound.bow(); attackAnimT=0.25;
    }
    bowCharge=0;
  }
  attackHeld=false;
}
function onArrowHit(p,hit,dmg){
  if(!hit) return;
  sound.arrowHit();
  if(hit==='guardian'){ hitGuardian(dmg); return; }
  if(hit instanceof Creature) hitCreature(hit,dmg,G.playerPos);
}
function projectileHitTest(pos,proj){
  if(proj.kind==='bolt'){
    if(pos.distanceTo(G.playerPos.clone().add(new THREE.Vector3(0,1.1,0)))<1.6){ damagePlayer(proj.dmg,null); return 'player'; }
    if(sarah.active&&pos.distanceTo(sarah.pos.clone().add(new THREE.Vector3(0,1.1,0)))<1.4){ sarah.damage(proj.dmg); sound.hurt(); return 'sarah'; }
    return null;
  }
  // arrows / rifle rounds / Sarah arrows
  if(G.zone==='underground'&&!guardian.dead){
    const dx=pos.x-guardian.pos.x,dz=pos.z-guardian.pos.z;
    if(dx*dx+dz*dz<(guardian.radius+0.6)**2&&pos.y>guardian.pos.y-0.5&&pos.y<guardian.pos.y+10) return 'guardian';
  }
  for(const c of creatures){
    if(c.dead||c.zone!==G.zone) continue;
    const dx=pos.x-c.pos.x,dz=pos.z-c.pos.z;
    if(dx*dx+dz*dz<(c.radius+0.45)**2&&pos.y>c.pos.y-0.4&&pos.y<c.pos.y+2.6) return c;
  }
  return null;
}

addEventListener('keydown',e=>{
  if(['Space','ArrowUp','ArrowDown'].includes(e.code)) e.preventDefault();
  keys.add(e.code); sound.init();
  if(e.repeat) return;
  if(ui.cine.active){ if(['KeyE','Space','Enter'].includes(e.code)) ui.advanceCinematic(); return; }
  if(ui.dlg.active){ if(['KeyE','Space','Enter'].includes(e.code)) ui.advanceDialogue(); return; }
  if(!started||dead) return;
  if(e.code==='Space') jumpQueued=true;
  if(buildMode){
    if(e.code==='KeyR'||e.code==='KeyE'){ buildRot+=Math.PI/4; sound.click(); }
    if(e.code==='KeyB'||e.code==='Escape') cancelBuild();
    return;
  }
  if(ui.panelOpen){
    if(['Escape','KeyI','KeyC','KeyB','KeyM','KeyJ'].includes(e.code)) ui.closePanel();
    return;
  }
  switch(e.code){
    case 'KeyE': if(currentInteract) currentInteract.act(); break;
    case 'KeyF': pressAttack(); break;
    case 'KeyI': ui.openPanel('inventory'); break;
    case 'KeyC': stationCheck(); ui.openPanel('craft'); break;
    case 'KeyB': ui.openPanel('build'); break;
    case 'KeyM': ui.openPanel('map'); break;
    case 'KeyJ': ui.openPanel('journal'); break;
    case 'KeyP': case 'Escape': pauseGame(); break;
    default:
      if(e.code.startsWith('Digit')){
        const idx=parseInt(e.code.slice(5))-1;
        const owned=WEAPON_ORDER.concat([]).filter(w=>hasItem(w));
        if(owned[idx]) equipTool(owned[idx]);
      }
  }
});
addEventListener('keyup',e=>{
  keys.delete(e.code);
  if(e.code==='KeyF') releaseAttack();
});

// touch controls
function bindTouch(){
  const joy=$('joystick'), nub=$('joystick-nub');
  let jid=null;
  const setFromEvent=e=>{
    const r=joy.getBoundingClientRect(); const cx=r.left+r.width/2, cy=r.top+r.height/2;
    let dx=e.clientX-cx, dy=e.clientY-cy; const d=Math.hypot(dx,dy), max=46;
    if(d>max){ dx*=max/d; dy*=max/d; }
    nub.style.transform=`translate(${dx}px,${dy}px)`;
    touchVec.x=dx/max; touchVec.y=dy/max;
  };
  joy.addEventListener('pointerdown',e=>{ e.preventDefault(); jid=e.pointerId; joy.setPointerCapture(e.pointerId); setFromEvent(e); });
  joy.addEventListener('pointermove',e=>{ if(e.pointerId===jid) setFromEvent(e); });
  const end=e=>{ if(e.pointerId===jid){ jid=null; touchVec.x=0; touchVec.y=0; nub.style.transform=''; } };
  joy.addEventListener('pointerup',end); joy.addEventListener('pointercancel',end);
  const btn=(id,down,up)=>{
    const el=$(id); if(!el) return;
    el.addEventListener('pointerdown',e=>{ e.preventDefault(); down&&down(e); });
    if(up){ el.addEventListener('pointerup',up); el.addEventListener('pointercancel',up); el.addEventListener('pointerleave',up); }
  };
  btn('t-attack',()=>pressAttack(),()=>releaseAttack());
  btn('t-interact',()=>{ if(ui.dlg.active) ui.advanceDialogue(); else if(buildMode){ buildRot+=Math.PI/4; sound.click(); } else if(currentInteract) currentInteract.act(); });
  btn('t-jump',()=>{ jumpQueued=true; });
  btn('t-sprint',e=>{ sprintToggle=!sprintToggle; $('t-sprint').classList.toggle('on',sprintToggle); });
}

// ---------------- pause / death / flow ----------------
function pauseGame(){
  if(!started||dead||ui.cine.active) return;
  paused=true; exitLock();
  $('pause-screen').classList.remove('hidden');
  releaseAttack();
}
function resumeGame(){
  paused=false; $('pause-screen').classList.add('hidden');
  if(!isTouch) lockPointer();
}
function quitToMenu(){ saveGame(); location.reload(); }
function onPlayerDeath(){
  dead=true; releaseAttack(); exitLock();
  sound.explosion();
  const causes={ hunger:'Starvation claimed you. Eat berries, mangoes or cooked meat.', thirst:'Dehydration. Drink coconuts or river water (filter it!).' };
  $('death-cause').textContent = (G.stats.hunger<=1?causes.hunger: G.stats.thirst<=1?causes.thirst: `You were ${lastDamageCause}.`);
  $('death-screen').classList.remove('hidden');
  G.stats.health=0;
}
function toggleSound(){
  G.soundMuted=!G.soundMuted; sound.setMuted(G.soundMuted); ui.setMutedIcon(G.soundMuted);
  ui.toast(G.soundMuted?'🔇 Sound off':'🔊 Sound on');
}
function setQuality(q){
  G.settings.quality=q;
  const pr = q==='low'?1 : q==='medium'?Math.min(devicePixelRatio,1.5) : Math.min(devicePixelRatio,2);
  renderer.setPixelRatio(pr);
  configureShadows(lights.sun, q); // soft PCF shadows, resolution by quality
  renderer.shadowMap.enabled = true;
  postOn=!!composer&&q!=='low';
  if(ssaoPass) ssaoPass.enabled=(q==='high');
  if(composer){ composer.setPixelRatio(pr); ssaoHalfSize(); }
}

// ---------------- save / load ----------------
function serialize(){
  return {
    v:1, inventory:G.inventory, stats:G.stats, flags:G.flags, questIndex:G.questIndex,
    day:G.day, hour:G.hour, zone:G.zone,
    pos:{x:G.playerPos.x,y:G.playerPos.y,z:G.playerPos.z}, camYaw:G.camYaw, camPitch:G.camPitch,
    equipped:G.equipped, built:G.built, kills:G.kills, visited:G.visited, peaceful:G.peaceful,
    respawn:{x:respawnPos.x,z:respawnPos.z}, settings:G.settings, soundMuted:G.soundMuted, explored:[...G.explored],
    sarah:{found:!!G.flags.sarahFound, gone:!!G.sarahGone, hp:sarah.hp, x:sarah.pos.x,z:sarah.pos.z,zone:sarah.zone},
    guardian:{hp:guardian.hp,dead:guardian.dead,state:guardian.state},
    pylonsDown:G.pylonsDown||0,
    pylonOff:world.pylons.map(p=>!p.active),
    deadNodes:world.nodes.filter(n=>!n.available&&(n.respawn===0||n.special)).map(n=>n.id),
  };
}
function saveGame(){
  if(!started) return;
  try{ localStorage.setItem(SAVE_KEY,JSON.stringify(serialize())); }catch(e){}
}
function loadSaveData(){
  try{ const raw=localStorage.getItem(SAVE_KEY); return raw?JSON.parse(raw):null; }catch(e){ return null; }
}
function applySave(d){
  if(!d) return;
  G.inventory=Object.assign({},d.inventory||{});
  G.stats=Object.assign({health:100,hunger:80,thirst:75,energy:90,gatheredWood:0,gatheredStone:0},d.stats||{});
  G.flags=Object.assign({seals:0},d.flags||{});
  G.questIndex=clamp(d.questIndex||0,0,QUESTS.length-1);
  G.day=d.day||1; G.hour=(d.hour!==undefined?d.hour:8.4);
  G.kills=d.kills||0; G.visited=d.visited||{}; G.peaceful=!!d.peaceful;
  G.settings=Object.assign(G.settings,d.settings||{});
  G.soundMuted=!!d.soundMuted; sound.setMuted(G.soundMuted); ui.setMutedIcon(G.soundMuted);
  if(d.respawn) respawnPos.set(d.respawn.x,0,d.respawn.z);
  // built structures
  G.built=Array.isArray(d.built)?d.built:[];
  for(const b of G.built){
    try{ world.buildPlaced(b.id,new THREE.Vector3(b.x,b.y,b.z),b.ry||0); }catch(e){}
  }
  // world story state
  if(G.flags.towerRepaired) world.setTowerRepaired(true);
  if(G.flags.stormSurvived) world.setFissureOpen(true);
  for(let i=0;i<3;i++) if(G.flags['seal'+i]) world.setSeal(i,true);
  if(G.flags.caveCrystal) world.setMountainCrystal(true);
  if(G.flags.shrineCrystal&&world.shrineCrystal) world.shrineCrystal.visible=false;
  // underground state
  if(Array.isArray(d.pylonOff)) d.pylonOff.forEach((off,i)=>{ if(off) world.setPylonOff(i); });
  G.pylonsDown=d.pylonsDown||world.pylons.filter(p=>!p.active).length;
  if(d.guardian){
    guardian.hp=d.guardian.hp; 
    if(d.guardian.dead){ guardian.dead=true; guardian.state='dead'; guardian.hp=0; }
    else if(d.guardian.state==='fight'){ guardian.state='dormant'; /* re-wake on approach to avoid mid-fight restore jank */ }
  }
  // nodes
  if(Array.isArray(d.deadNodes)) for(const id of d.deadNodes){ const n=world.nodes.find(x=>x.id===id); if(n) n.available=false; }
  // sarah
  if(d.sarah){
    sarah.hp=d.sarah.hp||120;
    if(d.sarah.found&&!d.sarah.gone){ sarah.place(d.sarah.x,d.sarah.z,d.sarah.zone||'surface'); }
    else if(d.sarah.gone){ sarah.active=false; sarah.mesh.visible=false; G.sarahGone=true; }
  }
  G.explored=new Set(Array.isArray(d.explored)?d.explored:[]);
  // player
  const pos=d.pos||{x:58,z:98};
  placePlayerAt(pos.x,pos.z,d.zone||'surface');
  G.explored.add(Math.floor(pos.x/12)+','+Math.floor(pos.z/12));
  if(Math.abs(pos.y)>3&&d.zone==='surface') G.playerPos.y=groundHeight(pos.x,pos.z);
  G.camYaw=(d.camYaw!==undefined?d.camYaw:0.5); G.camPitch=(d.camPitch!==undefined?d.camPitch:0.34);
  G.equipped=d.equipped&&hasItem(d.equipped)?d.equipped:null;
  refreshHeldTool();
  setQuality(G.settings.quality||'medium');
  updateQuestTarget();
}

// ---------------- rain ----------------
let rainPoints, rainPos;
function buildRain(){
  const N=1400; rainPos=new Float32Array(N*3);
  for(let i=0;i<N;i++){ rainPos[i*3]=(Math.random()-0.5)*70; rainPos[i*3+1]=Math.random()*32; rainPos[i*3+2]=(Math.random()-0.5)*70; }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
  const mat=new THREE.PointsMaterial({color:0xbfe3ff,size:0.14,transparent:true,opacity:0.65});
  rainPoints=new THREE.Points(geo,mat); rainPoints.visible=false; rainPoints.frustumCulled=false;
  scene.add(rainPoints);
}
function updateRain(dt,intensity){
  if(!rainPoints) return;
  rainPoints.visible=intensity>0.03&&G.zone==='surface';
  if(!rainPoints.visible) return;
  rainPoints.material.opacity=0.25+intensity*0.5;
  rainPoints.position.set(G.playerPos.x,G.playerPos.y,G.playerPos.z);
  const n=Math.floor(1400*intensity);
  rainPoints.geometry.setDrawRange(0,n);
  const slant=G.weather==='storm'?6:2;
  for(let i=0;i<n;i++){
    rainPos[i*3+1]-=dt*26;
    rainPos[i*3]+=dt*slant;
    if(rainPos[i*3+1]<0){ rainPos[i*3+1]=30+Math.random()*4; rainPos[i*3]=(Math.random()-0.5)*70; rainPos[i*3+2]=(Math.random()-0.5)*70; }
    if(rainPos[i*3]>36) rainPos[i*3]-=72;
  }
  rainPoints.geometry.attributes.position.needsUpdate=true;
}

// ---------------- sky / sun / weather ----------------
const C=(h)=>new THREE.Color(h);
const PAL={
  dayTop:C(0x2e7cd6), dayBot:C(0xa9d6f2), setTop:C(0x3a4a8a), setBot:C(0xff9a4a),
  nightTop:C(0x040714), nightBot:C(0x0b1c2e), stormTop:C(0x3d4754), stormBot:C(0x6b7885),
};
let lightningFlash=0;
const _c1=new THREE.Color(),_c2=new THREE.Color();
function updateSky(dt,advance=true){
  if(advance&&started&&!paused){
    G.hour+=dt*24/DAY_LENGTH;
    if(G.hour>=24){ G.hour-=24; G.day++; ui.toast(`☀️ Day ${G.day} on the island.`); newDayProcessing(); }
  }
  const hour=G.hour;
  G.isNight=hour>=19||hour<5.2;
  const nightF=clamp((hour>=19?(hour-19)/2: hour<5.2?1-(5.2-hour)/2:0),0,1);
  // sun direction (points FROM scene TO sun)
  const dayProg=clamp((hour-6)/12,0,1);
  const sunDir=new THREE.Vector3(Math.cos(dayProg*Math.PI),Math.sin(dayProg*Math.PI),0.38).normalize();
  const nightProg=((hour+6)%24)/12;
  const moonDir=new THREE.Vector3(Math.cos(nightProg*Math.PI),Math.max(0.12,Math.sin(nightProg*Math.PI)),-0.3).normalize();
  const e=sunDir.y;
  const underground=G.zone==='underground'&&started;
  // palettes
  _c1.copy(PAL.nightTop).lerp(PAL.setTop,smoothstepJS(-0.15,0.16,e)).lerp(PAL.dayTop,smoothstepJS(0.16,0.55,e));
  _c2.copy(PAL.nightBot).lerp(PAL.setBot,smoothstepJS(-0.15,0.16,e)).lerp(PAL.dayBot,smoothstepJS(0.16,0.55,e));
  const stormF=G.weather==='storm'?0.85:G.weather==='rain'?0.4:0;
  _c1.lerp(PAL.stormTop,stormF*0.8); _c2.lerp(PAL.stormBot,stormF*0.7);
  if(underground){ _c1.set(0x030609); _c2.set(0x060b10); }
  sky.uniforms.uTop.value.copy(_c1); sky.uniforms.uBottom.value.copy(_c2);
  sky.uniforms.uSunDir.value.copy(sunDir); sky.uniforms.uMoonDir.value.copy(moonDir);
  sky.uniforms.uNight.value=underground?1:nightF;
  sky.uniforms.uStorm.value=stormF;
  sky.uniforms.uToScreen.value=postOn?0:1; // custom shaders self-convert only on the direct path
  sky.mesh.position.copy(camera.position);
  // lights
  const dayLight=clamp(e*2.4,0,1);
  if(underground){
    lights.sun.intensity=0.12; lights.hemi.color.set(0x8fb8c8); lights.hemi.intensity=0.42; lights.amb.color.set(0x445566); lights.amb.intensity=0.34;
    lights.fill.color.set(0x66aacc); lights.fill.intensity=0.10;
    lights.fill.position.set(G.playerPos.x,G.playerPos.y+40,G.playerPos.z); lights.fill.target.position.copy(G.playerPos); lights.fill.target.updateMatrixWorld();
    scene.fog.color.set(0x05080c); scene.fog.density=0.016;
    G.mistF=0; if(gradePass) gradePass.uniforms.uWarm.value=0;
  } else {
    const useMoon=e<-0.03;
    const ld=useMoon?moonDir:sunDir;
    lights.sun.position.copy(G.playerPos).addScaledVector(ld,140);
    // snap target to reduce shadow shimmer
    lights.sun.target.position.set(Math.round(G.playerPos.x/4)*4,G.playerPos.y,Math.round(G.playerPos.z/4)*4);
    lights.sun.target.updateMatrixWorld();
    if(useMoon){ lights.sun.color.set(0x9db8ff); lights.sun.intensity=0.32+lightningFlash*3; }
    else {
      lights.sun.color.copy(C(0xff9a3c)).lerp(C(0xfff2d8),smoothstepJS(0.05,0.5,e));
      lights.sun.intensity=(0.52+dayLight*2.0)*(1-stormF*0.72)+lightningFlash*2.5;
    }
    lights.hemi.color.copy(_c2).lerp(C(0xffffff),0.35);
    lights.hemi.groundColor.set(0x445c33);
    lights.hemi.intensity=0.36+dayLight*0.45-stormF*0.12+lightningFlash*0.8;
    lights.amb.color.copy(_c1); lights.amb.intensity=0.28;
    // bounce fill from the opposite sky/ocean
    lights.fill.position.copy(G.playerPos).addScaledVector(sunDir,-90); lights.fill.position.y+=35;
    lights.fill.target.position.copy(G.playerPos); lights.fill.target.updateMatrixWorld();
    lights.fill.color.copy(_c2).lerp(C(0xffffff),0.3);
    lights.fill.intensity=(0.10+dayLight*0.30)*(1-stormF*0.5);
    scene.fog.color.copy(_c2);
    let dens=0.0020+nightF*0.0012+stormF*0.006;
    if(G.region&&G.region.id==='dark') dens+=0.0014;
    scene.fog.density=dens;
    G.mistF=clamp(1-Math.abs(e-0.03)*7,0,1)*(G.weather==='clear'?0.85:0.45)+nightF*0.16;
    if(gradePass) gradePass.uniforms.uWarm.value=clamp(1-Math.abs(e)*2.4,0,1)*(1-stormF*0.7); // golden hour
  }
  { const envI=underground?0.04:Math.max(0.06,0.13+dayLight*0.32-stormF*0.05);
    for(const m of envMats) m.envMapIntensity=envI; }
  if(sunGlow){
    sunGlow.position.copy(camera.position).addScaledVector(sunDir,720);
    const so=underground?0:clamp(sunDir.y*1.8,0,1)*(G.weather==='storm'?0.06:G.weather==='rain'?0.22:0.5);
    sunGlow.material.opacity=so; sunGlow.visible=so>0.02;
  }
  if(world.oceanUniforms){
    world.oceanUniforms.uSunDir.value.copy(e>-0.03?sunDir:moonDir);
    world.oceanUniforms.uNight.value=underground?1:nightF;
    world.oceanUniforms.uStorm.value=stormF;
    if(world.oceanUniforms.uSkyCol) world.oceanUniforms.uSkyCol.value.copy(sky.uniforms.uBottom.value);
    if(world.oceanUniforms.uToScreen) world.oceanUniforms.uToScreen.value=postOn?0:1;
  }
  const hh=Math.floor(hour), mm=Math.floor((hour-hh)*60);
  G.clockText=`${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}`;
  G.sunDir=sunDir; G.moonDir=moonDir; G.nightF=nightF; G.stormF=stormF;
  return {sunDir,moonDir,nightF,stormF};
}
function smoothstepJS(a,b,x){ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); }
function updateWeather(dt){
  if(stormActive){
    stormTimer-=dt;
    lightningTimer-=dt;
    if(lightningTimer<=0){ lightningTimer=3+Math.random()*6; lightningFlash=1; sound.delayed(()=>sound.thunder(),300+Math.random()*700); }
    if(stormTimer<=0) endStorm();
    return;
  }
  G.weatherT-=dt;
  if(G.weatherT<=0){
    G.weatherT=70+Math.random()*90;
    if(G.weather==='clear'){ if(Math.random()<0.4) setWeather('rain'); }
    else if(G.weather==='rain'){ setWeather(Math.random()<0.75?'clear':'rain'); }
  }
  if(G.weather==='rain'&&Math.random()<dt*0.03){ lightningFlash=0.7; sound.thunder(); }
}

// ---------------- player movement ----------------
function updatePlayer(dt,t){
  const fwd=forwardXZ();
  const right=new THREE.Vector3(-fwd.z,0,fwd.x);
  let ix=0,iz=0;
  if(keys.has('KeyW')||keys.has('ArrowUp')) iz+=1;
  if(keys.has('KeyS')||keys.has('ArrowDown')) iz-=1;
  if(keys.has('KeyA')||keys.has('ArrowLeft')) ix-=1;
  if(keys.has('KeyD')||keys.has('ArrowRight')) ix+=1;
  ix+=touchVec.x; iz+=-touchVec.y;
  const wish=new THREE.Vector3().addScaledVector(fwd,iz).addScaledVector(right,ix);
  const moving=wish.lengthSq()>0.001;
  if(moving) wish.normalize();
  const sprinting=(keys.has('ShiftLeft')||keys.has('ShiftRight')||sprintToggle)&&G.stats.energy>2&&moving&&iz>0;
  let speed=5.3;
  if(sprinting) speed=8.3;
  if(playerState.swimming) speed=3.1;
  if(G.stats.energy<=1) speed*=0.55;
  if(bowDrawing) speed*=0.55;
  if(G.zone==='surface'){
    const sl=slopeAt(G.playerPos.x,G.playerPos.z,'surface');
    speed*=clamp(1.15-sl*0.4,0.5,1.12);
  }
  // raft mode
  if(G.raft&&G.raft.active){
    const rs=7.5;
    G.playerPos.addScaledVector(wish,rs*dt);
    const bobY=0.55+Math.sin(t*1.4+G.playerPos.x*0.05)*0.16+Math.sin(t*2.3)*0.06;
    G.playerPos.y=bobY;
    G.raft.group.position.set(G.playerPos.x,bobY-0.45,G.playerPos.z);
    if(moving) G.raft.group.rotation.y=Math.atan2(wish.x,wish.z);
    G.raft.group.rotation.z=Math.sin(t*1.2)*0.03;
    playerVel.set(0,0,0); playerState.swimming=false; playerState.onGround=false;
    const dc=Math.hypot(G.playerPos.x,G.playerPos.z);
    if(dc>215){ G.playerPos.x*=215/dc; G.playerPos.z*=215/dc; }
  } else {
    // re-board anchored raft by walking into it (handled in interact scan too)
    const accel=(playerState.onGround||playerState.swimming)?10:2.2;
    const tx=wish.x*speed, tz=wish.z*speed;
    playerVel.x=lerp(playerVel.x,tx,Math.min(1,dt*accel));
    playerVel.z=lerp(playerVel.z,tz,Math.min(1,dt*accel));
    if(jumpQueued&&(playerState.onGround||playerState.swimming)){
      playerVel.y=playerState.swimming?5.2:8.4;
      if(playerState.swimming) splashFx();
      else sound.jump();
    }
    G.playerPos.userZone=G.zone;
    const beforeY=G.playerPos.y;
    const actorOpts={ groundY:(x,z)=>groundHeightZone(x,z,G.zone), waterY: G.zone==='surface'?WATER_Y:-9999, onGround:playerState.onGround, swimming:playerState.swimming, landed:0 };
    stepActor(G.playerPos,playerVel,dt,actorOpts);
    playerState.swimming=actorOpts.swimming; playerState.onGround=actorOpts.onGround; playerState.landed=actorOpts.landed;
    const gy=groundHeightZone(G.playerPos.x,G.playerPos.z,G.zone);
    world.colliders.resolve(G.playerPos,0.55);
    const gy2=groundHeightZone(G.playerPos.x,G.playerPos.z,G.zone);
    if(playerState.onGround) G.playerPos.y=Math.max(G.playerPos.y,gy2);
    if(playerState.landed>17){ const dmg=(playerState.landed-17)*2.4; G.stats.health-=dmg; ui.damageFlash(0.8); sound.land(); lastDamageCause='a fall'; if(G.stats.health<=0)onPlayerDeath(); }
    if(playerState.landed>6&&playerState.onGround) sound.land();
    playerState.landed=0;
    // bounds
    if(G.zone==='surface'){
      const dc=Math.hypot(G.playerPos.x,G.playerPos.z);
      if(dc>212){ G.playerPos.x*=212/dc; G.playerPos.z*=212/dc; }
    } else {
      const dc=Math.hypot(G.playerPos.x,G.playerPos.z);
      if(dc>54){ G.playerPos.x*=54/dc; G.playerPos.z*=54/dc; }
      if(G.playerPos.y<UNDERGROUND_Y-3) G.playerPos.y=UNDERGROUND_Y;
    }
    if(playerState.swimming&&!G._wasSwimming){ splashFx(); }
    G._wasSwimming=playerState.swimming;
  }
  jumpQueued=false;
  // avatar sync + facing
  alex.position.copy(G.playerPos);
  const hSpeed=Math.hypot(playerVel.x,playerVel.z);
  let faceYaw=alex.rotation.y;
  if(bowDrawing||attackAnimT>0){
    const aim=aimDirection(); faceYaw=Math.atan2(aim.x,aim.z);
  } else if(G.raft&&G.raft.active&&moving){
    faceYaw=Math.atan2(wish.x,wish.z);
  } else if(hSpeed>0.6){
    faceYaw=Math.atan2(playerVel.x,playerVel.z);
  }
  let dy=faceYaw-alex.rotation.y;
  while(dy>Math.PI)dy-=Math.PI*2; while(dy<-Math.PI)dy+=Math.PI*2;
  alex.rotation.y+=dy*Math.min(1,dt*10);
  G.yaw=alex.rotation.y;
  G.forward.copy(new THREE.Vector3(Math.sin(alex.rotation.y),0,Math.cos(alex.rotation.y)));
  attackAnimT=Math.max(0,attackAnimT-dt);
  const atkOpt=attackAnimT>0?attackAnimT/0.28:0;
  animateHuman(alex,clamp(hSpeed/5.5,0,1),dt,{attackT:atkOpt,aim:bowDrawing,swim:playerState.swimming});
  if(torchFlame){ const s=1+Math.sin(t*13)*0.18; torchFlame.scale.set(0.55*s,0.85*s,1); if(torchLight)torchLight.intensity=18+Math.sin(t*17)*5; }
  // bow charge
  if(bowDrawing){ bowCharge=clamp(bowCharge+dt/0.9,0,1); ui.setToolTip(`🏹 ${Math.round(bowCharge*100)}% — release to loose`); }
  else if(attackHeld&&G.equipped&&G.equipped!=='bow'){ /* repeat handled below */ }
  // survival activity energy handled in tick via sprinting flag stored:
  G._sprinting=sprinting&&moving;
  G._moving=moving;
  G._swimmingNow=playerState.swimming;
  return {sprinting,moving};
}
let _splashLast=0;
function splashFx(){ const now=performance.now(); if(now-_splashLast<400)return; _splashLast=now; sound.splash(); }
function updateCamera(dt,t,cineActive){
  if(cineActive){
    // slow cinematic sweep: ocean → shipwreck → Alex on the beach
    const k=cineT;
    const a=lerp(2.6,0.7,Math.min(1,k/14));
    const target=new THREE.Vector3(64,2,106);
    const pos=new THREE.Vector3(target.x+Math.sin(a)*38, lerp(10,6,Math.min(1,k/14)), target.z+Math.cos(a)*38);
    camera.position.lerp(pos,Math.min(1,dt*2));
    const lookA=new THREE.Vector3().lerpVectors(target,alex.position.clone().add(new THREE.Vector3(0,1.6,0)),smoothstepJS(0.3,1,Math.min(1,k/16)));
    camera.lookAt(lookA);
    return;
  }
  const dist=bowDrawing?4.2:(isTouch?6.2:7.0);
  // keep camera out of underground walls/ceiling
  let effDist=dist;
  const cp=Math.cos(G.camPitch), sp=Math.sin(G.camPitch);
  let desired=new THREE.Vector3(
    G.playerPos.x+Math.sin(G.camYaw)*cp*effDist,
    G.playerPos.y+1.7+sp*effDist,
    G.playerPos.z+Math.cos(G.camYaw)*cp*effDist);
  // terrain clip
  const camGround=groundHeightZone(desired.x,desired.z,G.zone);
  if(desired.y<camGround+0.7) desired.y=camGround+0.7;
  if(G.zone==='underground'){
    const dc=Math.hypot(desired.x,desired.z);
    if(dc>52){ desired.x*=52/dc; desired.z*=52/dc; }
    desired.y=Math.min(desired.y,UNDERGROUND_Y+26);
  }
  const snap=dt*16;
  camera.position.lerp(desired,Math.min(1,snap));
  const lookTarget=G.playerPos.clone().add(new THREE.Vector3(0,1.75,0));
  // slight aim assist: look along camera forward when aiming rifle/bow
  camera.lookAt(lookTarget);
  sky.mesh.position.copy(camera.position);
}
let cineT=0;

// ---------------- survival ----------------
function survivalTick(dt){
  const s=G.stats;
  const sprint=G._sprinting, moving=G._moving;
  s.hunger-=dt*(100/(DAY_LENGTH*1.15))*(sprint?1.9:moving?1.25:1);
  s.thirst-=dt*(100/(DAY_LENGTH*0.85))*(sprint?1.8:moving?1.2:1);
  let eDrain=0.055+(moving?0.13:0)+(sprint?0.55:0)+(G._swimmingNow?0.25:0);
  s.energy-=dt*eDrain;
  if(!moving&&!sprint&&G.nearCampfire) s.energy+=dt*1.1;
  if(s.energy<0)s.energy=0; if(s.hunger<0)s.hunger=0; if(s.thirst<0)s.thirst=0;
  if(s.hunger<=0||s.thirst<=0){
    s.health-=dt*1.35;
    lastDamageCause=s.thirst<=0?'dehydration':'starvation';
    if(s.health<=0){ s.health=0; onPlayerDeath(); }
  } else if(s.hunger>55&&s.thirst>55&&s.health>0){
    s.health=Math.min(100,s.health+dt*0.55);
  }
  if(s.health<25&&Math.random()<dt*0.8) sound.heartbeat();
}

// ---------------- proximity triggers ----------------
function proximityTick(){
  stationCheck();
  G.explored.add(Math.floor(G.playerPos.x/12)+','+Math.floor(G.playerPos.z/12)); // fog-of-war cells for the live maps
  const r=regionAt(G.playerPos.x,G.playerPos.z,G.zone);
  if(r&&G.region!==r){
    const first=!G.visited[r.id];
    G.visited[r.id]=true; G.region=r;
    if(first&&G.zone==='surface'){ ui.toast(`📍 ${r.name} — ${r.diff}`); sound.quest(); }
  }
  if(G.zone==='surface'){
    if(!G.flags.militaryFound&&dist2d(G.playerPos,world.militaryPos)<24){ G.flags.militaryFound=true; ui.toast('🎖️ Abandoned military camp found!'); checkQuests(); }
    if(!G.flags.sarahFound&&!G.flags._researchHint&&dist2d(G.playerPos,world.researchPos)<22){ G.flags._researchHint=true; ui.toast('🔬 Research station… Sarah’s signal is close. Press E to talk to her.'); }
    if(!G.flags._wreckHint&&dist2d(G.playerPos,world.shipwreckPos)<16){ G.flags._wreckHint=true; ui.toast('🚢 The Aurora’s wreck — search the crates, salvage metal.'); }
  } else if(G.zone==='underground'){
    if(!guardian.dead&&guardian.state==='dormant'&&dist2d(G.playerPos,guardian.pos)<15){
      wakeGuardian(G.flags.truthHeard);
    }
    updateBossBar();
  }
  // traps
  for(const p of world.placed){
    if(p.id!=='trap'||p.zone!==G.zone) continue;
    for(const c of creatures){
      if(c.dead||c.zone!==G.zone) continue;
      if(dist2d(c.pos,p.pos)<1.7){ hitCreature(c,30,p.pos); sound.mine(); ui.toast('⚔️ Spike trap shredded a creature!'); }
    }
  }
}

// ---------------- ambience audio ----------------
function ambienceTick(){
  if(!sound.ctx) return;
  if(G.zone==='underground'){
    sound.setLoop('ocean',0); sound.setLoop('wind',0.03); sound.setLoop('rain',0); sound.setLoop('fire',0);
    return;
  }
  const dCenter=Math.hypot(G.playerPos.x,G.playerPos.z);
  const coast=clamp(1.15-Math.abs(dCenter-172)/85,0.04,0.8);
  sound.setLoop('ocean',coast*(G.weather==='storm'?1.2:1));
  const h=groundHeight(G.playerPos.x,G.playerPos.z);
  sound.setLoop('wind',0.08+(h>18?0.3:0)+(G.weather==='storm'?0.55:G.weather==='rain'?0.25:0.08));
  sound.setLoop('rain',G.weather==='storm'?0.75:G.weather==='rain'?0.5:0);
  let fireV=0;
  for(const p of world.placed) if(p.id==='campfire'&&p.zone===G.zone){ const d=dist2d(p.pos,G.playerPos); fireV=Math.max(fireV,clamp(1-d/14,0,1)*0.55); }
  sound.setLoop('fire',fireV);
  if(!G.isNight&&Math.random()<0.5) sound.animalCall();
  if(G.isNight&&Math.random()<0.3){ sound.tone(4200,0.05,'sine',0.015); sound.delayed(()=>sound.tone(4300,0.05,'sine',0.012),180); }
}

// ---------------- main loop ----------------
let lastTime=performance.now()/1000, menuAngle=0, weatherAmbientT=0;
const creatureCtx={ time:0, playerPos:G.playerPos, playerAlive:true, playerZone:'surface', isNight:false, region:'beach', colliders:world.colliders, damagePlayer:(n,s)=>damagePlayer(n,s) };
function loop(){
  requestAnimationFrame(loop);
  const now=performance.now()/1000;
  let dt=Math.min(0.05,now-lastTime); lastTime=now;
  const t=now;
  // spark particles
  for(let i=sparkPool.length-1;i>=0;i--){ const s=sparkPool[i]; s.t+=dt; s.m.scale.setScalar(1+s.t*7); s.m.material.opacity=Math.max(0,1-s.t*3.2); if(s.t>0.32){ scene.remove(s.m); sparkPool.splice(i,1);} }
  if(!started){
    // menu panorama camera
    menuAngle+=dt*0.035;
    camera.position.set(Math.sin(menuAngle)*150,52,Math.cos(menuAngle)*150);
    camera.lookAt(0,8,-10);
    G.hour=9.2;
    updateSky(dt,false);
    birds.update(dt,t,false);
    world.update(dt,{playerPos:camera.position,sunDir:G.sunDir,storm:false,mist:G.mistF||0});
    renderFrame();
    return;
  }
  const frozen=paused||ui.panelOpen||ui.dlg.active||ui.cine.active||dead||!$('ending-screen').classList.contains('hidden');
  // build placement ghost follows
  if(buildMode&&buildGhost&&!frozen){
    const p=buildCandidatePos();
    buildGhost.position.set(p.x,p.y+(GHOST_SIZE[buildMode.id]?.[1]||2)/2,p.z);
    buildGhost.rotation.y=buildRot;
    buildGhost.material.color.set(buildValidAt(p)?0x33ff88:0xff4444);
  }
  if(ui.cine.active) cineT+=dt; else cineT=0;
  updateSky(frozen?0:dt,true);
  if(!frozen){
    updateWeather(dt);
    const mv=updatePlayer(dt,t);
    survivalTick(dt);
    // repeated melee while held
    attackTimer-=dt;
    if(attackHeld&&G.equipped!=='bow'&&attackTimer<=0){
      if(G.equipped==='rifle'){ tryMelee(); attackTimer=0.95; }
      else if(G.equipped!=='raftKit'){ tryMelee(); attackTimer=G.equipped==='machete'?0.38:G.equipped==='spear'?0.52:G.equipped==='handAxe'?0.48:0.42; }
    }
    iframes-=dt; lightningFlash=Math.max(0,lightningFlash-dt*3.2);
    // creatures
    creatureCtx.time=t; creatureCtx.playerAlive=!dead; creatureCtx.playerZone=G.zone;
    creatureCtx.isNight=G.isNight; creatureCtx.region=G.region?G.region.id:'beach'; creatureCtx.peaceful=G.peaceful;
    creatureCtx.playerYaw=alex.rotation.y;
    creatureCtx.nearestEnemy=nearestHostile;
    creatureCtx.sarahShoot=sarahShootAt;
    for(let i=creatures.length-1;i>=0;i--){
      const c=creatures[i];
      if(G.peaceful&&!c.dead){ /* endings calm wildlife — still wander */ }
      c.pos.userZone=c.zone;
      c.update(dt,creatureCtx);
      if(c.dead){ c.deadTimer=(c.deadTimer||0)+dt; if(c.deadTimer>14){ scene.remove(c.mesh); creatures.splice(i,1); } }
    }
    if(sarah.active) separation(sarah.pos,creatures.filter(c=>!c.dead&&c.zone===sarah.zone).map(c=>c.pos),0.8);
    sarah.update(dt,creatureCtx);
    guardian.update(dt,creatureCtx);
    if(guardian.state==='fight'&&!guardian.dead) updateBossBar();
    projectiles.update(dt,(x,z)=>groundHeightZone(x,z,G.zone),projectileHitTest);
    birds.update(dt,t,G.isNight||G.zone==='underground');
    riverFish.update(t);
    // timers
    proxTimer-=dt; if(proxTimer<=0){ proxTimer=0.25; proximityTick(); }
    interactTimer-=dt;
    if(interactTimer<=0){
      interactTimer=0.12;
      currentInteract=frozen?null:findInteract();
      ui.setInteract(currentInteract?currentInteract.label:null);
      if(G.raft&&G.raft.active) ui.setToolTip('🛶 Sailing — steer with steer keys · E to step off');
      else if(G.raft&&G.raft.anchored&&dist2d(G.raft.group.position,G.playerPos)<3.4&&!currentInteract) ui.setToolTip('🛶 Press E to sail again');
      else if(!bowDrawing) ui.setToolTip('');
    }
    questTimer-=dt; if(questTimer<=0){ questTimer=1; checkQuests(); }
    audioTimer-=dt; if(audioTimer<=0){ audioTimer=0.45; ambienceTick(); }
    saveTimer-=dt; if(saveTimer<=0){ saveTimer=45; saveGame(); }
    if(buildMode) stationCheck();
  }
  const rainI=G.weather==='storm'?1:G.weather==='rain'?0.55:0;
  updateRain(frozen?0:dt,rainI);
  updateCamera(dt,t,ui.cine.active);
  world.update(frozen?dt*0.25:dt,{playerPos:G.playerPos,sunDir:G.sunDir,storm:G.weather==='storm',mist:G.mistF||0});
  // HUD
  ui.updateHUD(G);
  ui.drawCompass(G);
  miniTimer-=dt;
  if(miniTimer<=0){
    miniTimer=0.15;
    // refresh markers (campfires + nearby hostiles + Sarah)
    const base=[];
    for(const p of world.placed) if(p.zone===G.zone&&(p.id==='campfire'||p.id==='shelter')) base.push({x:p.pos.x,z:p.pos.z,color:p.id==='campfire'?'#ff9540':'#4be1ff',r:4});
    if(sarah.active&&sarah.zone===G.zone) base.push({x:sarah.pos.x,z:sarah.pos.z,color:'#4be1ff',r:4});
    for(const c of creatures) if(!c.dead&&c.zone===G.zone&&c.cfg.aggro>0&&dist2d(c.pos,G.playerPos)<55) base.push({x:c.pos.x,z:c.pos.z,color:'#ff5544',r:3.5});
    G.mapEntities=creatures.filter(c=>!c.dead).map(c=>({x:c.pos.x,z:c.pos.z,hostile:c.cfg.aggro>0,under:c.zone==='underground'}));
    G.markers=base;
    ui.drawMinimap(G);
  }
  // underwater tint
  $('water-overlay').style.opacity=(G.zone==='surface'&&playerState.swimming)?1:0;
  renderFrame();
}
function nearestHostile(fromPos,maxD){
  if(G.peaceful) return null;
  let best=null,bd=maxD;
  for(const c of creatures){ if(c.dead||c.zone!==G.zone)continue; const d=fromPos.distanceTo(c.pos); if(d<bd&&(c.cfg.aggro>0||c.state==='attack')){bd=d;best=c;} }
  if(G.zone==='underground'&&guardian.state==='fight'&&!guardian.dead){ const d=fromPos.distanceTo(guardian.pos); if(d<bd){bd=d;best='guardian';} }
  return best;
}
function sarahShootAt(fromPos,enemy){
  const target=enemy==='guardian'?guardian.pos.clone().add(new THREE.Vector3(0,5,0)):enemy.pos.clone().add(new THREE.Vector3(0,1.2,0));
  const dir=target.sub(fromPos).normalize();
  const origin=fromPos.clone();
  projectiles.spawn(origin,dir,30,'arrow',(p,hit)=>{
    if(!hit) return; sound.arrowHit();
    if(hit==='guardian'){ if(!bossShieldUp()) hitGuardian(16); else sparkAt(guardian.pos.clone().add(new THREE.Vector3(0,5,0)),0x55ddff); }
    else if(hit instanceof Creature) hitCreature(hit,16,sarah.pos);
  },16);
  sound.bow();
}

// ---------------- start / menu flow ----------------
function startGame(withSave){
  sound.init();
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  started=true; G.started=true;
  if(isTouch) $('touch-controls').classList.remove('hidden');
  if(withSave&&withSave.data){
    applySave(withSave.data);
    ui.toast(`↻ Welcome back, Alex. Day ${G.day}.`);
    if(!isTouch) hintClickToLook();
  } else {
    placePlayerAt(58,98,'surface',-2.35);
    alex.rotation.y=0.78; // face SE toward the wreck & ocean
    updateQuestTarget();
    ui.showCinematic(INTRO,()=>{ hintClickToLook(); checkQuests(); });
  }
  setQuality(G.settings.quality);
  saveGame();
}
function init(){
  buildRain();
  populateIsland();
  placePlayerAt(58,98,'surface',-2.35);
  alex.rotation.y=0.78; // face SE toward the wreck & ocean
  sarah.mesh.position.copy(world.sarahSpot);
  setQuality(G.settings.quality);
  updateQuestTarget();
  bindTouch();
  const saved=loadSaveData();
  if(saved&&(saved.day>1||saved.questIndex>0||Object.keys(saved.inventory||{}).length)) $('btn-continue').classList.remove('hidden');
  $('btn-new').addEventListener('click',()=>{ try{localStorage.removeItem(SAVE_KEY);}catch(e){} sound.init(); startGame(null); });
  $('btn-continue').addEventListener('click',()=>{ const d=loadSaveData(); sound.init(); startGame({data:d}); });
  $('btn-how').addEventListener('click',()=>{
    const h=$('menu-how');
    if(h.classList.contains('hidden')){ h.innerHTML=ui.howHTML(); h.classList.remove('hidden'); }
    else h.classList.add('hidden');
    sound.click();
  });
  $('btn-settings-menu').addEventListener('click',()=>ui.openPanel('settings'));
  addEventListener('pointerdown',()=>sound.init(),{once:false});
  scene.traverse(o=>{ if(o.isMesh&&o.material&&o.material.isMeshStandardMaterial){ o.material.envMapIntensity=0.3; envMats.add(o.material); } });
  addEventListener('resize',()=>{
    camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight);
    if(composer){ composer.setSize(innerWidth,innerHeight); ssaoHalfSize(); }
  });
  loop();
}
init();



