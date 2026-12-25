/* ============================================================================
   WILD FRONTIER — graphics stack
   ----------------------------------------------------------------------------
   PBR materials (procedural albedo/normal/roughness), image-based lighting,
   tone-mapped HDR post chain, GPU particles, debris physics, volumetric haze,
   contact shadows and culling helpers.

   Everything is procedural on purpose: no texture downloads, so the whole game
   still runs offline (including inside the Android WebView APK).
   ========================================================================== */
import * as THREE from '../vendor/three.module.min.js';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from '../vendor/jsm/postprocessing/GTAOPass.js';
import { SMAAPass } from '../vendor/jsm/postprocessing/SMAAPass.js';

/* ------------------------------------------------------------------ noise */
function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const w = i => ((i % period) + period) % period;
  const a = hash2(w(xi), w(yi), seed);
  const b = hash2(w(xi + 1), w(yi), seed);
  const c = hash2(w(xi), w(yi + 1), seed);
  const d = hash2(w(xi + 1), w(yi + 1), seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function fbm(u, v, period, octaves, seed) {
  let sum = 0, amp = .5, freq = period, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += vnoise(u * freq, v * freq, freq, seed + o * 131) * amp;
    norm += amp;
    amp *= .5; freq *= 2;
  }
  return sum / norm;
}

/* --------------------------------------------------------------- textures */
const TEX_CACHE = new Map();
const TEX_SIZE = 256;

// per-surface recipes: [albedo tint, roughness range, metalness, grain scale]
const RECIPES = {
  concrete: { base: [104, 102, 100], dark: [66, 64, 63], light: [138, 136, 132], rough: [0.78, 0.98], metal: 0.0, grain: 5, cracks: true },
  asphalt: { base: [42, 42, 45], dark: [24, 24, 27], light: [66, 66, 70], rough: [0.55, 0.9], metal: 0.05, grain: 14 },
  brick: { base: [122, 74, 62], dark: [72, 46, 42], light: [158, 106, 88], rough: [0.75, 0.96], metal: 0.0, grain: 9, brick: true },
  rust: { base: [116, 64, 34], dark: [66, 34, 20], light: [168, 104, 56], rough: [0.55, 0.95], metal: 0.55, grain: 7 },
  metal: { base: [126, 128, 134], dark: [88, 90, 96], light: [168, 170, 176], rough: [0.22, 0.58], metal: 0.9, grain: 6, brushed: true },
  wood: { base: [104, 76, 48], dark: [62, 44, 26], light: [142, 108, 70], rough: [0.6, 0.92], metal: 0.0, grain: 4, grainDir: 'v' },
  plaster: { base: [148, 142, 132], dark: [98, 92, 84], light: [186, 180, 168], rough: [0.8, 0.99], metal: 0.0, grain: 6 },
  dirt: { base: [74, 62, 44], dark: [46, 38, 28], light: [104, 90, 66], rough: [0.85, 1.0], metal: 0.0, grain: 10 },
  grass: { base: [62, 78, 44], dark: [34, 46, 26], light: [92, 108, 62], rough: [0.8, 1.0], metal: 0.0, grain: 16 },
  blood: { base: [86, 18, 16], dark: [44, 8, 8], light: [128, 32, 26], rough: [0.3, 0.7], metal: 0.0, grain: 5 },
  tile: { base: [176, 176, 172], dark: [132, 132, 130], light: [212, 212, 208], rough: [0.18, 0.45], metal: 0.0, grain: 8, brick: true },
};

function buildTextureSet(kind) {
  const r = RECIPES[kind] || RECIPES.concrete;
  const S = TEX_SIZE;
  const albedo = new Uint8ClampedArray(S * S * 4);
  const height = new Float32Array(S * S);
  const rough = new Uint8ClampedArray(S * S * 4);
  const seed = kind.length * 977 + kind.charCodeAt(0);
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const i = y * S + x;
      // multi-scale surface detail
      const n1 = fbm(u, v, r.grain, 4, seed);
      const n2 = fbm(u + .31, v + .17, r.grain * 4, 3, seed + 7);
      const n3 = vnoise(u * S * .9, v * S * .9, S, seed + 31);   // fine speckle
      let t = n1 * .62 + n2 * .28 + n3 * .10;

      if (r.brick) {
        const rows = 12, cols = 6;
        const bx = (u * cols) % 1, by = (v * rows) % 1;
        const offset = Math.floor(v * rows) % 2 ? .5 : 0;
        const mortar = Math.min(bx, 1 - bx) < .045 || Math.min(by, 1 - by) < .07;
        const shifted = (u * cols + offset) % 1;
        const mortar2 = Math.min(shifted, 1 - shifted) < .045;
        if (mortar || mortar2) { t *= .55; }
        else t = .62 + n2 * .38;
        height[i] = mortar || mortar2 ? .1 : .6 + n2 * .35;
      } else if (r.brushed) {
        const streak = vnoise(u * 3, v * S * .35, 3, seed + 51);
        t = t * .55 + streak * .45;
        height[i] = .45 + streak * .2 + n3 * .1;
      } else if (r.grainDir === 'v') {
        const grain = vnoise(u * S * .28, v * 5, 5, seed + 71);
        t = t * .35 + grain * .65;
        height[i] = .45 + grain * .3 + n2 * .15;
      } else {
        height[i] = t;
      }
      if (r.cracks) {
        const c = Math.abs(fbm(u + .5, v + .5, 3, 3, seed + 91) - .5);
        if (c < .018) { t *= .45; height[i] -= .35; }
      }

      const col = t < .5 ? mix3(r.dark, r.base, t / .5) : mix3(r.base, r.light, (t - .5) / .5);
      albedo[i * 4] = col[0]; albedo[i * 4 + 1] = col[1]; albedo[i * 4 + 2] = col[2]; albedo[i * 4 + 3] = 255;

      const rv = Math.round(255 * lerp(r.rough[0], r.rough[1], clamp01(n2 * .7 + n3 * .3)));
      rough[i * 4] = rv; rough[i * 4 + 1] = rv; rough[i * 4 + 2] = rv; rough[i * 4 + 3] = 255;
    }
  }

  // Sobel height → tangent-space normal map (tileable)
  const normal = new Uint8ClampedArray(S * S * 4);
  const at = (x, y) => height[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 2.4;
      const dy = (at(x, y - 1) - at(x, y + 1)) * 2.4;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * S + x) * 4;
      normal[i] = Math.round((dx / len * .5 + .5) * 255);
      normal[i + 1] = Math.round((dy / len * .5 + .5) * 255);
      normal[i + 2] = Math.round((1 / len * .5 + .5) * 255);
      normal[i + 3] = 255;
    }
  }

  const mk = (data, srgb) => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S);
    img.data.set(data);
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  return { map: mk(albedo, true), normalMap: mk(normal, false), roughnessMap: mk(rough, false) };
}
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

export function texSet(kind) {
  if (!TEX_CACHE.has(kind)) {
    try { TEX_CACHE.set(kind, buildTextureSet(kind)); }
    catch (e) { console.warn('texture build failed', kind, e); TEX_CACHE.set(kind, null); }
  }
  return TEX_CACHE.get(kind);
}

/* -------------------------------------------------------------- materials */
const MAT_CACHE = new Map();
let NORMAL_STRENGTH = 1;

/**
 * PBR material factory.
 * `kind` is a texture recipe; `opts` tweaks colour, tiling, metalness, etc.
 */
export function material(kind, opts = {}) {
  const key = kind + '|' + JSON.stringify(opts);
  if (MAT_CACHE.has(key)) return MAT_CACHE.get(key);

  const set = texSet(opts.kindOverride || kind);
  const params = {
    color: opts.color !== undefined ? opts.color : 0xffffff,
    roughness: opts.roughness !== undefined ? opts.roughness : 1,
    metalness: opts.metalness !== undefined ? opts.metalness : (RECIPES[kind]?.metal ?? 0),
    envMapIntensity: opts.envMapIntensity !== undefined ? opts.envMapIntensity : 1.0,
  };
  if (set) {
    const rep = opts.repeat || [1, 1];
    const map = set.map.clone(); map.needsUpdate = true;
    const nrm = set.normalMap.clone(); nrm.needsUpdate = true;
    const rgh = set.roughnessMap.clone(); rgh.needsUpdate = true;
    for (const t of [map, nrm, rgh]) { t.repeat.set(rep[0], rep[1]); t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    params.map = map;
    params.normalMap = nrm;
    params.normalScale = new THREE.Vector2(opts.normalScale ?? NORMAL_STRENGTH, opts.normalScale ?? NORMAL_STRENGTH);
    params.roughnessMap = rgh;
  }
  if (opts.emissive !== undefined) {
    params.emissive = opts.emissive;
    params.emissiveIntensity = opts.emissiveIntensity ?? 1;
    params.emissiveMap = params.map || null;
  }
  if (opts.transparent) {
    params.transparent = true;
    params.opacity = opts.opacity ?? 1;
  }
  if (opts.side !== undefined) params.side = opts.side;
  const m = new THREE.MeshStandardMaterial(params);
  m.userData.kind = kind;
  m.userData.tiling = opts.repeat || [1, 1];
  MAT_CACHE.set(key, m);
  return m;
}

export function materialCount() { return MAT_CACHE.size; }
export function textureCount() { return TEX_CACHE.size; }

export function setNormalStrength(v) {
  NORMAL_STRENGTH = v;
  for (const [key, m] of MAT_CACHE) {
    if (m.normalMap) m.normalScale.set(v, v);
    // tiling-disabled presets get flat shading
    m.needsUpdate = true;
  }
}

export function disposeMaterials() {
  for (const m of MAT_CACHE.values()) m.dispose();
  MAT_CACHE.clear();
}

/* ------------------------------------------------------ sky + IBL (PMREM) */
export function buildSky(renderer, env, phase) {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const sky = new THREE.Color(env.sky);
  const ground = new THREE.Color(env.ground);
  const accent = new THREE.Color(env.accent);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  const top = sky.clone().multiplyScalar(.55);
  const horizon = sky.clone().lerp(accent, .28).multiplyScalar(1.25);
  g.addColorStop(0, `#${top.getHexString()}`);
  g.addColorStop(.45, `#${horizon.getHexString()}`);
  g.addColorStop(.5, `#${sky.clone().lerp(accent, .38).getHexString()}`);
  g.addColorStop(.56, `#${ground.clone().multiplyScalar(.5).getHexString()}`);
  g.addColorStop(1, `#${ground.clone().multiplyScalar(.22).getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // moon with halo
  const mx = W * .22, my = H * (.22 + phase * .12);
  const halo = ctx.createRadialGradient(mx, my, 2, mx, my, 150);
  halo.addColorStop(0, 'rgba(255,255,245,0.95)');
  halo.addColorStop(.08, 'rgba(220,235,255,0.55)');
  halo.addColorStop(1, 'rgba(120,150,190,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(mx, my, 150, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(245,248,255,1)';
  ctx.beginPath(); ctx.arc(mx, my, 17, 0, Math.PI * 2); ctx.fill();

  // stars
  const stars = Math.round(320 * (0.3 + phase));
  for (let i = 0; i < stars; i++) {
    const x = Math.random() * W, y = Math.random() * H * .48;
    const a = Math.random() * .55 + .15;
    ctx.fillStyle = `rgba(220,230,255,${a})`;
    ctx.fillRect(x, y, Math.random() < .08 ? 2 : 1, Math.random() < .08 ? 2 : 1);
  }

  // drifting cloud bands
  for (let i = 0; i < 14; i++) {
    const y = H * (.12 + Math.random() * .3);
    const h = 12 + Math.random() * 34;
    const grd = ctx.createLinearGradient(0, y, 0, y + h);
    const alpha = .04 + Math.random() * .07;
    grd.addColorStop(0, `rgba(180,190,205,0)`);
    grd.addColorStop(.5, `rgba(180,190,205,${alpha})`);
    grd.addColorStop(1, `rgba(180,190,205,0)`);
    ctx.fillStyle = grd;
    ctx.fillRect(0, y, W, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  let envTex = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    envTex = pmrem.fromEquirectangular(tex).texture;
    pmrem.dispose();
  } catch (e) {
    console.warn('IBL generation unavailable:', e.message);
  }
  return { background: tex, environment: envTex };
}

/* ------------------------------------------------------------- post stack */
const POST_DEFAULTS = { bloom: true, gtao: false, smaa: false, bloomStrength: .62, bloomRadius: .55, bloomThreshold: .78 };

export class PostFX {
  constructor(renderer, scene, camera, opts = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.opts = Object.assign({}, POST_DEFAULTS, opts);
    this.composer = null;
    this.enabled = false;
    this.build();
  }
  build() {
    this.dispose();
    try {
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      const w = Math.max(2, size.x || innerWidth), h = Math.max(2, size.y || innerHeight);
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      if (this.opts.gtao) {
        const gtao = new GTAOPass(this.scene, this.camera, w, h);
        gtao.output = GTAOPass.OUTPUT.Default;
        gtao.blendIntensity = .95;
        gtao.updateGtaoMaterial({ radius: .35, distanceExponent: 1.2, thickness: 1.4, scale: 1.0, samples: 16 });
        gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, samples: 12 });
        composer.addPass(gtao);
        this.gtao = gtao;
      }
      if (this.opts.bloom) {
        this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), this.opts.bloomStrength, this.opts.bloomRadius, this.opts.bloomThreshold);
        composer.addPass(this.bloom);
      }
      if (this.opts.smaa) {
        this.smaa = new SMAAPass(w, h);
        composer.addPass(this.smaa);
      }
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.enabled = true;
    } catch (e) {
      console.warn('Post-processing disabled (falling back to direct rendering):', e.message);
      this.enabled = false;
      this.composer = null;
    }
  }
  setQuality(opts) {
    const next = Object.assign({}, POST_DEFAULTS, opts);
    const changed = ['bloom', 'gtao', 'smaa'].some(k => next[k] !== this.opts[k]);
    this.opts = next;
    if (this.bloom) { this.bloom.strength = next.bloomStrength; this.bloom.radius = next.bloomRadius; this.bloom.threshold = next.bloomThreshold; }
    if (changed) this.build();
  }
  setSize(w, h) {
    if (this.composer) this.composer.setSize(w, h);
    if (this.gtao) this.gtao.setSize(w, h);
    if (this.bloom) this.bloom.setSize(w, h);
    if (this.smaa) this.smaa.setSize(w, h);
  }
  render(dt) {
    if (this.enabled && this.composer) {
      try {
        this.composer.render(dt);
        return;
      } catch (err) {
        // a GPU that rejects one pass must never take the whole game down
        console.warn('Post-processing failed at runtime — switching to direct rendering:', err.message);
        this.enabled = false;
        this.composer = null;
      }
    }
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    try { this.composer?.dispose?.(); } catch {}
    this.composer = null; this.gtao = null; this.bloom = null; this.smaa = null;
    this.enabled = false;
  }
}

/* --------------------------------------------------------- GPU particles */
const PARTICLE_VERT = `
attribute float aSize;
attribute vec3 aColor;
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (320.0 / max(0.001, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;
const PARTICLE_FRAG = `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c);
  if (d > 0.5) discard;
  float edge = smoothstep(0.5, 0.08, d);
  gl_FragColor = vec4(vColor, edge * vAlpha);
}`;

class ParticlePool {
  constructor(scene, max, additive) {
    this.max = max; this.head = 0; this.live = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.size0 = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);

    const mat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
    this.geo = geo;
  }
  spawn(x, y, z, vx, vy, vz, color, size, life, gravity, drag, grow) {
    const i = this.head;
    this.head = (this.head + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.size0[i] = size; this.size[i] = size;
    this.life[i] = life; this.maxLife[i] = life;
    this.alpha[i] = 1;
    this.grav[i] = gravity; this.drag[i] = drag; this.grow[i] = grow;
  }
  update(dt) {
    const { pos, vel, life, maxLife, alpha, size, size0, grav, drag, grow, max } = this;
    let live = 0;
    for (let i = 0; i < max; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) { alpha[i] = 0; size[i] = 0; } continue; }
      live++;
      life[i] -= dt;
      const i3 = i * 3;
      vel[i3 + 1] -= grav[i] * dt;
      const d = 1 - Math.min(.95, drag[i] * dt);
      vel[i3] *= d; vel[i3 + 2] *= d;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      if (pos[i3 + 1] < .02) { pos[i3 + 1] = .02; vel[i3 + 1] *= -.28; vel[i3] *= .6; vel[i3 + 2] *= .6; }
      const t = Math.max(0, life[i] / maxLife[i]);
      alpha[i] = t * t;
      size[i] = Math.max(0, size0[i] * (1 + grow[i] * (1 - t)));
    }
    this.live = live;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
  dispose() {
    this.points.parent?.remove(this.points);
    this.geo.dispose();
    this.points.material.dispose();
  }
}

export class Vfx {
  constructor(scene, budget = 900) {
    this.scene = scene;
    this.scene = scene;
    this.budget = budget;
    this.hot = new ParticlePool(scene, budget, true);     // fire, sparks, muzzle flash
    this.soft = new ParticlePool(scene, Math.round(budget * .8), false); // smoke, dust, blood mist
    this.tmpColor = new THREE.Color();
  }
  setBudget(budget) {
    if (budget === this.budget) return;
    this.hot.dispose(); this.soft.dispose();
    this.budget = budget;
    this.hot = new ParticlePool(this.scene, budget, true);
    this.soft = new ParticlePool(this.scene, Math.round(budget * .8), false);
  }
  color(c) { return this.tmpColor.set(c); }
  /** generic burst */
  burst(pos, opts = {}) {
    const n = opts.count ?? 10;
    const color = this.color(opts.color ?? 0xffaa33);
    const speed = opts.speed ?? 3;
    const spread = opts.spread ?? 1;
    const up = opts.up ?? 1;
    const size = opts.size ?? .5;
    const life = opts.life ?? .5;
    const gravity = opts.gravity ?? 6;
    const pool = opts.additive === false ? this.soft : this.hot;
    for (let i = 0; i < n; i++) {
      const dx = (Math.random() - .5) * 2 * spread;
      const dy = (Math.random() * up) + (opts.upBias ?? 0);
      const dz = (Math.random() - .5) * 2 * spread;
      const sp = speed * (.4 + Math.random() * .8);
      pool.spawn(pos.x, pos.y, pos.z, dx * sp, dy * sp, dz * sp,
        color, size * (.6 + Math.random() * .8), life * (.6 + Math.random() * .8),
        gravity, opts.drag ?? 1.4, opts.grow ?? 0);
    }
  }
  muzzleFlash(pos, dir) {
    const c = this.color(0xffd27a);
    for (let i = 0; i < 6; i++) {
      this.hot.spawn(pos.x, pos.y, pos.z,
        dir.x * rnd(4, 9) + rnd(-1, 1), dir.y * rnd(4, 9) + rnd(-1, 1), dir.z * rnd(4, 9) + rnd(-1, 1),
        c, rnd(.25, .55), rnd(.05, .12), 0, 2.5, 0);
    }
    const smoke = this.color(0x8a8a8a);
    this.soft.spawn(pos.x, pos.y, pos.z, dir.x * 1.6, dir.y * 1.2 + .6, dir.z * 1.6, smoke, .25, .5, -.4, 2.2, 1.6);
  }
  sparks(pos, normal, count = 10) {
    const c = this.color(0xffbb55);
    for (let i = 0; i < count; i++) {
      this.hot.spawn(pos.x, pos.y, pos.z,
        (normal?.x ?? 0) * 3 + rnd(-3, 3), (normal?.y ?? 0) * 3 + rnd(0, 4), (normal?.z ?? 0) * 3 + rnd(-3, 3),
        c, rnd(.06, .16), rnd(.2, .5), 9, .8, 0);
    }
  }
  blood(pos, dir) {
    const c = this.color(0x8e1414);
    for (let i = 0; i < 12; i++) {
      this.soft.spawn(pos.x, pos.y, pos.z,
        (dir?.x ?? 0) * 2 + rnd(-2.4, 2.4), rnd(.5, 3.6), (dir?.z ?? 0) * 2 + rnd(-2.4, 2.4),
        c, rnd(.1, .26), rnd(.35, .8), 12, 1.1, 0);
    }
    const mist = this.color(0x5e0d0d);
    for (let i = 0; i < 5; i++) {
      this.soft.spawn(pos.x, pos.y, pos.z, rnd(-1, 1), rnd(.2, 1.4), rnd(-1, 1), mist, rnd(.3, .7), rnd(.4, .8), -1, 2.4, 1.8);
    }
  }
  explosion(pos, scale = 1) {
    const core = this.color(0xffd9a0);
    for (let i = 0; i < 26 * scale; i++) {
      this.hot.spawn(pos.x, pos.y, pos.z, rnd(-9, 9) * scale, rnd(1, 10) * scale, rnd(-9, 9) * scale,
        core, rnd(.6, 1.5) * scale, rnd(.25, .7), 4, 2.2, 1.2);
    }
    const fire = this.color(0xff5a12);
    for (let i = 0; i < 20 * scale; i++) {
      this.soft.spawn(pos.x, pos.y, pos.z, rnd(-5, 5) * scale, rnd(1, 6) * scale, rnd(-5, 5) * scale,
        fire, rnd(1, 2.4) * scale, rnd(.6, 1.4), -1.4, 1.6, 2.4);
    }
    const smoke = this.color(0x24211f);
    for (let i = 0; i < 16 * scale; i++) {
      this.soft.spawn(pos.x, pos.y, pos.z, rnd(-3, 3) * scale, rnd(1.5, 5) * scale, rnd(-3, 3) * scale,
        smoke, rnd(1.6, 3.2) * scale, rnd(1.2, 2.4), -1.8, 1.2, 2.6);
    }
  }
  dust(pos, colorHex = 0x6a6257, count = 8) {
    const c = this.color(colorHex);
    for (let i = 0; i < count; i++) {
      this.soft.spawn(pos.x, pos.y + .1, pos.z, rnd(-2, 2), rnd(.2, 1.8), rnd(-2, 2), c, rnd(.3, .8), rnd(.4, .9), -.6, 2.2, 1.8);
    }
  }
  embers(pos, count = 3) {
    const c = this.color(0xff8a2a);
    for (let i = 0; i < count; i++) {
      this.hot.spawn(pos.x + rnd(-.4, .4), pos.y, pos.z + rnd(-.4, .4), rnd(-.4, .4), rnd(.6, 2.2), rnd(-.4, .4),
        c, rnd(.05, .13), rnd(1.2, 2.6), -.5, .4, 0);
    }
  }
  update(dt) { this.hot.update(dt); this.soft.update(dt); }
  get liveCount() { return this.hot.live + this.soft.live; }
  dispose() { this.hot.dispose(); this.soft.dispose(); }
}

function rnd(a, b) { return a + Math.random() * (b - a); }

/* ---------------------------------------------------------- debris physics */
export class Debris {
  constructor(scene, max = 90) {
    this.max = max;
    this.count = 0;
    this.geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = material('concrete', { roughness: .95, metalness: .05, repeat: [1, 1] });
    this.mesh = new THREE.InstancedMesh(this.geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    this.mesh.count = max;
    scene.add(this.mesh);
    this.items = [];
    for (let i = 0; i < max; i++) {
      this.items.push({ alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), life: 0, size: .2, settled: false, colorSet: false });
    }
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const c = new THREE.Color(0x666055);
    for (let i = 0; i < max; i++) { this.mesh.setColorAt(i, c); this.mesh.setMatrixAt(i, this._zero); }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  spawnBurst(pos, count = 10, opts = {}) {
    const spread = opts.spread ?? 1.2;
    const force = opts.force ?? 5;
    const size = opts.size ?? .22;
    const color = new THREE.Color(opts.color ?? 0x6a6257);
    let spawned = 0;
    for (const it of this.items) {
      if (spawned >= count) break;
      if (it.alive) continue;
      spawned++;
      it.alive = true; it.settled = false;
      it.pos.set(pos.x + rnd(-spread, spread), pos.y + rnd(.2, 1.2), pos.z + rnd(-spread, spread));
      it.vel.set(rnd(-force, force), rnd(force * .5, force * 1.6), rnd(-force, force));
      it.rot.set(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3));
      it.spin.set(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8));
      it.life = opts.life ?? 6;
      it.size = size * rnd(.6, 1.4);
      this.mesh.setColorAt(this.items.indexOf(it), color.offsetHSL(0, 0, rnd(-.06, .06)));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  impulse(center, radius, strength) {
    for (const it of this.items) {
      if (!it.alive) continue;
      const d = it.pos.distanceTo(center);
      if (d > radius) continue;
      const f = (1 - d / radius) * strength;
      it.vel.x += (it.pos.x - center.x) * f;
      it.vel.y += Math.abs(f) * .8;
      it.vel.z += (it.pos.z - center.z) * f;
      it.settled = false;
      it.life = Math.max(it.life, 3);
    }
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.alive) { this.mesh.setMatrixAt(i, this._zero); continue; }
      any = true;
      it.life -= dt;
      if (!it.settled) {
        it.vel.y -= 16 * dt;
        it.pos.addScaledVector(it.vel, dt);
        it.rot.x += it.spin.x * dt; it.rot.y += it.spin.y * dt; it.rot.z += it.spin.z * dt;
        const r = it.size * .5;
        if (it.pos.y <= r) {
          it.pos.y = r;
          if (Math.abs(it.vel.y) < 1.2) { it.settled = true; it.vel.set(0, 0, 0); it.spin.set(0, 0, 0); }
          else { it.vel.y *= -.34; it.vel.x *= .62; it.vel.z *= .62; it.spin.multiplyScalar(.6); }
        }
      }
      if (it.life <= 0) {
        it.alive = false;
        this.mesh.setMatrixAt(i, this._zero);
        continue;
      }
      const fade = it.life < 1 ? it.life : 1;
      this._q.setFromEuler(it.rot);
      this._s.setScalar(it.size * fade);
      this._m.compose(it.pos, this._q, this._s);
      this.mesh.setMatrixAt(i, this._m);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() {
    for (const it of this.items) it.alive = false;
    for (let i = 0; i < this.items.length; i++) this.mesh.setMatrixAt(i, this._zero);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.parent?.remove(this.mesh); this.geo.dispose(); }
}

/* ------------------------------------------------- volumetric haze cards */
export function makeHazeTexture() {
  const S = 128;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.5)');
  g.addColorStop(.45, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // break up the perfect circle
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * S * .5;
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * .06})`;
    ctx.beginPath(); ctx.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, Math.random() * 9, 0, 6.3); ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class VolumetricHaze {
  constructor(scene, count, colorHex, hazeTex) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.cards = [];
    this.tex = hazeTex || makeHazeTexture();
    this.colorHex = colorHex;
    this.setCount(count);
  }
  setCount(count) {
    const target = Math.max(0, count | 0);
    while (this.cards.length < target) {
      const mat = new THREE.SpriteMaterial({
        map: this.tex, transparent: true, depthWrite: false,
        opacity: .1, color: this.colorHex, blending: THREE.NormalBlending,
      });
      const s = new THREE.Sprite(mat);
      s.scale.setScalar(rnd(12, 26));
      s.position.set(rnd(-60, 60), rnd(.4, 2.6), rnd(-60, 60));
      s.userData.drift = rnd(.12, .4);
      s.userData.phase = rnd(0, 6.3);
      s.material.rotation = rnd(0, 6.3);
      this.group.add(s);
      this.cards.push(s);
    }
    while (this.cards.length > target) {
      const s = this.cards.pop();
      this.group.remove(s);
      s.material.dispose();
    }
  }
  update(dt, time, playerPos) {
    for (const s of this.cards) {
      s.position.x += Math.sin(time * .05 + s.userData.phase) * s.userData.drift * dt * 3;
      s.position.z += Math.cos(time * .04 + s.userData.phase) * s.userData.drift * dt * 3;
      if (playerPos) {
        // keep haze centred on the player so the fog never runs out
        const dx = s.position.x - playerPos.x, dz = s.position.z - playerPos.z;
        if (Math.abs(dx) > 70) s.position.x -= Math.sign(dx) * 140;
        if (Math.abs(dz) > 70) s.position.z -= Math.sign(dz) * 140;
      }
    }
  }
  dispose() {
    for (const s of this.cards) { this.group.remove(s); s.material.dispose(); }
    this.cards = [];
    this.scene.remove(this.group);
  }
}

/* ---------------------------------------------- contact shadows + culling */
let SHADOW_TEX = null;
export function contactShadowTexture() {
  if (SHADOW_TEX) return SHADOW_TEX;
  const S = 64;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(.55, 'rgba(0,0,0,0.32)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  SHADOW_TEX = new THREE.CanvasTexture(c);
  SHADOW_TEX.colorSpace = THREE.SRGBColorSpace;
  return SHADOW_TEX;
}
export function makeContactShadow(scale = 1.2, opacity = .55) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({
    map: contactShadowTexture(), transparent: true, opacity,
    depthWrite: false, color: 0x000000, blending: THREE.NormalBlending,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.scale.setScalar(scale);
  m.position.y = .03;
  m.renderOrder = 1;
  return m;
}

/** Simple distance culler for decorative props (WebGL has no occlusion queries). */
export class DistanceCuller {
  constructor() { this.items = []; }
  add(obj, maxDist) { this.items.push({ obj, maxDist, visible: true }); }
  update(cameraPos) {
    for (const it of this.items) {
      const d = it.obj.position.distanceToSquared(cameraPos);
      const want = d < it.maxDist * it.maxDist;
      if (want !== it.visible) { it.visible = want; it.obj.visible = want; }
    }
  }
  clear() { this.items = []; }
}

export const GFX = {
  material, texSet, buildSky, PostFX, Vfx, Debris, VolumetricHaze, DistanceCuller,
  makeContactShadow, makeHazeTexture, setNormalStrength, disposeMaterials,
};
export default GFX;
