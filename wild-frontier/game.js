/* ============================================================================
   WILD FRONTIER: ZOMBIE APOCALYPSE — playable prototype
   Three.js r160 (vendored locally so the campaign runs fully offline)
   ========================================================================== */
import * as THREE from './vendor/three.module.min.js';
import * as GFX from './src/gfx.js';
import { buildHunter as buildHunterRig, buildZombie as buildZombieRig, buildViewWeapon, setCharacterShadows } from './src/characters.js';

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;

/* ========================== DATA ========================== */
const WEAPONS = [
  { id: 'pistol',  name: 'Revolver',      icon: '🔫', dmg: 28,  rate: 300,  mag: 8,  reload: 950,  range: 70,  spread: .018, pellets: 1, auto: false, price: 0,    upPrice: 400,  desc: 'Reliable sidearm',      recoil: .018, sfx: 'pistol' },
  { id: 'rifle',   name: 'Assault Rifle', icon: '🎯', dmg: 19,  rate: 105,  mag: 30, reload: 1450, range: 85,  spread: .032, pellets: 1, auto: true,  price: 800,  upPrice: 700,  desc: 'Full-auto workhorse',   recoil: .009, sfx: 'rifle' },
  { id: 'shotgun', name: 'Shotgun',       icon: '💥', dmg: 13,  rate: 780,  mag: 6,  reload: 1850, range: 34,  spread: .085, pellets: 8, auto: false, price: 1200, upPrice: 900,  desc: 'Devastating up close',  recoil: .05,  sfx: 'shotgun' },
  { id: 'sniper',  name: 'Sniper Rifle',  icon: '🔭', dmg: 130, rate: 1250, mag: 5,  reload: 2100, range: 150, spread: .002, pellets: 1, auto: false, price: 2000, upPrice: 1200, desc: 'One shot, one kill',    recoil: .06,  sfx: 'sniper' },
  { id: 'mg',      name: 'Machine Gun',   icon: '⚙️', dmg: 15,  rate: 72,   mag: 60, reload: 2700, range: 85,  spread: .048, pellets: 1, auto: true,  price: 3000, upPrice: 1500, desc: 'Suppression fire',      recoil: .012, sfx: 'mg' },
  { id: 'melee',   name: 'Machete',       icon: '🗡️', dmg: 45,  rate: 520,  mag: Infinity, reload: 0, range: 2.6, spread: 0, pellets: 1, auto: false, price: 400, upPrice: 500, desc: 'Silent & deadly',     recoil: 0,    sfx: 'melee' },
];

const ZTYPES = {
  normal:    { name: 'Normal',    hp: 60,  speed: 2.2, dmg: 10, scale: 1,    radius: .7,  color: 0x556b34, skin: 0x7b9a58, coins: 20 },
  fast:      { name: 'Fast',      hp: 40,  speed: 4.5, dmg: 8,  scale: .9,   radius: .65, color: 0x7a5f24, skin: 0x9aa860, coins: 30 },
  heavy:     { name: 'Heavy',     hp: 190, speed: 1.6, dmg: 25, scale: 1.35, radius: .95, color: 0x43434f, skin: 0x6a7a5a, coins: 60 },
  armored:   { name: 'Armored',   hp: 160, speed: 2.0, dmg: 18, scale: 1.15, radius: .85, color: 0x5e5e6a, skin: 0x82946a, coins: 80 },
  exploding: { name: 'Exploding', hp: 50,  speed: 3.2, dmg: 40, scale: 1,    radius: .7,  color: 0x8f2c1e, skin: 0xa85a3a, coins: 50 },
  mutated:   { name: 'Mutated',   hp: 130, speed: 3.0, dmg: 20, scale: 1.2,  radius: .85, color: 0x5c2a5c, skin: 0x8a5a8a, coins: 70 },
  boss:      { name: 'FINAL BOSS',hp: 2500, speed: 2.1, dmg: 35, scale: 2.7, radius: 2.2, color: 0x2a0f0f, skin: 0x8a2a24, coins: 1000 },
};

const ENVS = [
  { key: 'city',       name: 'Abandoned City',    fog: 0x1a1d24, sky: 0x0d0f14, ground: 0x2a2a2c, prop: 0x3a3a42, accent: 0xffaa33 },
  { key: 'forest',     name: 'Dark Forest',       fog: 0x0f1a12, sky: 0x08120c, ground: 0x1e2e1a, prop: 0x2a3a2a, accent: 0x88aa55 },
  { key: 'military',   name: 'Military Base',     fog: 0x1a1c18, sky: 0x101210, ground: 0x33331e, prop: 0x4a4a3a, accent: 0xffdd44 },
  { key: 'lab',        name: 'Underground Lab',   fog: 0x101820, sky: 0x0a0e14, ground: 0x1a222a, prop: 0x2a3a4a, accent: 0x44ddff },
  { key: 'hospital',   name: 'Abandoned Hospital',fog: 0x1c1a1a, sky: 0x121010, ground: 0x2e2a2a, prop: 0x5a4a4a, accent: 0xff6666 },
  { key: 'industrial', name: 'Industrial Zone',   fog: 0x1e1810, sky: 0x141008, ground: 0x2e2418, prop: 0x4a3a2a, accent: 0xff8833 },
];

const ACHIEVEMENTS = [
  { id: 'first',    name: 'First Blood',   desc: 'Kill 10 zombies',            check: s => s.kills >= 10 },
  { id: 'hunter',   name: 'Zombie Hunter', desc: 'Kill 100 zombies',           check: s => s.kills >= 100 },
  { id: 'slayer',   name: 'Slayer',        desc: 'Kill 500 zombies',           check: s => s.kills >= 500 },
  { id: 'boss',     name: 'Boss Slayer',   desc: 'Defeat the Final Boss',      check: s => s.bossKills >= 1 },
  { id: 'rich',     name: 'War Chest',     desc: 'Hold 5,000 coins',           check: s => s.coins >= 5000 },
  { id: 'survivor', name: 'Survivor',      desc: 'Complete 10 missions',       check: s => s.completed >= 10 },
  { id: 'arsenal',  name: 'Arsenal',       desc: 'Own every weapon',           check: s => s.weapons.length >= WEAPONS.length },
  { id: 'campaign', name: 'Frontier Legend', desc: 'Finish the 20-level campaign', check: s => s.completed >= 20 },
];

function envIndexFor(n) {
  if (n <= 4) return 0;
  if (n <= 7) return 1;
  if (n <= 10) return 2;
  if (n <= 13) return 3;
  if (n <= 16) return 4;
  if (n <= 19) return 5;
  return 2; // L20 — military base boss arena
}
function levelConfig(n) {
  const tier = n <= 5 ? 0 : n <= 10 ? 1 : n <= 15 ? 2 : 3;
  const waves = n === 20 ? 3 : 3 + tier + (n >= 16 ? 1 : 0);
  const count = Math.min(5 + tier * 4 + Math.floor(n / 2), 24);
  const pool = ['normal'];
  if (n >= 3) pool.push('fast');
  if (n >= 7) pool.push('exploding');
  if (n >= 11) pool.push('heavy', 'armored');
  if (n >= 13) pool.push('mutated');
  if (n >= 16) pool.push('fast', 'heavy', 'mutated');
  const ei = envIndexFor(n);
  return {
    n, tier, waves, count, pool, env: ENVS[ei], envIndex: ei, boss: n === 20,
    reward: 250 + n * 120,
    objective: n === 20 ? 'DEFEAT THE FINAL BOSS' : `Survive ${waves} waves`,
    difficultyLabel: n <= 5 ? 'Beginner' : n <= 10 ? 'Intermediate' : n <= 15 ? 'Advanced' : n <= 19 ? 'Extreme' : 'FINAL BOSS',
  };
}

/* ========================== SAVE ========================== */
const SAVE_KEY = 'wildFrontierSaveV2';
function defaultSave() {
  return {
    coins: 12450, gems: 360, level: 24, xp: 45, unlockedLevel: 1, completed: 0,
    kills: 0, bossKills: 0, weapons: ['pistol', 'melee'], upgrades: {},
    inventory: ['Medkit ×2', 'Bandage ×3', 'Armor Vest'],
    settings: { graphics: (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ? 'Medium' : 'High', music: 55, sfx: 85, amb: 60, camDist: 4.5, diff: 'Normal', invert: false, autoRes: true },
    achievements: [], name: 'Hunter',
  };
}
function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!raw) return defaultSave();
    const base = defaultSave();
    const merged = Object.assign(base, raw);
    merged.settings = Object.assign(base.settings, raw.settings || {});
    return merged;
  } catch { return defaultSave(); }
}
let save = loadSave();
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {}
  const el = $('saveInfo');
  if (el) el.textContent = `Saved · ${save.completed}/20 missions · ${save.kills} kills`;
}
function checkAchievements() {
  let changed = false;
  for (const a of ACHIEVEMENTS) {
    if (!save.achievements.includes(a.id) && a.check(save)) {
      save.achievements.push(a.id); changed = true; toast(`🏆 Achievement: ${a.name}`);
    }
  }
  if (changed) persist();
}

/* ========================== AUDIO ========================== */
const Sound = {
  ctx: null, master: null, musicGain: null, sfxGain: null, ambGain: null,
  noiseBuf: null, musicTimer: null, ambSrc: null, boss: false, ready: false,
  init() {
    if (this.ready) return;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    this.ctx = new C();
    this.master = this.ctx.createGain(); this.master.gain.value = .95; this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain(); this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.connect(this.master);
    this.ambGain = this.ctx.createGain(); this.ambGain.connect(this.master);
    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    this.ready = true;
    this.applyVolumes();
  },
  applyVolumes() {
    if (!this.ready) return;
    const s = save.settings;
    this.musicGain.gain.value = (s.music / 100) * .5;
    this.sfxGain.gain.value = (s.sfx / 100);
    this.ambGain.gain.value = (s.amb / 100) * .45;
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  tone(freq, dur, type = 'square', vol = .2, slideTo = 0) {
    if (!this.ready) return;
    const a = this.ctx, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo), a.currentTime + dur);
    g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + dur);
    o.connect(g).connect(this.sfxGain); o.start(); o.stop(a.currentTime + dur + .02);
  },
  noise(dur, vol = .3, freq = 1200, q = 1, type = 'lowpass', dest) {
    if (!this.ready) return;
    const a = this.ctx, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.value = vol; g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + dur);
    src.connect(f).connect(g).connect(dest || this.sfxGain);
    src.start(); src.stop(a.currentTime + dur + .02);
  },
  shot(kind) {
    if (!this.ready) return;
    if (kind === 'shotgun') { this.noise(.3, .5, 700, .7); this.tone(85, .22, 'sawtooth', .22, 40); }
    else if (kind === 'sniper') { this.noise(.45, .5, 900, .6); this.tone(120, .3, 'square', .2, 45); }
    else if (kind === 'mg') { this.noise(.09, .32, 1600, .8); this.tone(150, .07, 'square', .14, 70); }
    else if (kind === 'rifle') { this.noise(.11, .3, 1800, 1); this.tone(170, .08, 'square', .15, 80); }
    else if (kind === 'melee') { this.noise(.12, .18, 2600, 2, 'bandpass'); }
    else { this.noise(.13, .3, 1400, .9); this.tone(200, .09, 'square', .16, 90); }
  },
  zombieGroan() { this.tone(rnd(70, 120), .5, 'sawtooth', .09, rnd(40, 80)); },
  hurt() { this.noise(.25, .3, 500, .8); this.tone(140, .25, 'sawtooth', .18, 60); },
  explosion() { this.noise(.7, .55, 400, .6); this.tone(55, .6, 'sawtooth', .3, 25); },
  reload() { this.tone(320, .06, 'square', .12); setTimeout(() => this.tone(520, .06, 'square', .12), 160); },
  pickup() { this.tone(720, .09, 'sine', .18); setTimeout(() => this.tone(1080, .12, 'sine', .16), 90); },
  click() { this.tone(760, .04, 'sine', .08); },
  hitMarker() { this.tone(1250, .05, 'sine', .12); },
  footstep(sprint) { this.noise(sprint ? .1 : .13, sprint ? .1 : .06, sprint ? 900 : 520, 1.2, 'bandpass'); },
  rainLoop(on) {
    if (!this.ready) return;
    if (on && !this.rainSrc) {
      const a = this.ctx, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      src.buffer = this.noiseBuf; src.loop = true;
      f.type = 'highpass'; f.frequency.value = 1800;
      g.gain.value = .22;
      src.connect(f).connect(g).connect(this.ambGain);
      src.start(); this.rainSrc = src; this.rainGain = g;
    } else if (!on && this.rainSrc) {
      try { this.rainSrc.stop(); } catch {}
      this.rainSrc = null;
    }
  },
  startAmbience() {
    if (!this.ready || this.ambSrc) return;
    const a = this.ctx, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = this.noiseBuf; src.loop = true;
    f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = .5;
    g.gain.value = .5;
    src.connect(f).connect(g).connect(this.ambGain);
    src.start(); this.ambSrc = src;
    // occasional distant wolf / wind swell
    this.ambTimer = setInterval(() => {
      if (!this.ready || state !== 'playing' && state !== 'mp') return;
      this.noise(rnd(1.2, 2.4), .12, rnd(300, 700), .4, 'lowpass', this.ambGain);
    }, 5200);
  },
  stopAmbience() { if (this.ambSrc) { try { this.ambSrc.stop(); } catch {} this.ambSrc = null; } if (this.ambTimer) { clearInterval(this.ambTimer); this.ambTimer = null; } },
  startMusic(boss) {
    this.boss = !!boss;
    this.stopMusic();
    const beat = boss ? 380 : 620;
    this.musicTimer = setInterval(() => {
      if (!this.ready || save.settings.music <= 0) return;
      const root = boss ? 41 : 55;
      this.tone(root + rnd(-2, 2), .55, 'triangle', .5, root * .6);
      this.noise(.35, .05, boss ? 180 : 120, .9, 'lowpass', this.musicGain);
      if (boss) this.tone(root * 2, .18, 'sawtooth', .12, root);
    }, beat);
  },
  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; } },
};

/* ========================== RENDERER ========================== */
const canvas = $('gameCanvas');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
} catch (err) {
  const msg = document.createElement('div');
  msg.style.cssText = 'position:fixed;inset:0;z-index:999;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;background:#08080a;color:#f5c518;font:600 16px/1.6 system-ui';
  msg.innerHTML = 'WILD FRONTIER needs WebGL.<br><span style="color:#bbb;font-weight:400">Enable hardware acceleration / update your browser, then reload.</span>';
  document.body.appendChild(msg);
  throw err;
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, .08, 420);
scene.add(camera);
const clock = new THREE.Clock();
let postfx = null, vfx = null, haze = null, debris = null, culler = null;

const QUALITY = {
  //                 pixel ratio  shadows  shadowMap  GTAO   bloom  SMAA   particles  haze  normalStr
  Low:    { pr: .7,  shadows: false, shadowSize: 512,  gtao: false, bloom: false, smaa: false, parts: 220,  haze: 0,  lights: 2, fogFar: 70,  normal: .35 },
  Medium: { pr: 1,   shadows: false, shadowSize: 512,  gtao: false, bloom: true,  smaa: false, parts: 480,  haze: 8,  lights: 3, fogFar: 90,  normal: .6  },
  High:   { pr: 1.3, shadows: true,  shadowSize: 1024, gtao: false, bloom: true,  smaa: false, parts: 800,  haze: 16, lights: 4, fogFar: 110, normal: 1   },
  Ultra:  { pr: 1.75,shadows: true,  shadowSize: 2048, gtao: true,  bloom: true,  smaa: true,  parts: 1400, haze: 28, lights: 5, fogFar: 135, normal: 1.2 },
};
let dynScale = 1;
function quality() { return QUALITY[save.settings.graphics] || QUALITY.High; }
function applyQuality() {
  const q = quality();
  renderer.setPixelRatio(clamp(Math.min(devicePixelRatio, 2) * q.pr * dynScale, .5, 2.5));
  renderer.shadowMap.enabled = q.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (scene.fog) scene.fog.far = q.fogFar;
  if (moon) {
    moon.castShadow = q.shadows;
    moon.shadow.mapSize.set(q.shadowSize, q.shadowSize);
    if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
  }
  GFX.setNormalStrength(q.normal);
  setCharacterShadows(q.shadows);
  if (postfx) {
    postfx.setQuality({
      bloom: q.bloom, gtao: q.gtao, smaa: q.smaa,
      bloomStrength: q.smaa ? .7 : .58,
      bloomRadius: .55, bloomThreshold: .8,
    });
  }
  if (vfx) vfx.setBudget(q.parts);
  if (haze) haze.setCount(q.haze);
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  if (postfx) postfx.setSize(w, h);
}
addEventListener('resize', resize);

const ambient = new THREE.AmbientLight(0x404055, .7);
scene.add(ambient);
const hemi = new THREE.HemisphereLight(0x9fb4dd, 0x1c2016, .55);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xbfd4ff, 1.15);
moon.position.set(36, 52, -26);
moon.castShadow = true;
moon.shadow.camera.left = -60; moon.shadow.camera.right = 60;
moon.shadow.camera.top = 60; moon.shadow.camera.bottom = -60;
moon.shadow.camera.far = 160; moon.shadow.bias = -0.0006;
scene.add(moon);
scene.add(moon.target);

// HDR post chain (bloom + optional GTAO/SMAA) and GPU particle systems
postfx = new GFX.PostFX(renderer, scene, camera, { bloom: true, gtao: false, smaa: false });
vfx = new GFX.Vfx(scene, quality().parts);
debris = new GFX.Debris(scene, 90);

/* ========================== WORLD ========================== */
let world = null, obstacles = [], fireLights = [], heli = null;
const matCache = new Map();
// Materials are PBR: albedo + normal + roughness maps, metalness, IBL from scene.environment.
// Pass a recipe name ('concrete', 'brick', 'rust', 'metal', 'wood', 'tile', 'plaster',
// 'asphalt', 'dirt', 'grass') for a textured surface, or a hex colour for a tinted one.
function mat(kindOrColor, opts = {}) {
  if (typeof kindOrColor === 'string') {
    return GFX.material(kindOrColor, opts);
  }
  const k = kindOrColor + JSON.stringify(opts);
  if (!matCache.has(k)) {
    const m = new THREE.MeshStandardMaterial(Object.assign({
      color: kindOrColor, roughness: .9, metalness: .04, envMapIntensity: .8,
    }, opts));
    // give flat-shaded props micro detail so they are not perfectly smooth
    const detail = GFX.texSet('concrete');
    if (detail && !opts.noDetail) {
      const nm = detail.normalMap.clone();
      nm.needsUpdate = true;
      nm.repeat.set(opts.detailRepeat || 3, opts.detailRepeat || 3);
      m.normalMap = nm;
      m.normalScale = new THREE.Vector2(.55, .55);
      m.roughnessMap = detail.roughnessMap.clone();
      m.roughnessMap.needsUpdate = true;
      m.roughnessMap.repeat.set(opts.detailRepeat || 3, opts.detailRepeat || 3);
    }
    matCache.set(k, m);
  }
  return matCache.get(k);
}
function addBox(x, y, z, w, h, d, color, opts = {}) {
  const material = color && color.isMaterial ? color : mat(color, opts.mat || {});
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = quality().shadows; m.receiveShadow = quality().shadows;
  if (opts.rotY) m.rotation.y = opts.rotY;
  world.add(m);
  if (opts.obstacle !== false) obstacles.push({ x, z, r: Math.max(w, d) * .5 });
  return m;
}
function disposeGroup(g) {
  g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
}

function buildWorld(env) {
  if (world) { scene.remove(world); disposeGroup(world); }
  world = new THREE.Group();
  obstacles = []; fireLights = []; heli = null; barrels = [];
  scene.add(world);
  scene.background = new THREE.Color(env.sky);
  scene.fog = new THREE.Fog(env.fog, 14, quality().fogFar);
  scene.fog.color.setHex(env.fog);

  // ---- IBL: procedural sky supplies both the backdrop and the environment map
  try {
    const sky = GFX.buildSky(renderer, env, 1 - ((level?.n ?? 1) % 4) / 4);
    scene.background = sky.background;
    if (sky.environment) scene.environment = sky.environment;
  } catch (err) {
    console.warn('sky/IBL unavailable:', err.message);
    scene.background = new THREE.Color(env.sky);
  }

  const groundKind = env.key === 'forest' ? 'dirt' : env.key === 'lab' ? 'tile' : env.key === 'hospital' ? 'concrete' : 'asphalt';
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180, 1, 1), mat(groundKind, { repeat: [30, 30] }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = quality().shadows;
  world.add(ground);

  // wet sheen on the street for city / industrial night scenes
  if (env.key === 'city' || env.key === 'industrial') {
    const wet = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshStandardMaterial({
      color: 0x0a0d12, roughness: .18, metalness: .55, transparent: true, opacity: .38,
      envMapIntensity: 1.6, depthWrite: false,
    }));
    wet.rotation.x = -Math.PI / 2; wet.position.y = .012; world.add(wet);
  }

  // road / floor markings
  if (env.key === 'city' || env.key === 'industrial') {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(16, 180), new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 1 }));
    road.rotation.x = -Math.PI / 2; road.position.y = .01; world.add(road);
    for (let i = -8; i < 9; i++) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(.5, 4), new THREE.MeshBasicMaterial({ color: 0x6a6a55 }));
      dash.rotation.x = -Math.PI / 2; dash.position.set(0, .02, i * 9); world.add(dash);
    }
  }

  // ---- instanced scatter: hundreds of props for a handful of draw calls
  const instanced = (geometry, material, items, castShadow) => {
    const inst = new THREE.InstancedMesh(geometry, material, items.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), e = new THREE.Euler();
    items.forEach((it, i) => {
      e.set(it.rx || 0, it.rot || 0, it.rz || 0);
      q.setFromEuler(e);
      if (it.sx !== undefined || it.sy !== undefined || it.sz !== undefined) sv.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
      else sv.setScalar(it.scale || 1);
      pv.set(it.x, it.y ?? 0, it.z);
      m4.compose(pv, q, sv);
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = !!castShadow && quality().shadows;
    inst.receiveShadow = quality().shadows;
    world.add(inst);
    return inst;
  };

  const propColor = env.prop;
  const structureKind = { city: 'brick', forest: 'wood', military: 'concrete', lab: 'tile', hospital: 'plaster', industrial: 'rust' }[env.key] || 'concrete';
  // repeat bucket keeps material count low while keeping texel density sane
  const surfaceMat = (kind, colorHex, sx, sy) => {
    const rep = clamp(Math.round((sx + sy) / 8), 1, 6);
    return mat(kind, { repeat: [rep, rep], color: colorHex });
  };
  if (env.key === 'forest') {
    const trunks = [], tops = [];
    for (let i = 0; i < 90; i++) {
      const x = rnd(-72, 72), z = rnd(-72, 72);
      if (Math.hypot(x, z - 8) < 9) continue;
      const s = rnd(.8, 1.35);
      trunks.push({ x, y: 2.25 * s, z, scale: s, rot: rnd(0, TAU) });
      tops.push({ x, y: 6.2 * s, z, scale: s * rnd(.85, 1.2), rot: rnd(0, TAU) });
      obstacles.push({ x, z, r: .9 });
    }
    const branches = trunks.map(t => ({ x: t.x, y: 3.1 * t.scale, z: t.z, scale: t.scale, rot: rnd(0, TAU), rx: rnd(-.5, .5), rz: rnd(-.5, .5) }));
    const canopy2 = tops.map(t => ({ x: t.x + rnd(-.8, .8), y: t.y + rnd(-.7, .7), z: t.z + rnd(-.8, .8), scale: t.scale * rnd(.5, .8), rot: rnd(0, TAU) }));
    instanced(new THREE.CylinderGeometry(.16, .3, 4.5, 8), mat('wood', { color: 0x6a5236, repeat: [1, 2] }), trunks, true);
    instanced(new THREE.CylinderGeometry(.05, .09, 2.2, 5), mat('wood', { color: 0x5c4630, repeat: [1, 1] }), branches, false);
    instanced(new THREE.IcosahedronGeometry(2.1, 1), mat('grass', { color: 0x2f4a2c, repeat: [2, 2] }), tops, true);
    instanced(new THREE.IcosahedronGeometry(1.5, 1), mat('grass', { color: 0x3d5c34, repeat: [2, 2] }), canopy2, true);
  } else {
    // ---- buildings with facades: windows, ledges, AC units, parapets, damage
    const winItems = [], litItems = [], ledgeItems = [], acItems = [], tankItems = [], poleItems = [], antennaItems = [];
    const count = env.key === 'hospital' ? 12 : 24;
    for (let i = 0; i < count; i++) {
      const w = rnd(5, 11), h = rnd(7, 20), d = rnd(5, 11);
      const x = rnd(-66, 66), z = rnd(-66, 66);
      if (Math.abs(x) < 12 && Math.abs(z) < 12) continue;
      const shell = surfaceMat(structureKind, 0xd2d0cc, w, h);
      addBox(x, h / 2, z, w, h, d, shell);

      // ground-floor storefront band (darker, inset)
      addBox(x, 1.5, z, w * 1.005, 2.6, d * 1.005, mat('tile', { color: 0x23232a, repeat: [3, 1] }), { obstacle: false });
      // cornice + parapet
      addBox(x, h + .12, z, w * 1.06, .24, d * 1.06, surfaceMat('concrete', 0xb8b4ac, w, 1), { obstacle: false });
      const par = .35;
      addBox(x, h + .45, z + d / 2, w * 1.03, .7, .18, surfaceMat('concrete', 0xa8a49c, w, 1), { obstacle: false });
      addBox(x, h + .45, z - d / 2, w * 1.03, .7, .18, surfaceMat('concrete', 0xa8a49c, w, 1), { obstacle: false });
      addBox(x + w / 2, h + .45, z, .18, .7, d * 1.03, surfaceMat('concrete', 0xa8a49c, d, 1), { obstacle: false });
      addBox(x - w / 2, h + .45, z, .18, .7, d * 1.03, surfaceMat('concrete', 0xa8a49c, d, 1), { obstacle: false });

      // rooftop clutter
      if (Math.random() < .55) {
        addBox(x + rnd(-w * .25, w * .25), h + 1.0, z + rnd(-d * .25, d * .25), 1.1, .8, 1.1,
          mat('metal', { color: 0x7e8388, metalness: .8, roughness: .4, repeat: [1, 1] }), { obstacle: false });
        acItems.push({ x: x + rnd(-w * .3, w * .3), y: h + 1.0, z: z + rnd(-d * .3, d * .3), rot: rnd(0, TAU), scale: rnd(.6, 1.1) });
      }
      if (Math.random() < .35) tankItems.push({ x: x + rnd(-w * .3, w * .3), y: h + 1.6, z: z + rnd(-d * .3, d * .3), scale: rnd(.8, 1.3) });
      if (Math.random() < .5) antennaItems.push({ x: x + rnd(-w * .3, w * .3), y: h + 2.2, z: z + rnd(-d * .3, d * .3), scale: rnd(.8, 1.6) });

      // facade windows, two rows of faces, with occasional lit ones
      const floors = Math.max(1, Math.floor((h - 3) / 3.2));
      const colsZ = Math.max(1, Math.floor(w / 2.4));
      const colsX = Math.max(1, Math.floor(d / 2.4));
      for (let f = 0; f < floors; f++) {
        const wy = 3.2 + f * 3.2;
        if (wy > h - 1) break;
        for (let c = 0; c < colsZ; c++) {
          const wx = x - w / 2 + (w / colsZ) * (c + .5);
          for (const sgn of [1, -1]) {
            const wz = z + sgn * (d / 2 + .04);
            const item = { x: wx, y: wy, z: wz, rot: sgn > 0 ? 0 : Math.PI, scale: 1 };
            (Math.random() < .22 ? litItems : winItems).push(item);
          }
        }
        for (let c = 0; c < colsX; c++) {
          const wz = z - d / 2 + (d / colsX) * (c + .5);
          for (const sgn of [1, -1]) {
            const wx = x + sgn * (w / 2 + .04);
            const item = { x: wx, y: wy, z: wz, rot: sgn > 0 ? Math.PI / 2 : -Math.PI / 2, scale: 1 };
            (Math.random() < .22 ? litItems : winItems).push(item);
          }
        }
        // floor ledge
        ledgeItems.push({ x, y: wy - 1.5, z: z + d / 2 + .07, sx: w * .98, sy: .12, sz: .22 });
        ledgeItems.push({ x, y: wy - 1.5, z: z - d / 2 - .07, sx: w * .98, sy: .12, sz: .22 });
        ledgeItems.push({ x: x + w / 2 + .07, y: wy - 1.5, z, sx: .22, sy: .12, sz: d * .98 });
        ledgeItems.push({ x: x - w / 2 - .07, y: wy - 1.5, z, sx: .22, sy: .12, sz: d * .98 });
      }

      // collapsed slab + rubble at the base
      if (Math.random() < .5) {
        const slab = addBox(x + rnd(-w * .3, w * .3), h + .3, z + rnd(-d * .3, d * .3), w * .55, .3, d * .55,
          surfaceMat(structureKind, 0xb0aca4, w, d), { obstacle: false });
        slab.rotation.z = rnd(-.35, .35);
        slab.rotation.x = rnd(-.25, .25);
      }
      if (Math.random() < .6) {
        const rub = new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(.7, 1.6), 0), surfaceMat('concrete', 0x8e8a82, 3, 3));
        rub.position.set(x + rnd(-w, w) * .7, rnd(.2, .5), z + rnd(-d, d) * .7);
        rub.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
        rub.castShadow = quality().shadows; rub.receiveShadow = quality().shadows;
        world.add(rub);
      }
    }

    // instanced facade elements (a few draw calls for thousands of details)
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b1218, roughness: .08, metalness: .35, envMapIntensity: 1.8 });
    const litMat = new THREE.MeshStandardMaterial({ color: 0xffcf8a, emissive: 0xffb457, emissiveIntensity: 2.4, roughness: .5 });
    if (winItems.length) instanced(new THREE.PlaneGeometry(.95, 1.55), glassMat, winItems, false);
    if (litItems.length) instanced(new THREE.PlaneGeometry(.95, 1.55), litMat, litItems, false);
    if (ledgeItems.length) instanced(new THREE.BoxGeometry(1, 1, 1), surfaceMat('concrete', 0xb4b0a8, 6, 2), ledgeItems, true);
    if (acItems.length) instanced(new THREE.BoxGeometry(1.2, .9, 1.2), mat('metal', { color: 0x767b80, metalness: .8, roughness: .45, repeat: [1, 1] }), acItems, false);
    if (tankItems.length) instanced(new THREE.CylinderGeometry(.7, .7, 1.6, 12), mat('rust', { color: 0x7a6a55, repeat: [2, 2] }), tankItems, false);
    if (antennaItems.length) instanced(new THREE.CylinderGeometry(.035, .05, 3.2, 5), mat('metal', { color: 0x9aa0a8, metalness: .9, roughness: .3, repeat: [1, 1] }), antennaItems, false);
  }

  // ---- street furniture: sidewalks, lamps, poles + wires, bins, barricades
  if (env.key !== 'forest' && env.key !== 'lab') {
    const sidewalkMat = surfaceMat('concrete', 0x8a8880, 40, 4);
    for (const sgn of [1, -1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(5, .28, 170), sidewalkMat);
      walk.position.set(sgn * 10.5, .14, 0);
      walk.receiveShadow = quality().shadows;
      world.add(walk);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(.4, .35, 170), surfaceMat('concrete', 0x9a988f, 40, 1));
      curb.position.set(sgn * 8.2, .17, 0);
      world.add(curb);
    }
    const lampPoles = [], lampHeads = [], binItems = [], bagItems = [];
    for (let i = -4; i <= 4; i++) {
      for (const sgn of [1, -1]) {
        const z = i * 19, x = sgn * 8.8;
        lampPoles.push({ x, y: 2.6, z, scale: 1 });
        lampHeads.push({ x, y: 5.1, z: z + (sgn > 0 ? -.45 : .45), scale: 1 });
        if (Math.random() < .5) binItems.push({ x: sgn * 9.6, y: .45, z: z + rnd(-3, 3), rot: rnd(0, TAU) });
      }
    }
    instanced(new THREE.CylinderGeometry(.09, .14, 5.2, 8), mat('metal', { color: 0x4d5157, metalness: .85, roughness: .4, repeat: [1, 2] }), lampPoles, true);
    instanced(new THREE.BoxGeometry(.9, .16, .5), new THREE.MeshStandardMaterial({ color: 0x2a2a2e, emissive: 0xffd9a0, emissiveIntensity: 2.6, roughness: .4 }), lampHeads, false);
    if (binItems.length) instanced(new THREE.CylinderGeometry(.32, .28, .9, 10), mat('metal', { color: 0x59605a, metalness: .7, roughness: .5, repeat: [1, 1] }), binItems, true);

    // sandbag barricades at the chokepoints
    const barricadeSpots = [[0, 26], [0, -26], [16, 0], [-16, 0]];
    for (const [bx, bz] of barricadeSpots) {
      for (let row = 0; row < 2; row++) {
        for (let i = -2; i <= 2; i++) {
          bagItems.push({
            x: bx + i * .62 + (row % 2 ? .3 : 0), y: .18 + row * .3, z: bz + rnd(-.1, .1),
            sx: .62, sy: .34, sz: .42, rot: rnd(-.15, .15), rz: rnd(-.05, .05),
          });
        }
      }
      obstacles.push({ x: bx, z: bz, r: 1.8 });
    }
    instanced(new THREE.SphereGeometry(.5, 8, 6), mat('dirt', { color: 0x8a7a5c, repeat: [1, 1] }), bagItems, true);

    // utility poles with sagging wires
    const wireMat = new THREE.LineBasicMaterial({ color: 0x14161a, transparent: true, opacity: .85 });
    const poleX = -13, poleZs = [];
    for (let i = -3; i <= 3; i++) {
      const z = i * 26;
      poleZs.push(z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.14, .19, 8.5, 7), mat('wood', { color: 0x4a3a2a, repeat: [1, 3] }));
      pole.position.set(poleX, 4.25, z);
      pole.castShadow = quality().shadows;
      world.add(pole);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(1.9, .12, .12), mat('wood', { color: 0x3f3224, repeat: [1, 1] }));
      cross.position.set(poleX, 7.6, z);
      world.add(cross);
      obstacles.push({ x: poleX, z, r: .45 });
    }
    for (let i = 0; i < poleZs.length - 1; i++) {
      for (const off of [-.7, .7]) {
        const pts = [];
        for (let t = 0; t <= 8; t++) {
          const f = t / 8;
          const z = poleZs[i] + (poleZs[i + 1] - poleZs[i]) * f;
          const sag = Math.sin(f * Math.PI) * 1.1;
          pts.push(new THREE.Vector3(poleX + off, 7.5 - sag, z));
        }
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat);
        world.add(line);
      }
    }
  }

  // military crates / lab pillars / hospital beds / industrial containers
  const extra = env.key === 'forest' ? 6 : 12;
  for (let i = 0; i < extra; i++) {
    const x = rnd(-60, 60), z = rnd(-60, 60);
    if (Math.hypot(x, z - 8) < 8) continue;
    if (env.key === 'military') {
      addBox(x, .6, z, 2.2, 1.2, 2.2, mat('wood', { color: 0x8a7a5a, repeat: [2, 2] }), { rotY: rnd(0, TAU) });
      addBox(x + rnd(-2, 2), .45, z + rnd(-2, 2), 1.2, .9, 1.2, mat('metal', { color: 0x6a6a52, repeat: [2, 2] }), { rotY: rnd(0, TAU) });
    } else if (env.key === 'lab') {
      addBox(x, 2, z, 1.4, 4, 1.4, mat('metal', { color: 0x5d7285, metalness: .8, roughness: .35, repeat: [2, 4] }));
    } else if (env.key === 'hospital') {
      addBox(x, .5, z, .9, 1, 2.1, mat('metal', { color: 0xb0b4ba, metalness: .7, roughness: .4, repeat: [1, 2] }), { obstacle: false });
      addBox(x, .8, z, .9, .12, 2.1, mat('tile', { color: 0xd8dce0, repeat: [1, 2] }), { obstacle: false });
    } else if (env.key === 'industrial') {
      addBox(x, 1.2, z, 3.2, 2.4, 1.6, mat('rust', { color: [0xc07a50, 0x6a8a9a, 0x9a9a60][i % 3], repeat: [2, 2] }), { rotY: rnd(0, TAU) });
    } else {
      addBox(x, .5, z, 1.2, 1, 1.2, mat('concrete', { color: 0x9a9a90, repeat: [1, 1] }), { rotY: rnd(0, TAU) });
    }
  }

  // scrub grass / rubble scatter
  if (quality().parts > 0) {
    const tufts = [], rocks = [];
    const tuftCount = env.key === 'forest' ? 260 : 150;
    const rockCount = env.key === 'lab' ? 0 : 90;
    for (let i = 0; i < tuftCount; i++) {
      const x = rnd(-74, 74), z = rnd(-74, 74);
      if (Math.hypot(x, z - 8) < 6) continue;
      tufts.push({ x, y: .18, z, scale: rnd(.5, 1.3), rot: rnd(0, TAU) });
    }
    for (let i = 0; i < rockCount; i++) {
      const x = rnd(-74, 74), z = rnd(-74, 74);
      if (Math.hypot(x, z - 8) < 7) continue;
      rocks.push({ x, y: rnd(.05, .18), z, scale: rnd(.25, .8), rot: rnd(0, TAU), rx: rnd(0, 1), rz: rnd(0, 1) });
    }
    if (tufts.length) instanced(new THREE.ConeGeometry(.16, .55, 4), mat('grass', { color: 0x51703a, repeat: [1, 1] }), tufts, false);
    if (rocks.length) {
      const rockGeo = new THREE.IcosahedronGeometry(.62, 1);
      const rp = rockGeo.attributes.position;
      for (let i = 0; i < rp.count; i++) {
        const n = .78 + Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1) * .5;
        rp.setXYZ(i, rp.getX(i) * n, rp.getY(i) * n * .85, rp.getZ(i) * n);
      }
      rockGeo.computeVertexNormals();
      instanced(rockGeo, mat('concrete', { color: 0x6e6a62, repeat: [1, 1] }), rocks, false);
    }
  }

  // wrecked cars — wheels, glass, lights, broken panels
  const glassMatCar = new THREE.MeshStandardMaterial({ color: 0x0d1418, roughness: .1, metalness: .3, envMapIntensity: 1.6 });
  const tarmacMat = mat('metal', { color: 0x15161a, metalness: .3, roughness: .85, repeat: [1, 1] });
  for (let i = 0; i < 8; i++) {
    const x = rnd(-58, 58), z = rnd(-58, 58);
    if (Math.hypot(x, z - 8) < 9) continue;
    const g = new THREE.Group();
    const paint = mat('metal', { color: [0x8a3a3a, 0x466a8a, 0x6a6a4a, 0x7a6a3a][i % 4], metalness: .85, roughness: .34, repeat: [3, 2] });
    // lower body + rounded hood/boot
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.1, .62, 1.85), paint);
    body.position.y = .62; body.castShadow = quality().shadows; g.add(body);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(.92, .92, 1.05, 12, 1, false, 0, Math.PI), paint);
    hood.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    hood.position.set(1.55, .68, 0); hood.scale.set(1, .95, .5); g.add(hood);
    const boot = hood.clone(); boot.position.x = -1.6; g.add(boot);
    // cabin with slanted glass
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, .62, 1.66), paint);
    cabin.position.set(-.1, 1.2, 0); cabin.castShadow = quality().shadows; g.add(cabin);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.7, .06, 1.56), paint);
    roof.position.set(-.1, 1.52, 0); g.add(roof);
    for (const sgn of [1, -1]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .5), glassMatCar);
      side.position.set(-.1, 1.28, sgn * .84);
      side.rotation.y = sgn > 0 ? 0 : Math.PI;
      g.add(side);
    }
    const wind = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .52), glassMatCar);
    wind.position.set(.88, 1.26, 0); wind.rotation.set(0, Math.PI / 2, .32); g.add(wind);
    const rear = wind.clone(); rear.position.x = -1.06; rear.rotation.set(0, Math.PI / 2, -.28); g.add(rear);
    // wheels
    for (const wx of [1.35, -1.4]) {
      for (const sgn of [1, -1]) {
        const tyre = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .28, 14), tarmacMat);
        tyre.rotation.x = Math.PI / 2;
        tyre.position.set(wx, .42, sgn * .92);
        tyre.castShadow = quality().shadows; g.add(tyre);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .3, 10), mat('metal', { color: 0x9a9a92, metalness: .9, roughness: .35, repeat: [1, 1] }));
        rim.rotation.x = Math.PI / 2; rim.position.copy(tyre.position); g.add(rim);
      }
    }
    // lights
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffe3a0, emissiveIntensity: Math.random() < .4 ? 2.4 : .2, roughness: .3 });
    for (const sgn of [1, -1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), headMat);
      lamp.position.set(2.02, .72, sgn * .6); g.add(lamp);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(.06, .16, .3), new THREE.MeshStandardMaterial({ color: 0x6a1010, emissive: 0x550000, emissiveIntensity: .6 }));
      tail.position.set(-2.05, .78, sgn * .6); g.add(tail);
    }
    // damage: missing panel / open door
    if (Math.random() < .5) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(.06, .6, 1.1), paint);
      door.position.set(.4, .9, 1.15); door.rotation.y = rnd(.5, 1.2); door.rotation.z = rnd(-.3, .2);
      g.add(door);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rnd(0, TAU);
    if (Math.random() < .3) g.rotation.z = rnd(-.08, .08);
    world.add(g);
    obstacles.push({ x, z, r: 2.3 });
  }

  // burning barrels (limited dynamic lights)
  const fireCount = Math.min(quality().lights, 5);
  for (let i = 0; i < fireCount; i++) {
    const x = rnd(-52, 52), z = rnd(-52, 52);
    if (Math.hypot(x, z - 8) < 8) continue;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 1.1, 8), mat('rust', { color: 0x8a5a3a, repeat: [2, 1] }));
    barrel.position.set(x, .55, z); world.add(barrel);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.5, 1.5, 6), new THREE.MeshBasicMaterial({ color: 0xff7a22 }));
    flame.position.set(x, 1.7, z); world.add(flame);
    const light = new THREE.PointLight(0xff6a22, 2.2, 16, 2);
    light.position.set(x, 2, z); world.add(light);
    fireLights.push({ light, flame, base: 2.2, x, z });
    obstacles.push({ x, z, r: .7 });
    barrels.push({ mesh: barrel, flame, light, x, z, hp: 60, dead: false });
  }

  // boundary
  const wallMat = mat('concrete', { color: 0x6a6a70, repeat: [12, 1] });
  [[0, -79, 162, 2], [0, 79, 162, 2], [-79, 0, 2, 162], [79, 0, 2, 162]].forEach(([x, z, w, d]) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 5, d), wallMat);
    wall.position.set(x, 2.5, z); world.add(wall);
  });

  // helicopter on patrol
  heli = new THREE.Group();
  const hb = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.3, 1.5), mat(0x14141a));
  heli.add(hb);
  const rotor = new THREE.Mesh(new THREE.BoxGeometry(8.5, .07, .4), new THREE.MeshBasicMaterial({ color: 0x0e0e12 }));
  rotor.position.y = .85; heli.add(rotor);
  heli.userData.rotor = rotor;
  const spot = new THREE.SpotLight(0xfff0dd, 3, 90, .28, .5, 1.4);
  spot.position.set(0, 0, 0); spot.target.position.set(14, -24, 6);
  heli.add(spot); heli.add(spot.target);
  heli.position.set(44, 26, -40);
  world.add(heli);

  // volumetric haze + additive light shafts around fires (cinematic fog)
  if (haze) haze.dispose();
  haze = new GFX.VolumetricHaze(scene, quality().haze, new THREE.Color(env.fog).lerp(new THREE.Color(env.accent), .25), GFX.makeHazeTexture());
  for (const f of fireLights) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 9, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: .055, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    );
    cone.position.set(f.x, 4.6, f.z);
    world.add(cone);
  }

  // distance culling registry for decorative props
  culler = new GFX.DistanceCuller();
  for (const child of world.children) {
    if (child.geometry && child.material && !child.isLight) {
      // keep big structures always visible; cull small decor past the fog
      const box = new THREE.Box3().setFromObject(child);
      const size = box.getSize(new THREE.Vector3()).length();
      if (size < 12) culler.add(child, 95);
    }
  }

  applyQuality();
}

/* ========================== ATMOSPHERE ========================== */
let rain = null, rainData = null, dayPhase = 0;
function setupWeather(env, missionNo) {
  if (rain) { scene.remove(rain); rain.geometry.dispose(); rain.material.dispose(); rain = null; rainData = null; }
  dayPhase = (missionNo % 4) / 4;             // 0 = dusk, .75 = deep night
  // rain for wet environments
  const wet = ['city', 'hospital', 'industrial'].includes(env.key);
  if (wet) {
    const count = quality().parts === 6 ? 400 : 900;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rnd(-40, 40);
      pos[i * 3 + 1] = rnd(0, 30);
      pos[i * 3 + 2] = rnd(-40, 40);
      vel[i] = rnd(14, 26);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xaaccee, size: .09, transparent: true, opacity: .55, depthWrite: false });
    rain = new THREE.Points(geo, mat);
    rain.frustumCulled = false;
    scene.add(rain);
    rainData = { pos, vel, count };
  }
  Sound.rainLoop(!!rain);
  updateAtmosphere();
}
function updateAtmosphere() {
  const night = 1 - dayPhase;                       // 1 = darkest
  const intensity = .55 + .75 * night;
  moon.intensity = intensity;
  moon.color.setHSL(.6, .25, .55 + .2 * (1 - night));
  ambient.intensity = .5 + .45 * (1 - night);
  ambient.color.setHSL(.62, .18, .22 + .16 * (1 - night));
  hemi.intensity = .28 + .35 * (1 - night);
}
function updateAtmosphereFrame(dt) {
  if (!rain || !rainData) return;
  const { pos, vel, count } = rainData;
  const cx = camera.position.x, cz = camera.position.z;
  for (let i = 0; i < count; i++) {
    pos[i * 3 + 1] -= vel[i] * dt;
    pos[i * 3] += 2.6 * dt;
    if (pos[i * 3 + 1] < 0) {
      pos[i * 3 + 1] = 26;
      pos[i * 3] = cx + rnd(-38, 38);
      pos[i * 3 + 2] = cz + rnd(-38, 38);
    }
  }
  rain.geometry.attributes.position.needsUpdate = true;
}

/* ========================== CHARACTERS ========================== */
function buildHunter(coatColor, accent) {
  return buildHunterRig({ coat: coatColor, leather: accent });
}
function buildZombieMesh(type) {
  const t = ZTYPES[type];
  return buildZombieRig(type, 1, { skin: t.skin, cloth: t.color });
}

/* ========================== VIEWMODEL (FPS gun) ========================== */
const viewmodel = new THREE.Group();
camera.add(viewmodel);
viewmodel.position.set(.26, -.22, -.5);
const muzzleLight = new THREE.PointLight(0xffcc66, 0, 9, 2);
muzzleLight.position.set(.3, -.14, -1.1);
camera.add(muzzleLight);
viewmodel.userData.muzzle = muzzleLight;
let vmKey = null;
function buildViewGun(w) {
  viewmodel.clear();
  viewmodel.add(buildViewWeapon(w.id));
  vmKey = w.id;
}

/* ========================== STATE ========================== */
let state = 'loading';           // loading | menu | playing | paused | mp | over | complete
let level = null;
let player = null;
const P = {
  pos: new THREE.Vector3(0, 0, 10), yaw: Math.PI, pitch: 0, velY: 0, onGround: true,
  crouch: false, sprint: false, aim: false, hp: 100, armor: 50, lives: 3,
  invuln: 0, coins: 0, kills: 0,
};
let camMode = 'TPS';
let playerShadow = null;
let wIdx = 0, ammo = {}, reloading = false, reloadEnd = 0, lastShot = 0, recoil = 0, shootHeld = false, pressShot = false, mouseLook = false;
let zombies = [], pickups = [], particles = [], boss = null, bossPhase = 1;
let barrels = [];
let wave = 0, toSpawn = 0, spawnAcc = 0, waveActive = false;
let keys = {}, joy = { x: 0, y: 0 };
let menuZombies = [];
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpDir = new THREE.Vector3();

WEAPONS.forEach(w => ammo[w.id] = w.mag);

function playerWeapon() { return WEAPONS[wIdx]; }
function playerDamage(w) { return w.dmg * (save.upgrades[w.id] ? 1.25 : 1); }

/* ========================== UI PLUMBING ========================== */
const SCREENS = ['loadingScreen', 'mainMenu', 'levelScreen', 'weaponsScreen', 'inventoryScreen', 'mapScreen',
  'achieveScreen', 'multiScreen', 'mpLobbyScreen', 'settingsScreen', 'pauseScreen', 'gameOverScreen',
  'completeScreen', 'victoryScreen'];
function showScreen(id) {
  for (const s of SCREENS) { const el = $(s); if (el) el.classList.toggle('hidden', s !== id); }
}
function setHud(on) { $('hud').classList.toggle('hidden', !on); }
function toast(msg, ms = 1800) {
  const el = $('toast'); if (!el) return;
  el.textContent = msg; el.style.opacity = 1;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.style.opacity = 0, ms);
}

/* ========================== HUD ========================== */
let hudT = 0;
function updateHUD(force) {
  const now = performance.now();
  if (!force && now - hudT < 90) return;
  hudT = now;
  $('hpFill').style.width = clamp(P.hp, 0, 100) + '%';
  $('hpText').textContent = Math.ceil(P.hp);
  $('armorText').textContent = P.armor > 0 ? `🛡 ${Math.ceil(P.armor)}` : '';
  $('hudLives').textContent = P.lives;
  $('hudCoins').textContent = P.coins;
  const w = playerWeapon();
  $('hudWeapon').textContent = `${w.icon} ${w.name}`;
  $('hudAmmo').textContent = w.mag === Infinity ? '∞' : `${ammo[w.id]} / ${w.mag}`;
  if (MP.active) {
    $('hudWave').textContent = `WAVE ${MP.wave || wave}`;
    $('hudRemaining').textContent = `Zombies: ${MP.zombies.size}`;
    $('mpHud').classList.remove('hidden');
    $('mpHudCode').textContent = MP.code || '----';
    $('mpHudScore').textContent = MP.score;
  } else {
    $('hudWave').textContent = `WAVE ${wave} / ${level ? level.waves + (level.boss ? 1 : 0) : 0}`;
    $('hudRemaining').textContent = `Zombies: ${zombies.length + toSpawn}`;
  }
  $('coinCount').textContent = save.coins.toLocaleString();
  $('gemCount').textContent = save.gems;
  $('menuLevel').textContent = `Lv. ${save.level}`;
  $('continueLv').textContent = save.unlockedLevel;
  $('missionText').textContent = `Kill 50 Zombies (${save.kills % 50} / 50)`;
}
function updateBossBar() {
  if (!boss) return;
  $('bossFill').style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100) + '%';
  $('bossPhase').textContent = bossPhase > 1 ? '· ENRAGED' : '';
}

/* ========================== MENU ========================== */
function menuSetup() {
  level = null;
  state = 'menu';
  buildWorld(ENVS[0]);
  setupWeather(ENVS[0], 1);
  player = buildHunter();
  player.position.set(0, 0, 10);
  player.rotation.y = Math.PI + .35;
  scene.add(player);
  camera.position.set(2.6, 2.2, 14.5);
  camera.lookAt(0, 1.3, 10);
  $('hud').classList.add('hidden');
  $('touchControls').classList.add('hidden');
  viewmodel.visible = false;
  player.visible = true;
  showScreen('mainMenu');
  updateHUD(true);
  persist();
}

function renderLevels() {
  const g = $('levelGrid'); g.innerHTML = '';
  for (let n = 1; n <= 20; n++) {
    const c = levelConfig(n);
    const locked = n > save.unlockedLevel;
    const d = document.createElement('div');
    d.className = 'level-card' + (locked ? ' locked' : '');
    d.innerHTML = `<b>${locked ? '🔒' : '▶'} MISSION ${n}</b><br>${c.env.name}<br>
      <small>${c.difficultyLabel} · ${c.waves} waves${c.boss ? ' + BOSS' : ''}</small>`;
    if (!locked) d.onclick = () => { Sound.click(); startLevel(n); };
    else d.onclick = () => toast(`Mission ${n} locked — finish mission ${save.unlockedLevel} first`);
    g.appendChild(d);
  }
}
function renderWeapons() {
  const l = $('weaponList'); l.innerHTML = '';
  for (const w of WEAPONS) {
    const owned = save.weapons.includes(w.id), up = !!save.upgrades[w.id];
    const d = document.createElement('div');
    d.className = 'card';
    d.innerHTML = `<div><b>${w.icon} ${w.name}</b> — DMG ${w.dmg} · MAG ${w.mag === Infinity ? '∞' : w.mag} · RELOAD ${(w.reload / 1000).toFixed(1)}s<br>
      <small>${w.desc}${up ? ' · ⭐ UPGRADED (+25% dmg)' : ''}</small></div>`;
    const b = document.createElement('button');
    if (!owned) {
      b.textContent = `UNLOCK 🪙${w.price}`;
      b.onclick = () => {
        if (save.coins >= w.price) { save.coins -= w.price; save.weapons.push(w.id); persist(); Sound.pickup(); renderWeapons(); updateHUD(true); checkAchievements(); }
        else toast('Not enough coins — finish missions to earn more');
      };
    } else if (!up) {
      b.textContent = `UPGRADE 🪙${w.upPrice}`;
      b.onclick = () => {
        if (save.coins >= w.upPrice) { save.coins -= w.upPrice; save.upgrades[w.id] = true; persist(); Sound.pickup(); renderWeapons(); }
        else toast('Not enough coins');
      };
    } else { b.textContent = 'MAX'; b.disabled = true; b.style.opacity = .5; }
    d.appendChild(b); l.appendChild(d);
  }
}
function renderCharacter() {
  $('inventoryList').innerHTML =
    `<div class="card"><div>🎩 <b>The Hunter</b><br><small>Level ${save.level} · ${save.kills} zombies killed</small></div><div>🪙 ${save.coins.toLocaleString()}</div></div>` +
    save.inventory.map(i => `<div class="card"><div>${i}</div><button>EQUIPPED</button></div>`).join('') +
    `<div class="card"><div>❤️ Lives <b>3</b> · 🛡 Armor system active</div></div>`;
}
function renderMap() {
  $('mapList').innerHTML = ENVS.map((e, i) => {
    const from = i === 5 ? 17 : i * 3 + 1, to = i === 5 ? 19 : i * 3 + 3;
    return `<div class="card"><div><b>Zone ${i + 1}: ${e.name}</b><br><small>Missions ${from}–${to}</small></div><div>${save.unlockedLevel > from ? '✅' : '🔒'}</div></div>`;
  }).join('') + `<div class="card"><div><b>Zone 7: Military Base — Boss Arena</b><br><small>Mission 20 — FINAL BOSS</small></div><div>${save.unlockedLevel >= 20 ? '✅' : '🔒'}</div></div>`;
}
function renderAchievements() {
  $('achieveList').innerHTML = ACHIEVEMENTS.map(a =>
    `<div class="card"><div>${save.achievements.includes(a.id) ? '🏆' : '🔒'} <b>${a.name}</b> — ${a.desc}</div></div>`).join('');
}

/* ========================== MISSIONS ========================== */
function clearMenuZombies() {
  for (const z of menuZombies) scene.remove(z);
  menuZombies = [];
}
function clearArena() {
  for (const z of zombies) { if (z.obj) scene.remove(z.obj); if (z.shadow) scene.remove(z.shadow); }
  zombies = []; boss = null; bossPhase = 1;
  for (const p of pickups) scene.remove(p.mesh);
  pickups = [];
  for (const p of particles) scene.remove(p.mesh);
  particles = [];
  clearTimeout(MP.toastTimer);
}
function resetPlayer() {
  if (player && player.parent) player.parent.remove(player);
  if (playerShadow) { scene.remove(playerShadow); playerShadow = null; }
  player = buildHunter();
  scene.add(player);
  playerShadow = GFX.makeContactShadow(1.7, .62);
  scene.add(playerShadow);
  P.pos.set(0, 0, 12); P.yaw = 0; P.pitch = 0; P.velY = 0; P.onGround = true;
  P.crouch = false; P.sprint = false; P.aim = false;
  P.hp = 100; P.armor = 50; P.lives = 3; P.invuln = 1.5; P.coins = 0; P.kills = 0;
  WEAPONS.forEach(w => ammo[w.id] = w.mag);
  reloading = false; shootHeld = false; pressShot = false;
  const owns = WEAPONS.map((w, i) => (save.weapons.includes(w.id) ? i : -1)).filter(i => i >= 0);
  wIdx = owns.includes(0) ? 0 : (owns[0] ?? 0);
  buildViewGun(playerWeapon());
}

function startLevel(n) {
  Sound.init(); Sound.resume();
  level = levelConfig(n);
  MP.active = false;
  clearMenuZombies();
  clearArena();
  buildWorld(level.env);
  setupWeather(level.env, n);
  resetPlayer();
  wave = 0; toSpawn = 0; spawnAcc = 0; waveActive = false; boss = null; bossPhase = 1;
  $('bossBar').classList.add('hidden');
  $('mpHud').classList.add('hidden');
  $('hudLevel').textContent = `MISSION ${n} · ${level.env.name}`;
  $('hudObjective').textContent = level.objective;
  beginWave();
  state = 'playing';
  showScreen(null); setHud(true);
  if (isTouch) $('touchControls').classList.remove('hidden');
  updateHUD(true);
  Sound.startAmbience();
  Sound.startMusic(level.boss);
  document.exitPointerLock && document.exitPointerLock();
}

function beginWave() {
  wave++;
  if (level.boss && wave === level.waves + 1) {
    boss = spawnZombie('boss', 0, -30);
    bossPhase = 1;
    $('bossBar').classList.remove('hidden');
    updateBossBar();
    for (let i = 0; i < 6; i++) spawnZombie('fast');
    toSpawn = 0; waveActive = true;
    toast('👹 THE FINAL BOSS HAS ARRIVED');
    Sound.startMusic(true);
    return true;
  }
  if (wave > level.waves && !level.boss) return false;
  toSpawn = level.count + (wave - 1) * 2;
  spawnAcc = 0; waveActive = true;
  toast(`WAVE ${wave} — ${toSpawn} incoming`);
  return true;
}

function spawnZombie(type, px, pz) {
  const t = ZTYPES[type];
  const obj = buildZombieMesh(type);
  const a = Math.random() * TAU, d = rnd(26, 42);
  obj.position.set(px !== undefined ? px : Math.cos(a) * d, 0, pz !== undefined ? pz : Math.sin(a) * d);
  scene.add(obj);
  const diffMul = save.settings.diff === 'Hard' ? 1.45 : save.settings.diff === 'Easy' ? .7 : 1;
  const hp = t.hp * (1 + (level ? level.tier * .22 : 0)) * diffMul;
  const shadowMesh = GFX.makeContactShadow(1.9 * t.scale, .5);
  shadowMesh.position.set(obj.position.x, .03, obj.position.z);
  scene.add(shadowMesh);
  const z = {
    type, obj, shadow: shadowMesh, hp, maxHp: hp, radius: t.radius, scale: t.scale,
    speed: t.speed, dmg: t.dmg * (save.settings.diff === 'Hard' ? 1.2 : 1),
    state: 'wander', target: null, attackCd: 0, groanCd: rnd(0, 6), alert: 0, phase: 1, dead: false,
  };
  zombies.push(z);
  return z;
}

function spawnPickup(kind, x, z) {
  const colors = { health: 0xff3344, ammo: 0xffcc00, armor: 0x4499ff };
  const geo = kind === 'health' ? new THREE.BoxGeometry(.4, .4, .4)
    : kind === 'ammo' ? new THREE.CylinderGeometry(.22, .22, .45, 8) : new THREE.OctahedronGeometry(.3);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colors[kind] }));
  mesh.position.set(x, .7, z);
  scene.add(mesh);
  pickups.push({ kind, mesh });
}

function burst(pos, color, n) {
  if (vfx) {
    const count = n || 10;
    const hex = color;
    // greenish = zombie gore/vapor, warm = sparks, blue = pickup energy
    const isGore = (hex & 0xff00) > (hex & 0xff0000) && (hex & 0xff00) > (hex & 0xff);
    if (isGore) vfx.blood(pos.clone(), null);
    else vfx.burst(pos, { color: hex, count, speed: 3.4, size: .35, life: .55, gravity: 7 });
    return;
  }
  n = n || quality().parts;
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(.055, 4, 4), new THREE.MeshBasicMaterial({ color }));
    p.position.copy(pos);
    p.userData.v = new THREE.Vector3(rnd(-3, 3), rnd(1, 4), rnd(-3, 3));
    p.userData.life = rnd(.4, .9);
    scene.add(p); particles.push(p);
  }
}
function tracer(from, to) {
  const g = new THREE.BufferGeometry().setFromPoints([from, to]);
  const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: .55 }));
  line.userData.life = .07;
  scene.add(line); particles.push(line);
}

/* ========================== COMBAT ========================== */
function segCircle(ox, oz, dx, dz, maxT, cx, cz, r) {
  const ex = ox - cx, ez = oz - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-6) return false;
  const b = 2 * (ex * dx + ez * dz);
  const c = ex * ex + ez * ez - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return false;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t > 0 && t < maxT;
}

function rayCircle2D(origin, dir, cx, cz, r) {
  const ex = origin.x - cx, ez = origin.z - cz;
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a < 1e-6) return Infinity;
  const b = 2 * (ex * dir.x + ez * dir.z);
  const c = ex * ex + ez * ez - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return Infinity;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t > 0 ? t : Infinity;
}

function castRay(origin, dir, maxDist) {
  let found = null, bestT = maxDist;
  let barrelHit = null, barrelT = maxDist;
  for (const b of barrels) {
    if (b.dead) continue;
    const t = rayCircle2D(origin, dir, b.x, b.z, .8);
    if (t < barrelT) { barrelT = t; barrelHit = b; }
  }
  for (const z of zombies) {
    if (z.dead) continue;
    tmpV.copy(z.obj.position);
    tmpV.y += 1.05 * z.scale;
    tmpV.sub(origin);
    const t = tmpV.dot(dir);
    if (t <= 0 || t > maxDist) continue;
    const px = tmpV.x - dir.x * t, py = tmpV.y - dir.y * t, pz = tmpV.z - dir.z * t;
    const perp = Math.sqrt(px * px + py * py + pz * pz);
    if (perp < z.radius && t < bestT) { bestT = t; found = z; }
  }
  // barrels are shootable and take priority when they are in front
  if (barrelHit && barrelT < (found ? bestT : maxDist)) {
    return { barrel: barrelHit, hit: null, t: barrelT };
  }
  if (found) {
    for (const o of obstacles) {
      if (segCircle(origin.x, origin.z, dir.x, dir.z, bestT, o.x, o.z, o.r * .9)) { found = null; break; }
    }
  }
  return { hit: found, barrel: null, t: bestT };
}

function tryShoot(now) {
  const w = playerWeapon();
  if (reloading || now - lastShot < w.rate) return;
  if (w.mag !== Infinity && ammo[w.id] <= 0) { startReload(); return; }
  lastShot = now;
  if (w.mag !== Infinity) ammo[w.id]--;
  Sound.shot(w.sfx);
  recoil = 1;
  if (vfx) {
    const muzzleWorld = new THREE.Vector3(.28, -.12, -1.1).applyMatrix4(camera.matrixWorld);
    vfx.muzzleFlash(muzzleWorld, camera.getWorldDirection(new THREE.Vector3()));
    if (w.id === 'shotgun' || w.id === 'sniper' || w.id === 'mg') {
      // ejected brass
      debris.spawnBurst(muzzleWorld, 1, { force: 2, spread: .1, size: .06, life: 2, color: 0xc8a24a });
    }
  }
  if (viewmodel.userData.muzzle) {
    viewmodel.userData.muzzle.intensity = 2.4;
    setTimeout(() => { if (viewmodel.userData.muzzle) viewmodel.userData.muzzle.intensity = 0; }, 55);
  }
  camera.updateMatrixWorld();
  const origin = camera.getWorldPosition(tmpV2).clone();
  const baseDir = camera.getWorldDirection(new THREE.Vector3());
  let anyHit = false;
  for (let p = 0; p < w.pellets; p++) {
    const dir = baseDir.clone();
    if (w.spread) {
      dir.x += rnd(-w.spread, w.spread);
      dir.y += rnd(-w.spread, w.spread);
      dir.z += rnd(-w.spread, w.spread) * .2;
      dir.normalize();
    }
    const end = origin.clone().addScaledVector(dir, w.range);
    if (MP.active) {
      // client-authoritative aim, server-authoritative damage
      const best = mpPickTarget(origin, dir, w.range);
      if (best) {
        anyHit = true;
        mpSend({ type: 'hit', zid: best.mpId, dmg: playerDamage(w), weapon: w.id });
        burst(best.obj.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xaa2222, 5);
        tracer(origin.clone().addScaledVector(dir, .6), best.obj.position.clone().add(new THREE.Vector3(0, 1, 0)));
      }
    } else {
      const { hit, barrel } = castRay(origin, dir, w.range);
      if (barrel) {
        anyHit = true;
        damageBarrel(barrel, playerDamage(w), origin.clone().addScaledVector(dir, barrel.t));
      } else if (hit) {
        anyHit = true;
        damageZombie(hit, playerDamage(w));
        tracer(origin.clone().addScaledVector(dir, .6), hit.obj.position.clone().add(new THREE.Vector3(0, 1, 0)));
      }
    }
  }
  if (anyHit) {
    if (vfx) vfx.sparks(origin.clone().addScaledVector(baseDir, 2), null, 3);
    const hm = $('hitMarker'); hm.style.opacity = 1;
    setTimeout(() => hm.style.opacity = 0, 90);
    Sound.hitMarker();
  } else if (!MP.active) {
    // sound alert nearby zombies
    for (const z of zombies) if (z.obj.position.distanceTo(P.pos) < 30) z.alert = 5;
  }
  P.pitch = clamp(P.pitch + w.recoil * (camMode === 'FPS' ? 1 : .5), -1.2, 1.2);
  updateHUD();
}

function mpPickTarget(origin, dir, range) {
  let found = null, bestT = range;
  for (const z of mpZombieList()) {
    tmpV.copy(z.obj.position); tmpV.y += 1.05; tmpV.sub(origin);
    const t = tmpV.dot(dir);
    if (t <= 0 || t > range) continue;
    const perp = Math.hypot(tmpV.x - dir.x * t, tmpV.y - dir.y * t, tmpV.z - dir.z * t);
    if (perp < 1.1 && t < bestT) { bestT = t; found = z; }
  }
  return found;
}

function damageBarrel(b, dmg, at) {
  if (b.dead) return;
  b.hp -= dmg;
  if (vfx) vfx.sparks(at || new THREE.Vector3(b.x, 1.1, b.z), null, 8);
  if (b.hp > 0) return;
  b.dead = true;
  const pos = new THREE.Vector3(b.x, 1.1, b.z);
  scene.remove(b.mesh); scene.remove(b.flame); scene.remove(b.light);
  fireLights = fireLights.filter(f => f.x !== b.x || f.z !== b.z);
  if (vfx) vfx.explosion(pos, 1.35);
  if (debris) { debris.spawnBurst(pos, 16, { force: 10, spread: 1.2, size: .3, life: 8, color: 0x5a4030 }); debris.impulse(pos, 10, .8); }
  Sound.explosion();
  const flash = new THREE.PointLight(0xff9a4a, 10, 26, 2);
  flash.position.copy(pos); scene.add(flash);
  let k = 0;
  const fade = setInterval(() => { k++; flash.intensity = Math.max(0, 10 - k * 2); if (k > 5) { clearInterval(fade); scene.remove(flash); } }, 40);
  // blast damages nearby zombies and the player
  for (const z of [...zombies]) {
    const d = z.obj.position.distanceTo(pos);
    if (d < 7) damageZombie(z, 120 * (1 - d / 7));
  }
  const pd = pos.distanceTo(P.pos);
  if (pd < 7) damagePlayer(34 * (1 - pd / 7));
}

function damageZombie(z, dmg) {
  if (z.dead) return;
  z.hp -= dmg;
  z.alert = 6;
  const hitPos = z.obj.position.clone().add(new THREE.Vector3(0, 1.2, 0));
  if (vfx) { vfx.blood(hitPos, null); vfx.sparks(hitPos, null, 4); }
  else burst(hitPos, 0x992222, 5);
  if (z.hp <= 0) killZombie(z);
  else if (z.type === 'boss') updateBossBar();
}

function killZombie(z) {
  if (z.dead) return;
  z.dead = true;
  scene.remove(z.obj);
  zombies = zombies.filter(x => x !== z);
  P.kills++; P.coins += ZTYPES[z.type].coins; save.kills++;
  const deathPos = z.obj.position.clone().add(new THREE.Vector3(0, 1, 0));
  if (vfx) {
    vfx.blood(deathPos, null);
    vfx.dust(z.obj.position.clone(), 0x5a5040, 6);
  } else burst(deathPos, 0x6aa844, 14);
  if (debris) debris.spawnBurst(z.obj.position.clone(), z.type === 'heavy' || z.type === 'boss' ? 8 : 3, { force: 4, size: .16, life: 5, color: 0x6a6252 });
  if (z.shadow) { scene.remove(z.shadow); z.shadow = null; }
  if (z.type === 'exploding') {
    Sound.explosion();
    const boom = z.obj.position.clone().add(new THREE.Vector3(0, 1, 0));
    if (vfx) vfx.explosion(boom, 1); else burst(z.obj.position.clone(), 0xff7722, 22);
    if (debris) { debris.spawnBurst(z.obj.position.clone(), 14, { force: 9, spread: 1.4, size: .3, life: 7, color: 0x4a4038 }); debris.impulse(boom, 9, .55); }
    // transient blast light
    const flash = new THREE.PointLight(0xff8a3a, 8, 22, 2);
    flash.position.copy(boom);
    scene.add(flash);
    let t = 0;
    const fade = setInterval(() => { t += 1; flash.intensity = Math.max(0, 8 - t * 1.6); if (t > 5) { clearInterval(fade); scene.remove(flash); } }, 40);
    const d = z.obj.position.distanceTo(P.pos);
    if (d < 6) damagePlayer(28 * (1 - d / 6));
  }
  if (z.type === 'boss') { save.bossKills++; victory(); }
  if (Math.random() < .2) spawnPickup(pick(['health', 'ammo', 'armor']), z.obj.position.x, z.obj.position.z);
  checkAchievements();
  updateHUD(true);
}

function damagePlayer(dmg, silent) {
  if (state !== 'playing' && state !== 'mp') return;
  if (P.invuln > 0) return;
  const absorbed = Math.min(P.armor, dmg * .55);
  P.armor -= absorbed;
  P.hp -= dmg - absorbed;
  if (!silent) Sound.hurt();
  const dv = $('damageVignette');
  if (dv) {
    dv.style.boxShadow = 'inset 0 0 140px 40px rgba(190,0,0,.65)';
    setTimeout(() => { dv.style.boxShadow = 'none'; }, 240);
  }
  if (P.hp <= 0) {
    P.hp = 0;
    P.lives--;
    if (P.lives <= 0) { gameOver(); return; }
    P.hp = 100; P.armor = 35; P.invuln = 2.5;
    P.pos.set(0, 0, 10); P.velY = 0;
    toast(`💀 Life lost — ${P.lives} remaining`);
  }
  updateHUD(true);
}

function startReload() {
  const w = playerWeapon();
  if (w.mag === Infinity || reloading || ammo[w.id] === w.mag) return;
  reloading = true; reloadEnd = performance.now() + w.reload;
  Sound.reload();
  $('reloadHint').classList.remove('hidden');
}

function switchWeapon(i) {
  if (i === wIdx) return;
  if (!save.weapons.includes(WEAPONS[i].id)) { toast(`${WEAPONS[i].name} locked — unlock it in WEAPONS`); return; }
  wIdx = i; reloading = false;
  $('reloadHint').classList.add('hidden');
  buildViewGun(playerWeapon());
  Sound.click();
  updateHUD(true);
}

/* ========================== LEVEL END ========================== */
function levelComplete() {
  if (state === 'complete') return;
  state = 'complete';
  Sound.stopMusic(); Sound.stopAmbience();
  const reward = level.reward + P.coins;
  save.coins += reward;
  save.completed = Math.max(save.completed, level.n);
  save.unlockedLevel = Math.max(save.unlockedLevel, Math.min(20, level.n + 1));
  save.level = Math.max(save.level, 20 + save.completed);
  persist(); checkAchievements();
  $('completeStats').textContent = `Kills: ${P.kills} · Coins earned: ${reward} · Total coins: ${save.coins.toLocaleString()}`;
  $('nextLevelBtn').textContent = level.n >= 20 ? 'CAMPAIGN CLEAR' : 'NEXT MISSION ▶';
  $('nextLevelBtn').onclick = () => { if (level.n < 20) startLevel(level.n + 1); else showScreen('mainMenu'); };
  $('hud').classList.add('hidden'); $('touchControls').classList.add('hidden');
  showScreen('completeScreen');
}
function victory() {
  if (state === 'complete') return;
  state = 'complete';
  Sound.stopMusic(); Sound.stopAmbience();
  save.coins += P.coins + 5000;
  save.completed = 20; save.unlockedLevel = 20;
  persist(); checkAchievements();
  $('bossBar').classList.add('hidden');
  $('hud').classList.add('hidden'); $('touchControls').classList.add('hidden');
  $('victoryScreen').querySelector('h2').textContent = '🏆 CAMPAIGN COMPLETE';
  $('victoryStats').textContent = `Final Boss defeated · ${P.kills} kills this run · ${save.coins.toLocaleString()} coins`;
  showScreen('victoryScreen');
}
function gameOver() {
  if (state === 'over') return;
  state = 'over';
  Sound.stopMusic(); Sound.stopAmbience();
  $('goStats').textContent = `Mission ${level ? level.n : 1} · Kills: ${P.kills} · Coins: ${P.coins}`;
  $('hud').classList.add('hidden'); $('touchControls').classList.add('hidden');
  showScreen('gameOverScreen');
  Sound.tone(110, .8, 'sawtooth', .2, 45);
}
function pauseGame() {
  if (state !== 'playing' && state !== 'mp') return;
  if (MP.active) { toast('Cannot pause an online mission'); return; }
  state = 'paused';
  $('pauseInfo').textContent = `Mission ${level.n} · ${level.env.name} · Wave ${wave}/${level.waves + (level.boss ? 1 : 0)} · ${P.kills} kills`;
  showScreen('pauseScreen');
  document.exitPointerLock && document.exitPointerLock();
  Sound.stopMusic();
}
function resumeGame() {
  if (state !== 'paused') return;
  state = 'playing';
  showScreen(null); setHud(true);
  if (isTouch) $('touchControls').classList.remove('hidden');
  Sound.startMusic(level && level.boss);
}
function quitToMenu() {
  state = 'menu';
  Sound.stopMusic(); Sound.stopAmbience();
  clearArena();
  if (player && player.parent) player.parent.remove(player);
  player = buildHunter();
  player.position.set(0, 0, 10); player.rotation.y = Math.PI + .35;
  scene.add(player);
  buildWorld(ENVS[0]);
  setupWeather(ENVS[0], 1);
  Sound.rainLoop(false);
  setHud(false);
  viewmodel.visible = false;
  player.visible = true;
  $('touchControls').classList.add('hidden');
  showScreen('mainMenu');
  camera.position.set(2.6, 2.2, 14.5); camera.lookAt(0, 1.3, 10);
  updateHUD(true);
}

/* ========================== MULTIPLAYER ========================== */
const MP = {
  active: false, ws: null, code: null, id: null, hostId: null, level: 1,
  remotes: new Map(), zombies: new Map(), players: [], score: 0, wave: 0, running: false, lastSend: 0,
};
function mpClearVisuals() {
  for (const r of MP.remotes.values()) scene.remove(r.mesh);
  MP.remotes.clear();
  for (const z of MP.zombies.values()) { scene.remove(z.obj); if (z.shadow) scene.remove(z.shadow); }
  MP.zombies.clear();
  boss = null;
}
function mpZombieList() { return [...MP.zombies.values()].filter(z => z.obj); }
function mpSend(obj) { if (MP.ws && MP.ws.readyState === 1) MP.ws.send(JSON.stringify(obj)); }
function mpStatus(text) { const el = $('mpStatus'); if (el) el.textContent = text; }

function mpConnect(url, then) {
  try {
    if (MP.ws) { try { MP.ws.close(); } catch {} }
    MP.ws = new WebSocket(url);
    mpStatus('Connecting to ' + url + ' …');
    MP.ws.onopen = () => { mpStatus('Connected ✅'); then && then(); };
    MP.ws.onerror = () => mpStatus('Connection failed — is server.js running and reachable?');
    MP.ws.onclose = () => {
      if (MP.active) { toast('Disconnected from server'); }
      else mpStatus('Disconnected.');
    };
    MP.ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      mpHandle(m);
    };
  } catch (err) {
    mpStatus('Invalid server URL');
  }
}

function mpHandle(m) {
  switch (m.type) {
    case 'welcome': MP.id = m.id; break;
    case 'created':
      MP.code = m.code; MP.id = m.id;
      mpStatus('Room created: ' + m.code);
      showLobby();
      break;
    case 'joined':
      MP.code = m.code; MP.id = m.id; MP.hostId = m.hostId;
      mpStatus('Joined room ' + m.code);
      showLobby();
      break;
    case 'lobby':
      MP.code = m.code; MP.hostId = m.hostId; MP.level = m.level; MP.players = m.players; MP.running = m.started;
      renderLobby();
      break;
    case 'error':
      mpStatus('⚠ ' + m.message);
      toast(m.message, 2600);
      break;
    case 'toast': toast(m.message); break;
    case 'start': startMpMission(m); break;
    case 'wave': MP.wave = m.wave; toast(`WAVE ${m.wave}`); updateHUD(true); break;
    case 'bossEnraged': toast('⚠ BOSS ENRAGED'); Sound.tone(90, .7, 'sawtooth', .25, 40); break;
    case 'snap': mpApplySnapshot(m); break;
    case 'you':
      P.hp = m.hp; P.armor = m.armor; P.lives = m.lives;
      if (m.alive === false) toast('You are down — teammates must finish the mission');
      updateHUD(true);
      break;
    case 'killConfirm': MP.score = m.score; if (m.boss) toast('🏆 FINAL BOSS DOWN'); updateHUD(true); break;
    case 'zombieKilled': if (m.by !== MP.id) toast(`${m.name || 'Teammate'} killed a zombie`); break;
    case 'playerDown': toast(`💀 ${m.name} is down`); break;
    case 'playerRespawn': break;
    case 'missionComplete': mpMissionEnd(true, m); break;
    case 'missionFailed': mpMissionEnd(false, m); break;
  }
}

function showLobby() {
  showScreen('mpLobbyScreen');
  const sel = $('mpLevelSelect');
  sel.innerHTML = '';
  for (let n = 1; n <= 20; n++) {
    const c = levelConfig(n);
    const o = document.createElement('option');
    o.value = n; o.textContent = `Mission ${n} — ${c.env.name}${c.boss ? ' (BOSS)' : ''}`;
    sel.appendChild(o);
  }
  sel.value = MP.level || 1;
  sel.onchange = () => { mpSend({ type: 'setLevel', level: +sel.value }); };
  renderLobby();
}
function renderLobby() {
  $('mpRoomCode').textContent = MP.code || '----';
  const isHost = MP.id === MP.hostId;
  $('mpPlayerList').innerHTML = (MP.players || []).map(p =>
    `<div class="card"><div>${p.id === MP.hostId ? '👑' : '🎮'} <b>${p.name}</b>${p.id === MP.id ? ' (you)' : ''}</div><div>❤️ ${p.hp} · ${p.score} pts</div></div>`
  ).join('') || '<div class="card"><div>No players</div></div>';
  $('mpStart').disabled = !isHost || MP.running;
  $('mpStart').style.opacity = isHost ? 1 : .45;
  $('mpLevelWrap').style.display = isHost ? 'flex' : 'none';
  $('mpHostNote').classList.toggle('hidden', isHost);
  $('mpHint').textContent = MP.running
    ? 'Mission running…'
    : `${MP.players.length}/4 survivors in room. Share code ${MP.code}.`;
}

function startMpMission(m) {
  MP.active = true; MP.running = true; MP.wave = 0; MP.score = 0;
  level = levelConfig(m.level);
  clearMenuZombies();
  mpClearVisuals();
  clearArena();
  buildWorld(level.env);
  setupWeather(level.env, m.level);
  resetPlayer();
  $('hudLevel').textContent = `ONLINE · MISSION ${m.level} · ${level.env.name}`;
  $('hudObjective').textContent = m.boss ? 'SURVIVE WITH YOUR TEAM' : 'CO-OP SURVIVAL';
  $('bossBar').classList.add('hidden');
  state = 'mp';
  showScreen(null); setHud(true);
  if (isTouch) $('touchControls').classList.remove('hidden');
  Sound.startAmbience();
  Sound.startMusic(level.boss);
  toast(`Mission ${m.level} launched · room ${MP.code}`);
  updateHUD(true);
}

function startMpMissionFromLobby() { /* handled by server 'start' message */ }

function mpApplySnapshot(m) {
  MP.wave = m.wave;
  // remote players
  const seen = new Set();
  for (const p of m.players || []) {
    if (MP.id == null) MP.id = p.id; // first snapshot fallback (server normally sends welcome first)
    if (p.id === MP.id) {
      if (!p.alive) { P.hp = 0; }
      MP.score = p.score;
      continue;
    }
    seen.add(p.id);
    let r = MP.remotes.get(p.id);
    if (!r) {
      const mesh = buildHunter(0x1f2a1f, 0x4a3a1a);
      mesh.position.set(p.x, 0, p.z);
      scene.add(mesh);
      r = { mesh, name: p.name, last: { x: p.x, z: p.z }, parts: mesh.userData.limbs };
      MP.remotes.set(p.id, r);
    }
    r.target = { x: p.x, z: p.z, yaw: p.yaw };
    r.mesh.visible = p.alive !== false;
  }
  for (const [id, r] of MP.remotes) {
    if (!seen.has(id)) { scene.remove(r.mesh); MP.remotes.delete(id); }
  }
  // zombies
  const alive = new Set();
  for (const z of m.zombies || []) {
    alive.add(z.id);
    let local = MP.zombies.get(z.id);
    if (!local) {
      const obj = buildZombieMesh(z.type);
      obj.position.set(z.x, 0, z.z);
      scene.add(obj);
      const sh = GFX.makeContactShadow(1.9 * (ZTYPES[z.type]?.scale || 1), .5);
      sh.position.set(z.x, .03, z.z);
      scene.add(sh);
      local = { mpId: z.id, type: z.type, obj, shadow: sh, hp: z.hp, maxHp: z.maxHp, target: { x: z.x, z: z.z }, dead: false, radius: ZTYPES[z.type].radius, scale: ZTYPES[z.type].scale };
      MP.zombies.set(z.id, local);
      if (z.boss) {
        boss = local; boss.maxHp = z.maxHp;
        $('bossBar').classList.remove('hidden');
      }
    }
    local.target = { x: z.x, z: z.z };
    local.hp = z.hp; local.maxHp = z.maxHp;
    if (z.boss) { boss = local; boss.maxHp = z.maxHp; updateBossBar(); }
  }
  for (const [id, local] of MP.zombies) {
    if (!alive.has(id)) {
      scene.remove(local.obj);
      if (local.shadow) scene.remove(local.shadow);
      burst(local.obj.position.clone().add(new THREE.Vector3(0, 1, 0)), 0x6aa844, 12);
      MP.zombies.delete(id);
    }
  }
  updateHUD();
}

function mpMissionEnd(win, m) {
  mpClearVisuals();
  MP.active = false; MP.running = false;
  state = win ? 'complete' : 'over';
  Sound.stopMusic(); Sound.stopAmbience();
  $('hud').classList.add('hidden'); $('touchControls').classList.add('hidden');
  $('bossBar').classList.add('hidden');
  if (win) {
    const reward = (level ? level.reward : 500) + MP.score * 2;
    save.coins += reward; persist();
    $('victoryStats').textContent = `Team survived · wave ${m.wave} · ${MP.score} pts · +${reward} coins · Room ${MP.code}`;
    $('victoryScreen').querySelector('h2').textContent = 'MISSION COMPLETE — CO-OP';
    showScreen('victoryScreen');
  } else {
    $('goStats').textContent = `Room ${MP.code} · wave ${m.wave} · ${MP.score} pts`;
    showScreen('gameOverScreen');
  }
}

/* ========================== INPUT ========================== */
const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  const active = state === 'playing' || state === 'mp';
  if (!active) {
    if (e.code === 'Escape' && state === 'paused') resumeGame();
    return;
  }
  if (e.code === 'Escape') { pauseGame(); return; }
  if (e.code === 'KeyC' || e.code === 'KeyF') toggleCam();
  if (e.code === 'KeyR') startReload();
  if (e.code === 'ControlLeft' || e.code === 'ControlRight') P.crouch = !P.crouch;
  if (e.code === 'KeyQ') cycleWeapon();
  if (/^Digit[1-6]$/.test(e.code)) switchWeapon(+e.code.slice(5) - 1);
  if (e.code === 'Space') doJump();
});
addEventListener('keyup', e => { keys[e.code] = false; });

canvas.addEventListener('pointerdown', e => {
  if (state !== 'playing' && state !== 'mp') return;
  if (e.pointerType === 'touch') return;
  Sound.init(); Sound.resume();
  mouseLook = true;
  if (!document.pointerLockElement && canvas.requestPointerLock) {
    try { canvas.requestPointerLock(); } catch {}
  }
  if (e.button === 0) { shootHeld = true; pressShot = true; }
  if (e.button === 2) P.aim = !P.aim;
});
addEventListener('pointerup', e => { if (e.button === 0) shootHeld = false; });
addEventListener('contextmenu', e => { if (state === 'playing' || state === 'mp') e.preventDefault(); });
addEventListener('pointermove', e => {
  if (state !== 'playing' && state !== 'mp') return;
  if (e.pointerType === 'touch') return;
  if (!mouseLook && document.pointerLockElement !== canvas) return;
  const sens = P.aim ? .0012 : .0022;
  P.yaw -= (e.movementX || 0) * sens;
  P.pitch -= (e.movementY || 0) * sens * (save.settings.invert ? -1 : 1);
  P.pitch = clamp(P.pitch, -1.15, 1.15);
});

// touch look (drag anywhere on canvas that isn't a control)
let lookTouch = null;
canvas.addEventListener('touchstart', e => {
  if (state !== 'playing' && state !== 'mp') return;
  Sound.init(); Sound.resume();
  const t = e.changedTouches[0];
  lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
}, { passive: true });
canvas.addEventListener('touchmove', e => {
  if (!lookTouch) return;
  for (const t of e.changedTouches) {
    if (t.identifier !== lookTouch.id) continue;
    P.yaw -= (t.clientX - lookTouch.x) * .005;
    P.pitch = clamp(P.pitch - (t.clientY - lookTouch.y) * .004, -1.15, 1.15);
    lookTouch.x = t.clientX; lookTouch.y = t.clientY;
  }
}, { passive: true });
canvas.addEventListener('touchend', () => { lookTouch = null; }, { passive: true });

// joystick
const joyEl = $('joystick'), knob = $('joyKnob');
let joyId = null, joyRect = null;
function joyMove(e) {
  if (!joyRect) return;
  const cx = joyRect.left + joyRect.width / 2, cy = joyRect.top + joyRect.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const max = joyRect.width * .34;
  const len = Math.hypot(dx, dy);
  if (len > max) { dx *= max / len; dy *= max / len; }
  knob.style.left = (joyRect.width / 2 - 25 + dx) + 'px';
  knob.style.top = (joyRect.height / 2 - 25 + dy) + 'px';
  joy.x = dx / max; joy.y = dy / max;
}
joyEl.addEventListener('pointerdown', e => {
  e.preventDefault(); Sound.init(); Sound.resume();
  joyRect = joyEl.getBoundingClientRect(); joyId = e.pointerId;
  joyEl.setPointerCapture?.(e.pointerId);
  joyMove(e);
});
joyEl.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
function joyEnd(e) {
  if (e.pointerId !== joyId) return;
  joyId = null; joy = { x: 0, y: 0 };
  knob.style.left = '41px'; knob.style.top = '41px';
}
joyEl.addEventListener('pointerup', joyEnd);
joyEl.addEventListener('pointercancel', joyEnd);

function bindHold(id, onDown, onUp) {
  const el = $(id); if (!el) return;
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    Sound.init(); Sound.resume(); el.classList.add('on');
    onDown && onDown();
  });
  const end = e => { el.classList.remove('on'); onUp && onUp(); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', e => { if (e.buttons) end(e); });
}
bindHold('btnShoot', () => { shootHeld = true; pressShot = true; }, () => { shootHeld = false; });
bindHold('btnAim', () => { P.aim = !P.aim; });
bindHold('btnJump', () => doJump());
bindHold('btnReload', () => startReload());
bindHold('btnCrouch', () => { P.crouch = !P.crouch; });
bindHold('btnWeapon', () => cycleWeapon());
bindHold('btnSprint', () => { P.sprint = !P.sprint; toast(P.sprint ? 'Sprint ON' : 'Sprint OFF', 700); });
$('camBtn').addEventListener('click', toggleCam);
$('pauseBtn').addEventListener('click', pauseGame);
function toggleCam() {
  camMode = camMode === 'TPS' ? 'FPS' : 'TPS';
  if (player) player.visible = camMode === 'TPS';
  viewmodel.visible = camMode === 'FPS';
  toast(camMode === 'FPS' ? 'FIRST PERSON' : 'THIRD PERSON', 800);
  Sound.click();
}
function cycleWeapon() {
  let i = wIdx;
  for (let k = 0; k < WEAPONS.length; k++) {
    i = (i + 1) % WEAPONS.length;
    if (save.weapons.includes(WEAPONS[i].id)) { switchWeapon(i); return; }
  }
}
function doJump() { if (P.onGround && (state === 'playing' || state === 'mp')) { P.velY = 6.4; P.onGround = false; } }

/* ========================== UPDATE ========================== */
function updatePlayer(dt, now) {
  const speedBase = P.crouch ? 2.1 : (P.sprint || keys['ShiftLeft'] || keys['ShiftRight']) ? 7.2 : 4.4;
  let mx = 0, mz = 0;
  if (keys['KeyW'] || keys['ArrowUp']) mz -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) mz += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
  if (isTouch) { mx += joy.x; mz += joy.y; }
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }

  const fwd = tmpV.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  const right = tmpV2.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  const move = new THREE.Vector3().addScaledVector(fwd, -mz).addScaledVector(right, mx);
  const moving = move.lengthSq() > 0.001;
  if (moving) {
    move.normalize().multiplyScalar(speedBase * dt);
    P.pos.x += move.x; P.pos.z += move.z;
  }
  P.pos.x = clamp(P.pos.x, -74, 74);
  P.pos.z = clamp(P.pos.z, -74, 74);
  // obstacle collision
  for (const o of obstacles) {
    const dx = P.pos.x - o.x, dz = P.pos.z - o.z;
    const d = Math.hypot(dx, dz);
    const min = o.r + .45;
    if (d < min && d > .0001) { P.pos.x = o.x + (dx / d) * min; P.pos.z = o.z + (dz / d) * min; }
  }
  // gravity
  P.velY -= 19 * dt;
  P.pos.y += P.velY * dt;
  if (P.pos.y <= 0) { P.pos.y = 0; P.velY = 0; P.onGround = true; }

  player.position.copy(P.pos);
  player.rotation.y = P.yaw + Math.PI;
  if (playerShadow) {
    playerShadow.position.set(P.pos.x, .03, P.pos.z);
    const airFade = clamp(1 - P.pos.y * .3, .35, 1);
    playerShadow.material.opacity = .62 * airFade;
    playerShadow.scale.setScalar(1.7 * (P.crouch ? 1.15 : 1) * airFade);
  }
  player.scale.set(1, P.crouch ? .78 : 1, 1);

  // jointed limb animation: thighs swing, knees bend, arms counter-swing
  const limb = player.userData.limbs;
  if (limb) {
    const t = now * (P.sprint ? .014 : .0095);
    const amp = moving ? (P.sprint ? .82 : .5) : .035;
    const swing = Math.sin(t), swing2 = Math.sin(t + Math.PI);
    limb.thighL.rotation.x = swing * amp;
    limb.thighR.rotation.x = swing2 * amp;
    // knees only bend backwards, strongest at the back of the stride
    limb.shinL.rotation.x = Math.max(0, -swing) * amp * 1.6 + .05;
    limb.shinR.rotation.x = Math.max(0, -swing2) * amp * 1.6 + .05;
    // arms counter-swing, with a real elbow
    const armAmp = moving ? amp * .85 : .04;
    limb.armL.rotation.x = -swing * armAmp;
    limb.armR.rotation.x = -swing2 * armAmp;
    limb.foreArmL.rotation.x = -.35 - Math.max(0, -swing) * armAmp * .8;
    limb.foreArmR.rotation.x = -.35 - Math.max(0, -swing2) * armAmp * .8;
    if (P.aim) {
      limb.armR.rotation.x = -1.45; limb.armR.rotation.z = -.15;
      limb.foreArmR.rotation.x = -.15;
      limb.armL.rotation.x = -1.3; limb.armL.rotation.z = .35;
      limb.foreArmL.rotation.x = -.5;
    } else {
      limb.armL.rotation.z = 0; limb.armR.rotation.z = 0;
    }
    // torso lean + head bob make the walk read as weight
    limb.chest.rotation.x = (moving ? (P.sprint ? .12 : .05) : 0) + (P.crouch ? .18 : 0) + Math.sin(t * 2) * .012;
    limb.chest.rotation.y = moving ? Math.sin(t) * .05 : 0;
    limb.head.rotation.x = -limb.chest.rotation.x * .6 + Math.sin(t * 2) * .01;
    limb.head.rotation.y = P.aim ? 0 : Math.sin(t) * .03;
    limb.coat.rotation.x = moving ? -Math.sin(t) * .05 - (P.sprint ? .1 : 0) : 0;
    if (player.userData.gun) player.userData.gun.rotation.x = .15 + (P.aim ? -.12 : 0);
  }
  if (P.invuln > 0) P.invuln -= dt;
  // footsteps
  if (moving && P.onGround) {
    P.stepAcc = (P.stepAcc || 0) + dt;
    const stride = (P.sprint ? .28 : P.crouch ? .62 : .42);
    if (P.stepAcc > stride) { P.stepAcc = 0; Sound.footstep(P.sprint); }
  }

  // shooting
  if (shootHeld) {
    const w = playerWeapon();
    if (w.auto) tryShoot(now);
    else if (pressShot) { pressShot = false; tryShoot(now); }
  }
  if (reloading && now >= reloadEnd) {
    reloading = false;
    ammo[playerWeapon().id] = playerWeapon().mag;
    $('reloadHint').classList.add('hidden');
    updateHUD(true);
  }
  // weapon sway / recoil
  recoil = Math.max(0, recoil - dt * 6);
  viewmodel.position.set(.26 - recoil * .02, -.22 - recoil * .015, -.5 + recoil * .06 + (P.crouch ? .02 : 0));
  viewmodel.rotation.z = recoil * .05;

  // audio footsteps handled by ambience; camera
  updateCamera(dt);
}

function updateCamera(dt) {
  const eye = P.crouch ? 1.0 : 1.58;
  const fwd = new THREE.Vector3(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch));
  if (camMode === 'FPS') {
    camera.position.set(P.pos.x, P.pos.y + eye, P.pos.z);
    camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
    player.visible = false; viewmodel.visible = true;
  } else {
    player.visible = true; viewmodel.visible = false;
    const dist = (save.settings.camDist || 4.5) + (P.aim ? -1.4 : 0);
    const target = new THREE.Vector3(P.pos.x, P.pos.y + eye, P.pos.z);
    const camPos = target.clone().addScaledVector(fwd, -dist).add(new THREE.Vector3(0, .3, 0));
    // avoid underground / inside obstacles
    camPos.y = Math.max(.55, camPos.y);
    for (const o of obstacles) {
      const dx = camPos.x - o.x, dz = camPos.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d < o.r + .3 && d > .0001) { camPos.x = o.x + dx / d * (o.r + .3); camPos.z = o.z + dz / d * (o.r + .3); }
    }
    camera.position.lerp(camPos, 1 - Math.pow(.001, dt));
    camera.lookAt(target.clone().addScaledVector(fwd, 12));
  }
}

function updateZombies(dt, now) {
  const px = P.pos.x, pz = P.pos.z;
  for (const z of zombies) {
    if (z.dead) continue;
    const obj = z.obj;
    const dx = px - obj.position.x, dz = pz - obj.position.z;
    const dist = Math.hypot(dx, dz) || .001;

    // awareness
    if (dist < 26 || z.alert > 0) { z.state = 'chase'; }
    else if (z.state === 'chase' && dist > 34) z.state = 'search';
    z.alert = Math.max(0, z.alert - dt);

    let speedMul = z.state === 'chase' ? 1.25 : .55;
    if (z.type === 'boss' && z.phase === 2) speedMul *= 1.35;

    if (z.state === 'wander' || z.state === 'search') {
      if (!z.target || obj.position.distanceTo(z.target) < 1.5) {
        z.target = new THREE.Vector3(rnd(-70, 70), 0, rnd(-70, 70));
      }
      const tdx = z.target.x - obj.position.x, tdz = z.target.z - obj.position.z;
      const td = Math.hypot(tdx, tdz) || .001;
      obj.position.x += (tdx / td) * z.speed * .45 * dt;
      obj.position.z += (tdz / td) * z.speed * .45 * dt;
      obj.rotation.y = Math.atan2(tdx, tdz);
    } else {
      const nx = dx / dist, nz = dz / dist;
      let sx = nx, sz = nz;
      for (const o of obstacles) {
        const odx = obj.position.x - o.x, odz = obj.position.z - o.z;
        const od = Math.hypot(odx, odz);
        if (od < o.r + 1.4 && od > .001) { sx += (odx / od) * .9; sz += (odz / od) * .9; }
      }
      // separation from other zombies
      for (const other of zombies) {
        if (other === z) continue;
        const ox = obj.position.x - other.obj.position.x, oz = obj.position.z - other.obj.position.z;
        const od = Math.hypot(ox, oz);
        if (od < 1.1 && od > .001) { sx += (ox / od) * .5; sz += (oz / od) * .5; }
      }
      const sl = Math.hypot(sx, sz) || 1;
      const step = z.speed * speedMul * dt;
      if (dist > z.radius + .55) {
        obj.position.x += (sx / sl) * step;
        obj.position.z += (sz / sl) * step;
      }
      obj.rotation.y = Math.atan2(dx, dz);
      // boss specials
      if (z.type === 'boss') {
        if (z.phase === 1 && z.hp < z.maxHp * .5) {
          z.phase = 2; bossPhase = 2;
          toast('⚠️ THE BOSS IS ENRAGED'); Sound.tone(80, .9, 'sawtooth', .3, 35);
          for (let i = 0; i < 4; i++) spawnZombie('fast');
          updateBossBar();
        }
        if (dist < 4.5) {
          z.slamCd = (z.slamCd || 0) - dt;
          if (z.slamCd <= 0) {
            z.slamCd = 3.2;
            damagePlayer(24);
            Sound.explosion();
            burst(obj.position.clone(), 0xff3300, 16);
          }
        }
        if (z.phase === 2) {
          z.summonCd = (z.summonCd || 6) - dt;
          if (z.summonCd <= 0) { z.summonCd = 9; spawnZombie('fast'); toast('The boss calls the horde!'); }
        }
      }
      // melee attack
      if (dist < z.radius + 1.1) {
        z.attackCd -= dt;
        if (z.attackCd <= 0) {
          z.attackCd = 1.0;
          damagePlayer(z.dmg);
          if (z.type === 'exploding') { z.hp = 0; killZombie(z); }
        }
      }
    }
    // walk animation
    const limb = obj.userData.limbs;
    if (limb) {
      const t = now * .0075 + obj.position.x;
      const amp = .42 * (z.type === 'fast' ? 1.5 : z.type === 'heavy' ? .7 : 1);
      const sw = Math.sin(t), sw2 = Math.sin(t + Math.PI);
      limb.thighL.rotation.x = sw * amp;
      limb.thighR.rotation.x = sw2 * amp;
      limb.shinL.rotation.x = .18 + Math.max(0, -sw) * amp * 1.5;
      limb.shinR.rotation.x = .18 + Math.max(0, -sw2) * amp * 1.5;
      // arms already hang forward; add a loose sway and reach when close
      const reach = z.state === 'chase' ? -.25 : 0;
      limb.armL.rotation.x = -1.15 + reach + Math.sin(t) * .16;
      limb.armR.rotation.x = -1.15 + reach - Math.sin(t) * .16;
      limb.foreArmL.rotation.x = -.55 + Math.sin(t * 1.3) * .12;
      limb.foreArmR.rotation.x = -.55 - Math.sin(t * 1.3) * .12;
      limb.chest.rotation.x = .26 + Math.sin(t * .9) * .04;
      limb.head.rotation.z = .18 + Math.sin(t * .7) * .06;
      limb.head.rotation.x = -.15 - Math.sin(t * .8) * .05;
      if (limb.jaw) limb.jaw.rotation.x = .1 + Math.abs(Math.sin(t * 2.2)) * .22;
      if (limb.core) {
        const pulse = 1 + Math.sin(now * .011) * .22;
        limb.core.scale.setScalar(pulse);
        const cm = z.obj?.userData?.coreMat || limb.core.material;
        if (cm && cm.emissiveIntensity !== undefined) {
          cm.emissiveIntensity = 1.8 + Math.sin(now * .011) * 1.2;
        }
      }
    }
    // groans
    z.groanCd -= dt;
    if (z.groanCd <= 0 && dist < 22) { z.groanCd = rnd(3, 7); Sound.zombieGroan(); }
    obj.position.x = clamp(obj.position.x, -74, 74);
    obj.position.z = clamp(obj.position.z, -74, 74);
    if (z.shadow) { z.shadow.position.set(obj.position.x, .03, obj.position.z); }
  }
}

function updateMpVisuals(dt, now) {
  // interpolate remote players
  for (const r of MP.remotes.values()) {
    if (!r.target) continue;
    r.mesh.position.x += (r.target.x - r.mesh.position.x) * Math.min(1, dt * 9);
    r.mesh.position.z += (r.target.z - r.mesh.position.z) * Math.min(1, dt * 9);
    r.mesh.rotation.y = (r.target.yaw || 0) + Math.PI;
    const parts = r.parts;
    if (parts) {
      const t = now * .0095;
      const sw = Math.sin(t), sw2 = Math.sin(t + Math.PI);
      parts.thighL.rotation.x = sw * .45;
      parts.thighR.rotation.x = sw2 * .45;
      parts.shinL.rotation.x = Math.max(0, -sw) * .6;
      parts.shinR.rotation.x = Math.max(0, -sw2) * .6;
      parts.armL.rotation.x = -sw * .35;
      parts.armR.rotation.x = -sw2 * .35;
      parts.foreArmL.rotation.x = -.35;
      parts.foreArmR.rotation.x = -.35;
    }
  }
  // interpolate zombies from snapshots
  for (const z of MP.zombies.values()) {
    if (!z.target) continue;
    const obj = z.obj;
    const dx = z.target.x - obj.position.x, dz = z.target.z - obj.position.z;
    obj.position.x += dx * Math.min(1, dt * 10);
    obj.position.z += dz * Math.min(1, dt * 10);
    if (Math.hypot(dx, dz) > .05) obj.rotation.y = Math.atan2(dx, dz);
    if (z.shadow) z.shadow.position.set(obj.position.x, .03, obj.position.z);
    const limb = obj.userData.limbs;
    if (limb) {
      const t = now * .008;
      const sw = Math.sin(t), sw2 = Math.sin(t + Math.PI);
      limb.thighL.rotation.x = sw * .45;
      limb.thighR.rotation.x = sw2 * .45;
      limb.shinL.rotation.x = .18 + Math.max(0, -sw) * .6;
      limb.shinR.rotation.x = .18 + Math.max(0, -sw2) * .6;
      limb.armL.rotation.x = -1.15 + Math.sin(t) * .16;
      limb.armR.rotation.x = -1.15 - Math.sin(t) * .16;
      if (limb.jaw) limb.jaw.rotation.x = .1 + Math.abs(Math.sin(t * 2.2)) * .2;
    }
  }
  // network send
  if (now - MP.lastSend > 90) {
    MP.lastSend = now;
    mpSend({ type: 'pos', x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2), yaw: +P.yaw.toFixed(2) });
  }
}

function updatePickupsAndParticles(dt, now) {
  pickups = pickups.filter(p => {
    p.mesh.rotation.y += dt * 2;
    p.mesh.position.y = .7 + Math.sin(now * .003 + p.mesh.position.x) * .12;
    if (p.mesh.position.distanceTo(P.pos) < 1.6) {
      Sound.pickup();
      if (p.kind === 'health') { P.hp = Math.min(100, P.hp + 35); toast('+35 HP'); }
      else if (p.kind === 'ammo') { WEAPONS.forEach(w => { if (w.mag !== Infinity) ammo[w.id] = w.mag; }); toast('Ammo refilled'); }
      else { P.armor = Math.min(100, P.armor + 40); toast('+40 Armor'); }
      scene.remove(p.mesh);
      updateHUD(true);
      return false;
    }
    return true;
  });
  particles = particles.filter(p => {
    p.userData.life -= dt;
    if (p.userData.v) {
      p.position.addScaledVector(p.userData.v, dt);
      p.userData.v.y -= 6 * dt;
      if (p.position.y < .02) p.position.y = .02;
    }
    if (p.userData.life <= 0) { scene.remove(p); if (p.geometry) p.geometry.dispose(); if (p.material) p.material.dispose?.(); return false; }
    return true;
  });
}

function updateWaves(dt) {
  if (toSpawn > 0) {
    spawnAcc += dt;
    const interval = Math.max(.35, 1.25 - level.tier * .18);
    while (spawnAcc > interval && toSpawn > 0 && zombies.length < 40) {
      spawnAcc -= interval;
      toSpawn--;
      spawnZombie(pick(level.pool));
    }
  } else if (zombies.length === 0) {
    if (!waveActive) return;
    waveActive = false;
    if (!beginWave()) { levelComplete(); }
  }
}

let fpsAcc = 0, fpsFrames = 0;
function updateGame(dt, now) {
  updatePlayer(dt, now);
  if (MP.active) updateMpVisuals(dt, now);
  else { updateZombies(dt, now); updateWaves(dt); }
  updatePickupsAndParticles(dt, now);
  // fire flicker
  for (const f of fireLights) {
    f.light.intensity = f.base * (.82 + Math.sin(now * .012 + f.x) * .18);
    f.flame.scale.y = .9 + Math.sin(now * .02 + f.z) * .18;
  }
  if (heli) {
    heli.userData.rotor.rotation.y += dt * 22;
    heli.position.x = 44 + Math.sin(now * .00016) * 26;
    heli.position.z = -40 + Math.cos(now * .00016) * 12;
  }
  updateAtmosphereFrame(dt);
  if (vfx) vfx.update(dt);
  if (debris) debris.update(dt);
  if (haze) haze.update(dt, now * .001, P.pos);
  if (culler) culler.update(camera.position);
  // shadow frustum follows the player so shadows stay crisp and bounded
  if (moon.castShadow) {
    moon.position.set(P.pos.x + 34, 58, P.pos.z - 24);
    moon.target.position.set(P.pos.x, 0, P.pos.z);
    moon.target.updateMatrixWorld();
  }
  // volumetric embers from the fires
  if (vfx && Math.random() < .35) {
    for (const f of fireLights) if (Math.random() < .3) vfx.embers(new THREE.Vector3(f.x, 1.6, f.z), 1);
  }
  updateHUD();
  // dynamic resolution
  if (save.settings.autoRes) {
    fpsAcc += dt; fpsFrames++;
    if (fpsAcc > 2) {
      const fps = fpsFrames / fpsAcc;
      const target = 48;
      if (fps < target - 8 && dynScale > .62) { dynScale = Math.max(.62, dynScale - .08); applyQuality(); }
      else if (fps > target + 22 && dynScale < 1) { dynScale = Math.min(1, dynScale + .05); applyQuality(); }
      fpsAcc = 0; fpsFrames = 0;
    }
  }
}


function updateMenuScene(dt, now) {
  if (!player) return;
  const t = now * .00018;
  camera.position.set(Math.sin(t) * 3.2 + 1.6, 2.05 + Math.sin(t * 1.7) * .12, 14.2 + Math.cos(t) * .9);
  camera.lookAt(0, 1.35, 10);
  // occasional distant zombie silhouettes
  if (menuZombies.length === 0) {
    for (let i = 0; i < 4; i++) {
      const z = buildZombieMesh('normal');
      z.position.set(rnd(-14, 12), 0, rnd(2, 6));
      z.rotation.y = rnd(0, TAU);
      scene.add(z); menuZombies.push(z);
    }
  }
  for (const z of menuZombies) {
    const limb = z.userData.limbs;
    if (limb) {
      const t = now * .002 + z.position.x;
      limb.thighL.rotation.x = Math.sin(t) * .3;
      limb.thighR.rotation.x = Math.sin(t + Math.PI) * .3;
      limb.shinL.rotation.x = .18 + Math.max(0, -Math.sin(t)) * .35;
      limb.shinR.rotation.x = .18 + Math.max(0, -Math.sin(t + Math.PI)) * .35;
      limb.armL.rotation.x = -1.15 + Math.sin(t) * .1;
      limb.armR.rotation.x = -1.15 - Math.sin(t) * .1;
    }
  }
  // hero breathes
  const hl = player.userData.limbs;
  if (hl) {
    hl.chest.rotation.y = Math.sin(now * .0006) * .09;
    hl.head.rotation.y = Math.sin(now * .0004 + 1) * .14;
    hl.armR.rotation.x = -.15 + Math.sin(now * .0008) * .04;
  }
  if (heli) { heli.userData.rotor.rotation.y += dt * 18; }
  updateAtmosphereFrame(dt);
  if (vfx) vfx.update(dt);
  if (debris) debris.update(dt);
  if (haze) haze.update(dt, now * .001, null);
}

/* ========================== MAIN LOOP ========================== */
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now();
  let dt = (now - lastFrame) / 1000;
  lastFrame = now;
  dt = Math.min(dt, .05);
  if (state === 'playing' || state === 'mp') updateGame(dt, now);
  else updateMenuScene(dt, now);
  if (postfx) postfx.render(dt);
  else renderer.render(scene, camera);
}
let lastFrame = performance.now();

/* ========================== BOOT ========================== */
function bootUI() {
  // main menu buttons
  $('playBtn').onclick = () => { Sound.init(); Sound.click(); renderLevels(); showScreen('levelScreen'); };
  $('startGameBtn').onclick = () => { Sound.init(); Sound.click(); renderLevels(); showScreen('levelScreen'); };
  $('continueBtn').onclick = () => { Sound.init(); startLevel(clamp(save.unlockedLevel, 1, 20)); };
  $('weaponsBtn').onclick = () => { Sound.click(); renderWeapons(); showScreen('weaponsScreen'); };
  $('inventoryBtn').onclick = () => { Sound.click(); renderCharacter(); showScreen('inventoryScreen'); };
  $('avatarBtn').onclick = () => { Sound.click(); renderCharacter(); showScreen('inventoryScreen'); };
  $('mapBtn').onclick = () => { Sound.click(); renderMap(); showScreen('mapScreen'); };
  $('achieveBtn').onclick = () => { Sound.click(); renderAchievements(); showScreen('achieveScreen'); };
  $('multiBtn').onclick = () => { Sound.click(); showScreen('multiScreen'); };
  $('settingsBtn').onclick = () => { Sound.click(); loadSettingsUI(); showScreen('settingsScreen'); };
  $('exitBtn').onclick = () => { persist(); toast('Progress saved — close the tab to exit.', 2600); };
  $('coinPlus').onclick = () => toast('Earn coins by completing missions and killing zombies.');
  $('gemPlus').onclick = () => toast('Gems are earned from boss kills and achievements.');
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { Sound.click(); showScreen(b.dataset.back); });

  // pause / end screens
  $('resumeBtn').onclick = resumeGame;
  $('restartBtn').onclick = () => { if (MP.active) { toast('Leave the room to restart'); return; } startLevel(level ? level.n : 1); };
  $('quitBtn').onclick = () => { if (MP.ws && MP.active) { mpSend({ type: 'leave' }); } mpClearVisuals(); MP.active = false; quitToMenu(); };
  $('retryBtn').onclick = () => startLevel(level ? level.n : 1);
  $('goMenuBtn').onclick = quitToMenu;
  $('completeMenuBtn').onclick = quitToMenu;
  $('victoryMenuBtn').onclick = quitToMenu;

  // settings
  const s = save.settings;
  $('setGraphics').value = s.graphics;
  $('setMusic').value = s.music;
  $('setSfx').value = s.sfx;
  $('setAmb').value = s.amb;
  $('setDist').value = s.camDist;
  $('setDiff').value = s.diff;
  $('setInvert').checked = !!s.invert;
  $('setAutoRes').checked = s.autoRes !== false;
  const onSettings = () => {
    save.settings.graphics = $('setGraphics').value;
    save.settings.music = +$('setMusic').value;
    save.settings.sfx = +$('setSfx').value;
    save.settings.amb = +$('setAmb').value;
    save.settings.camDist = +$('setDist').value;
    save.settings.diff = $('setDiff').value;
    save.settings.invert = $('setInvert').checked;
    save.settings.autoRes = $('setAutoRes').checked;
    dynScale = 1;
    applyQuality(); Sound.applyVolumes(); persist();
  };
  ['setGraphics', 'setMusic', 'setSfx', 'setAmb', 'setDist', 'setDiff', 'setInvert', 'setAutoRes']
    .forEach(id => { $(id).addEventListener('input', onSettings); $(id).addEventListener('change', onSettings); });

  // multiplayer
  $('mpServerUrl').value = localStorage.getItem('wfServerUrl') || `ws://${location.hostname || 'localhost'}:8080`;
  $('mpName').value = save.name || 'Hunter';
  $('mpCreate').onclick = () => {
    save.name = $('mpName').value.trim() || 'Hunter'; persist();
    const url = $('mpServerUrl').value.trim();
    localStorage.setItem('wfServerUrl', url);
    mpConnect(url, () => mpSend({ type: 'create', name: save.name, level: 1 }));
  };
  $('mpJoin').onclick = () => {
    const code = $('mpCode').value.trim().toUpperCase();
    if (code.length !== 4) { mpStatus('Enter the 4-character room code'); return; }
    save.name = $('mpName').value.trim() || 'Hunter'; persist();
    const url = $('mpServerUrl').value.trim();
    localStorage.setItem('wfServerUrl', url);
    mpConnect(url, () => mpSend({ type: 'join', code, name: save.name }));
  };
  $('mpStart').onclick = () => mpSend({ type: 'start' });
  $('mpLeave').onclick = () => { mpSend({ type: 'leave' }); MP.active = false; MP.running = false; showScreen('multiScreen'); };
}

function loadSettingsUI() {
  applyQuality(); Sound.applyVolumes();
}

/* boot sequence */
function boot() {
  resize();
  applyQuality();
  bootUI();
  menuSetup();
  loop();
  state = 'loading';
  showScreen('loadingScreen');
  const steps = ['Loading world geometry…', 'Waking the horde…', 'Sharpening the machete…', 'Ready.'];
  let pct = 0, i = 0;
  const iv = setInterval(() => {
    pct += 12; i = Math.min(steps.length - 1, Math.floor(pct / 26));
    $('loadFill').style.width = Math.min(100, pct) + '%';
    $('loadText').textContent = steps[i];
    if (pct >= 100) {
      clearInterval(iv);
      menuSetup();  // menu already setup; re-show main menu
      setTimeout(() => { if (state === 'loading') { state = 'menu'; } }, 10);
    }
  }, 130);
  // unlock audio on first interaction anywhere
  const unlock = () => { Sound.init(); Sound.resume(); };
  addEventListener('pointerdown', unlock, { once: true });
  addEventListener('keydown', unlock, { once: true });
}

// error surface for debugging on mobile
addEventListener('error', e => {
  const t = document.createElement('div');
  t.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99;background:#400;color:#fff;padding:8px;font:12px monospace;white-space:pre-wrap';
  t.textContent = 'Error: ' + (e.message || e.error);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 9000);
});

boot();

/* expose a tiny debug surface for automated smoke tests */
window.__wf = {
  get state() { return state; },
  get zombies() { return zombies; },
  get player() { return P; },
  get level() { return level; },
  startLevel,
  startMpMission,
  mpApplySnapshot,
  MP,
  WEAPONS,
  save: () => save,
  fireAtNearest: () => {
    const z = zombies[0];
    if (!z) return false;
    const origin = camera.getWorldPosition(new THREE.Vector3());
    const target = z.obj.position.clone().add(new THREE.Vector3(0, 1.05, 0));
    const dir = target.sub(origin).normalize();
    P.yaw = Math.atan2(-dir.x, -dir.z);
    P.pitch = Math.asin(clamp(dir.y, -1, 1));
    updateCamera(.016);
    camera.updateMatrixWorld();
    lastShot = 0;
    ammo[playerWeapon().id] = playerWeapon().mag;
    tryShoot(performance.now());
    return true;
  },
  killAll: () => { [...zombies].forEach(z => killZombie(z)); return zombies.length; },
  debugClearWave: () => { toSpawn = 0; [...zombies].forEach(z => killZombie(z)); return { wave, state }; },
  debugDamageBoss: (d = 500) => { if (boss) damageZombie(boss, d); return boss ? boss.hp : null; },
  debugBoss: () => boss,
  hurt: (d) => { P.invuln = 0; damagePlayer(d, true); return P.hp; },
  setWeapon: (i) => switchWeapon(i),
  gfx: () => ({
    postfx: !!postfx?.enabled,
    particles: vfx?.liveCount ?? 0,
    haze: haze?.cards.length ?? 0,
    debris: debris?.items.filter(i => i.alive).length ?? 0,
    mats: GFX.materialCount(),
    textures: GFX.textureCount(),
    calls: renderer.info.render.calls,
    tris: renderer.info.render.triangles,
  }),
  get scene() { return scene; },
  get playerRig() { return player; },
  get world() { return world; },
  detail: () => {
    let meshes = 0, inst = 0, tris = 0;
    world.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry;
      const t = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
      tris += t;
      if (o.isInstancedMesh) inst++; else meshes++;
    });
    return { meshes, inst, tris: Math.round(tris), calls: renderer.info.render.calls };
  },
  barrels: () => barrels.map(b => ({ hp: b.hp, dead: b.dead })),
  obstacles: () => obstacles.map(o => ({ ...o })),
  probeShot: () => {
    const z = zombies[0];
    if (!z) return null;
    const origin = camera.getWorldPosition(new THREE.Vector3());
    const target = z.obj.position.clone().add(new THREE.Vector3(0, 1.05 * z.scale, 0));
    const dir = target.sub(origin).normalize();
    const r = castRay(origin, dir, 80);
    return { hit: !!r.hit, t: r.t, dist: origin.distanceTo(z.obj.position), blockers: obstacles.filter(o => segCircle(origin.x, origin.z, dir.x, dir.z, origin.distanceTo(z.obj.position), o.x, o.z, o.r * .9)) };
  },
  debugBlowBarrel: () => {
    if (!barrels.length) return null;
    const before = barrels.filter(b => !b.dead).length;
    damageBarrel(barrels[0], 999);
    return { before, after: barrels.filter(b => !b.dead).length };
  },
  testRay: (n = 300) => {
    let hits = 0;
    for (let i = 0; i < n; i++) {
      const origin = new THREE.Vector3(0, 1.6, 0);
      const dir = new THREE.Vector3(rnd(-1, 1), rnd(-.2, .2), rnd(-1, 1)).normalize();
      if (castRay(origin, dir, 50).hit) hits++;
    }
    return hits;
  },
};
