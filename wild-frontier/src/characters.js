/* ============================================================================
   WILD FRONTIER — character & weapon models
   ----------------------------------------------------------------------------
   Jointed, rounded, low-poly-but-organic rigs built from capsules, lathes and
   tori instead of boxes. Each joint group is baked into as few meshes as its
   materials allow (BufferGeometryUtils.mergeGeometries) so a fully jointed
   survivor costs ~12 draw calls instead of ~45.

   Limb API (animatable):
     userData.limbs = {
       hips, chest, head,
       armL, armR, foreArmL, foreArmR,
       thighL, thighR, shinL, shinR,
       coat, core, jaw
     }
   ========================================================================== */
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';

let SHADOWS = true;
export function setCharacterShadows(on) { SHADOWS = !!on; }

function std(color, roughness = .85, metalness = 0, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({
    color, roughness, metalness, envMapIntensity: .95,
  }, extra));
}

function part(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = SHADOWS;
  m.receiveShadow = false;
  return m;
}

/** Merge all direct-mesh children of a joint into one mesh per material. */
// Merge every mesh inside a joint into as few draw calls as possible:
// per-joint vertex-coloured geometry in 2 material classes (cloth/skin, metal).
// Emissive parts stay separate so they can pulse at runtime.
const VC_MATS = {};
function vcMat(kind) {
  if (VC_MATS[kind]) return VC_MATS[kind];
  VC_MATS[kind] = kind === 'metal'
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .82, envMapIntensity: 1.15 })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: .04, envMapIntensity: .9 });
  return VC_MATS[kind];
}
function isEmissive(mat) {
  return !!(mat && mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > .05 && (mat.emissiveIntensity ?? 1) > .2);
}
function colorize(g, color) {
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
function bake(joint) {
  const kids = joint.children.filter(c => c.isMesh && !c.userData.keep);
  if (!kids.length) return joint;
  const buckets = new Map();
  for (const m of kids) {
    m.updateMatrix();
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrix);
    // mergeGeometries needs identical attribute sets
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    const mat = m.material;
    if (isEmissive(mat) || !mat.isMeshStandardMaterial) {
      if (!buckets.has(mat)) buckets.set(mat, { geos: [], mat });
      buckets.get(mat).geos.push(g);
      continue;
    }
    const kind = (mat.metalness ?? 0) > .45 ? 'metal' : 'cloth';
    colorize(g, mat.color || new THREE.Color(0xffffff));
    if (!buckets.has(kind)) buckets.set(kind, { geos: [], mat: vcMat(kind) });
    buckets.get(kind).geos.push(g);
  }
  for (const m of kids) joint.remove(m);
  for (const [, { geos, mat }] of buckets) {
    let merged = null;
    try {
      merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    } catch (e) {
      merged = null;
    }
    if (merged) {
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = SHADOWS;
      joint.add(mesh);
    } else {
      for (const g of geos) {
        const mesh = new THREE.Mesh(g, mat);
        mesh.castShadow = SHADOWS;
        joint.add(mesh);
      }
    }
  }
  return joint;
}

// Second pass: bake every group that still holds loose meshes (skirt, hat, gun…)
function bakeAll(root) {
  const groups = [];
  root.traverse(o => { if (o.isGroup && o.children.some(c => c.isMesh && !c.userData.keep)) groups.push(o); });
  for (const g of groups) bake(g);
  return root;
}

/** Cone with a torn, uneven hem — used for coats. */
function raggedSkirt(topR, bottomR, height, segments, jitter, mat) {
  const geo = new THREE.CylinderGeometry(topR, bottomR, height, segments, 2, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < -height * 0.35) {
      const x = pos.getX(i), z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const ragged = Math.sin(ang * 5.3) * .5 + Math.sin(ang * 11.7) * .3 + Math.sin(ang * 23.1) * .2;
      pos.setY(i, y + ragged * jitter + (Math.random() - .5) * jitter * .6);
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/* ================================== HUNTER =============================== */
export function buildHunter(opts = {}) {
  const coat = std(opts.coat ?? 0x1b1b21, .93, .04);
  const coatDark = std(opts.coatDark ?? 0x101014, .95, .03);
  const leather = std(opts.leather ?? 0x3f2c1c, .72, .12);
  const skin = std(0xc09a78, .78, 0);
  const dark = std(0x0a0a0d, .8, .25);
  const metal = std(0x9aa2ab, .28, .96);
  const brass = std(0xb08a3c, .35, .85);
  const scarfMat = std(opts.scarf ?? 0x5a1a1a, .95, 0);

  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips);

  // pelvis + belt + skirt
  hips.add(part(new THREE.CylinderGeometry(.17, .195, .24, 12), coat, 0, 0, 0));
  hips.add(part(new THREE.TorusGeometry(.195, .032, 8, 18), leather, 0, .07, 0, Math.PI / 2));
  hips.add(part(new THREE.BoxGeometry(.1, .085, .035), brass, 0, .07, .2));
  hips.add(part(new THREE.BoxGeometry(.11, .13, .07), leather, .17, -.02, .12, 0, .4, 0));
  hips.add(part(new THREE.BoxGeometry(.09, .11, .06), leather, -.16, -.03, .1, 0, -.3, 0));
  const skirt = raggedSkirt(.21, .42, .78, 16, .1, coat);
  skirt.position.y = -.3;
  skirt.material.side = THREE.DoubleSide;
  hips.add(skirt);

  // chest
  const chest = new THREE.Group(); chest.position.y = .22; hips.add(chest);
  chest.add(part(new THREE.CapsuleGeometry(.19, .3, 6, 14), coat, 0, .16, 0));
  chest.add(part(new THREE.CylinderGeometry(.21, .225, .5, 16, 1, true), coat, 0, .14, 0));
  chest.add(part(new THREE.SphereGeometry(.115, 14, 10), coat, .215, .34, 0));   // shoulders
  chest.add(part(new THREE.SphereGeometry(.115, 14, 10), coat, -.215, .34, 0));
  chest.add(part(new THREE.CylinderGeometry(.11, .085, .1, 12, 1, true), coatDark, 0, .44, 0)); // collar
  chest.add(part(new THREE.TorusGeometry(.075, .022, 6, 14), brass, .12, .2, .16, .2, 0, .6));   // strap
  chest.add(part(new THREE.BoxGeometry(.07, .1, .05), leather, -.13, .05, .17, 0, 0, .2));      // pouch

  // scarf
  chest.add(part(new THREE.TorusGeometry(.1, .045, 8, 16), scarfMat, 0, .43, 0, Math.PI / 2));
  const tail = part(new THREE.BoxGeometry(.1, .3, .03), scarfMat, .02, .3, -.13, .35, 0, .1);
  chest.add(tail);

  // head
  const head = new THREE.Group(); head.position.y = .52; chest.add(head);
  head.add(part(new THREE.CylinderGeometry(.055, .06, .1, 10), skin, 0, -.04, 0));
  const skull = part(new THREE.SphereGeometry(.115, 16, 12), skin, 0, .08, .005);
  skull.scale.set(1, 1.12, 1.02);
  head.add(skull);
  head.add(part(new THREE.BoxGeometry(.115, .06, .1), skin, 0, .0, .03));       // jaw
  head.add(part(new THREE.ConeGeometry(.028, .055, 8), skin, 0, .055, .115, Math.PI / 2)); // nose
  head.add(part(new THREE.SphereGeometry(.03, 8, 6), skin, .112, .07, 0));
  head.add(part(new THREE.SphereGeometry(.03, 8, 6), skin, -.112, .07, 0));
  // shades
  const lensMat = std(0x05050a, .18, .5);
  const lensL = part(new THREE.SphereGeometry(.042, 12, 8), lensMat, .045, .1, .105);
  lensL.scale.set(1.15, .85, .5);
  const lensR = lensL.clone(); lensR.position.x = -.045;
  head.add(lensL, lensR, part(new THREE.BoxGeometry(.04, .012, .02), lensMat, 0, .1, .11));
  head.add(part(new THREE.TorusGeometry(.098, .008, 5, 16), dark, 0, .1, 0, Math.PI / 2));
  // hat
  const brimR = part(new THREE.CylinderGeometry(.3, .32, .016, 22), leather, 0, .21, .01);
  brimR.rotation.z = .04;
  head.add(brimR);
  head.add(part(new THREE.CylinderGeometry(.115, .142, .17, 16), leather, 0, .3, 0));
  head.add(part(new THREE.TorusGeometry(.143, .012, 6, 18), dark, 0, .235, 0, Math.PI / 2));
  head.add(part(new THREE.SphereGeometry(.02, 6, 6), brass, 0, .245, .142));
  // hair at nape
  head.add(part(new THREE.ConeGeometry(.09, .13, 8), std(0x241811, .95, 0), 0, .02, -.1, 1.9));

  // arms
  const makeArm = (side) => {
    const sign = side === 'L' ? -1 : 1;
    const arm = new THREE.Group();
    arm.position.set(.225 * sign, .34, 0);
    arm.add(part(new THREE.CylinderGeometry(.058, .05, .3, 10), coat, 0, -.15, 0));
    const fore = new THREE.Group();
    fore.position.y = -.3;
    fore.add(part(new THREE.CylinderGeometry(.05, .043, .28, 10), coat, 0, -.14, 0));
    fore.add(part(new THREE.CylinderGeometry(.047, .05, .05, 10), leather, 0, -.29, 0)); // cuff
    fore.add(part(new THREE.BoxGeometry(.075, .1, .1), leather, 0, -.35, .01));          // glove
    arm.add(fore);
    bake(arm);
    return { arm, fore };
  };
  const L = makeArm('L'), R = makeArm('R');
  chest.add(L.arm, R.arm);

  // legs
  const makeLeg = (side) => {
    const sign = side === 'L' ? -1 : 1;
    const thigh = new THREE.Group();
    thigh.position.set(.1 * sign, -.02, 0);
    thigh.add(part(new THREE.CylinderGeometry(.085, .072, .42, 10), coat, 0, -.21, 0));
    const shin = new THREE.Group();
    shin.position.y = -.42;
    shin.add(part(new THREE.CylinderGeometry(.07, .055, .38, 10), coatDark, 0, -.19, 0));
    // boot: shaft + foot + sole
    shin.add(part(new THREE.CylinderGeometry(.072, .078, .16, 10), leather, 0, -.36, 0));
    shin.add(part(new THREE.BoxGeometry(.105, .09, .24), leather, 0, -.46, .04));
    shin.add(part(new THREE.BoxGeometry(.11, .03, .26), dark, 0, -.5, .04));
    shin.add(part(new THREE.SphereGeometry(.055, 8, 6), leather, 0, -.45, .14));
    thigh.add(shin);
    bake(thigh);
    return { thigh, shin };
  };
  const LL = makeLeg('L'), RL = makeLeg('R');
  hips.add(LL.thigh, RL.thigh);

  // rifle in the right hand
  const gun = new THREE.Group();
  gun.add(part(new THREE.CylinderGeometry(.016, .016, .78, 8), metal, 0, 0, -.24, Math.PI / 2));
  gun.add(part(new THREE.BoxGeometry(.05, .07, .2), metal, 0, -.01, -.02));
  gun.add(part(new THREE.BoxGeometry(.045, .1, .06), leather, 0, -.07, -.02));
  const stock = part(new THREE.BoxGeometry(.045, .07, .3), leather, 0, -.01, .18);
  stock.rotation.x = -.08;
  gun.add(stock);
  gun.add(part(new THREE.BoxGeometry(.02, .03, .03), metal, 0, .05, -.5));  // sight
  gun.position.set(0, -.36, .06);
  gun.rotation.x = .15;
  R.fore.add(gun);

  bake(hips); bake(chest); bake(head);
  root.add(hips);
  bakeAll(root);
  root.userData = {
    limbs: {
      hips, chest, head, coat: skirt,
      armL: L.arm, armR: R.arm, foreArmL: L.fore, foreArmR: R.fore,
      thighL: LL.thigh, thighR: RL.thigh, shinL: LL.shin, shinR: RL.shin,
    },
    gun,
  };
  return root;
}

/* ================================= ZOMBIES =============================== */
const ZCOLS = {
  normal: { flesh: 0x7d9a5a, cloth: 0x3d4a30, eye: 0xff2b2b },
  fast: { flesh: 0x94a45e, cloth: 0x4a4426, eye: 0xff5522 },
  heavy: { flesh: 0x6c7a52, cloth: 0x33362e, eye: 0xff3311 },
  armored: { flesh: 0x7a8a60, cloth: 0x2f3a34, eye: 0xff8844 },
  exploding: { flesh: 0xa26a4a, cloth: 0x4a2a22, eye: 0xffaa00 },
  mutated: { flesh: 0x8a5a8a, cloth: 0x3a2340, eye: 0xff22ff },
  boss: { flesh: 0x8e3a30, cloth: 0x2a1414, eye: 0xff2200 },
};

export function buildZombie(type = 'normal', scale = 1, opts = {}) {
  const c = ZCOLS[type] || ZCOLS.normal;
  const flesh = std(opts.skin ?? c.flesh, .95, 0);
  const cloth = std(opts.cloth ?? c.cloth, 1, 0);
  const bone = std(0xd8d2bf, .8, 0);
  const eyeMat = new THREE.MeshBasicMaterial({ color: c.eye });
  const blood = std(0x5c1210, .7, 0);
  const metal = std(0x8b9098, .35, .9);
  const heavy = type === 'heavy', boss = type === 'boss', fast = type === 'fast';
  const wide = heavy || boss ? 1.3 : fast ? .88 : 1;

  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = .84; root.add(hips);
  hips.add(part(new THREE.CylinderGeometry(.16 * wide, .18 * wide, .22, 10), cloth, 0, 0, 0));
  if (heavy || boss) hips.add(part(new THREE.SphereGeometry(.26 * wide, 12, 10), cloth, 0, .04, .02));

  // hunched chest
  const chest = new THREE.Group(); chest.position.y = .2; chest.rotation.x = .26; hips.add(chest);
  chest.add(part(new THREE.CapsuleGeometry(.17 * wide, .26, 5, 12), flesh, 0, .16, 0));
  // torn shirt fragment
  chest.add(part(new THREE.CylinderGeometry(.18 * wide, .16 * wide, .2, 12, 1, true), cloth, 0, .06, 0));
  // ribs
  for (let i = 0; i < 3; i++) {
    chest.add(part(new THREE.TorusGeometry(.085 + i * .012, .012, 5, 12), bone, 0, .1 + i * .06, .1, Math.PI / 2, 0, 0));
  }
  chest.add(part(new THREE.SphereGeometry(.1 * wide, 10, 8), cloth, .17 * wide, .32, 0));
  chest.add(part(new THREE.SphereGeometry(.1 * wide, 10, 8), cloth, -.17 * wide, .32, 0));

  // head, tilted and drooping
  const head = new THREE.Group(); head.position.y = .46; head.rotation.set(-.15, .1, .18); chest.add(head);
  head.add(part(new THREE.CylinderGeometry(.05, .06, .09, 8), flesh, 0, -.03, 0));
  const skull = part(new THREE.SphereGeometry(.11, 14, 10), flesh, 0, .08, .01);
  skull.scale.set(1, 1.08, 1.12);
  head.add(skull);
  const jaw = new THREE.Group(); jaw.position.set(0, .03, .04); head.add(jaw);
  jaw.add(part(new THREE.BoxGeometry(.1, .045, .07), flesh, 0, -.02, .04, .25));
  jaw.add(part(new THREE.BoxGeometry(.08, .012, .05), bone, 0, -.045, .06));
  head.add(part(new THREE.SphereGeometry(.024, 8, 6), eyeMat, .045, .1, .095));
  head.add(part(new THREE.SphereGeometry(.024, 8, 6), eyeMat, -.045, .1, .095));
  head.add(part(new THREE.SphereGeometry(.016, 6, 5), eyeMat, 0, .115, .1, 0, 0, 0));
  head.add(part(new THREE.SphereGeometry(.028, 8, 6), blood, .07, .05, .07));

  // arms: hanging forward, elbows bent
  const makeArm = (side) => {
    const sign = side === 'L' ? -1 : 1;
    const arm = new THREE.Group();
    arm.position.set(.2 * wide * sign, .3, 0);
    arm.rotation.set(-1.15, 0, .12 * sign);
    arm.add(part(new THREE.CylinderGeometry(.05, .043, .3, 8), flesh, 0, -.15, 0));
    const fore = new THREE.Group();
    fore.position.y = -.3;
    fore.rotation.x = -.55;
    fore.add(part(new THREE.CylinderGeometry(.043, .036, .3, 8), flesh, 0, -.15, 0));
    // claw
    for (let i = 0; i < 3; i++) {
      fore.add(part(new THREE.ConeGeometry(.012, .09, 5), bone, (i - 1) * .028, -.34, .01, Math.PI, 0, 0));
    }
    fore.add(part(new THREE.BoxGeometry(.07, .06, .07), flesh, 0, -.3, 0));
    arm.add(fore);
    bake(arm);
    return { arm, fore };
  };
  const L = makeArm('L'), R = makeArm('R');
  chest.add(L.arm, R.arm);

  // legs: splayed, knees bent
  const makeLeg = (side) => {
    const sign = side === 'L' ? -1 : 1;
    const thigh = new THREE.Group();
    thigh.position.set(.09 * wide * sign, -.02, 0);
    thigh.rotation.z = .06 * sign;
    thigh.add(part(new THREE.CylinderGeometry(.075, .065, .4, 8), cloth, 0, -.2, 0));
    const shin = new THREE.Group();
    shin.position.y = -.4;
    shin.rotation.x = .18;
    shin.add(part(new THREE.CylinderGeometry(.062, .05, .38, 8), flesh, 0, -.19, 0));
    shin.add(part(new THREE.BoxGeometry(.09, .07, .2), cloth, 0, -.42, .04));
    thigh.add(shin);
    bake(thigh);
    return { thigh, shin };
  };
  const LL = makeLeg('L'), RL = makeLeg('R');
  hips.add(LL.thigh, RL.thigh);

  // type-specific silhouettes
  let core = null;
  if (type === 'armored') {
    chest.add(part(new THREE.CylinderGeometry(.19, .185, .26, 10, 1, true), metal, 0, .18, 0));
    chest.add(part(new THREE.SphereGeometry(.13, 12, 10), metal, 0, .44, .01));
    chest.add(part(new THREE.BoxGeometry(.3, .12, .06), metal, 0, .06, .14));
    // glowing visor slit so armoured units read at a distance
    const visorMat = new THREE.MeshStandardMaterial({ color: 0xff7a22, emissive: 0xff5500, emissiveIntensity: 2.4, roughness: .4 });
    core = part(new THREE.BoxGeometry(.17, .028, .03), visorMat, 0, .46, .12);
    core.userData.keep = true; core.name = 'glowCore';
    chest.add(core);
  }
  if (type === 'exploding') {
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xff4d10, emissive: 0xff3a00, emissiveIntensity: 2.2, roughness: .4 });
    core = part(new THREE.SphereGeometry(.12, 12, 10), coreMat, 0, .16, .11);
    core.userData.keep = true; core.name = 'glowCore';
    chest.add(core);
    const glow = new THREE.PointLight(0xff5a10, 1.6, 7, 2);
    glow.position.set(0, .16, .12);
    chest.add(glow);
  }
  if (type === 'mutated' || boss) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      chest.add(part(new THREE.ConeGeometry(.03, .22, 5), bone, Math.cos(a) * .12, .28, Math.sin(a) * .1, .5, a, 0));
    }
    // extra vestigial arm
    const extra = new THREE.Group();
    extra.position.set(.02, .1, -.14);
    extra.rotation.set(-.9, 0, .5);
    extra.add(part(new THREE.CylinderGeometry(.04, .03, .26, 7), flesh, 0, -.13, 0));
    extra.add(part(new THREE.SphereGeometry(.035, 8, 6), flesh, 0, -.28, 0));
    bake(extra);
    chest.add(extra);
    // pulsing pustule core
    const pusMat = new THREE.MeshStandardMaterial({ color: 0xb44dff, emissive: 0x7a1fb0, emissiveIntensity: 2.2, roughness: .35 });
    core = part(new THREE.SphereGeometry(.085, 10, 8), pusMat, .06, .2, .12);
    core.userData.keep = true; core.name = 'glowCore';
    chest.add(core);
  }
  if (boss) {
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xff2a00, emissive: 0xaa1100, emissiveIntensity: 2.6, roughness: .35 });
    core = part(new THREE.SphereGeometry(.16, 14, 12), coreMat, 0, .17, .13);
    core.userData.keep = true; core.name = 'glowCore';
    chest.add(core);
    const glow = new THREE.PointLight(0xff3311, 2.6, 14, 2);
    glow.position.set(0, .2, .1);
    chest.add(glow);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      head.add(part(new THREE.ConeGeometry(.028, .2, 5), bone, Math.cos(a) * .1, .16, Math.sin(a) * .09, .35, a, 0));
    }
  }

  bake(chest); bake(head); bake(hips);
  root.add(hips);
  bakeAll(root);
  root.scale.setScalar(scale);
  root.userData = {
    coreMat: core ? core.material : null,
    limbs: {
      hips, chest, head, jaw,
      armL: L.arm, armR: R.arm, foreArmL: L.fore, foreArmR: R.fore,
      thighL: LL.thigh, thighR: RL.thigh, shinL: LL.shin, shinR: RL.shin,
      core,
    },
  };
  return root;
}

/* ============================ FIRST-PERSON WEAPON ======================== */
export function buildViewWeapon(id) {
  const metal = std(0x2b2d33, .34, .92);
  const steel = std(0x9aa2ab, .22, .98);
  const wood = std(0x4d3623, .68, .05);
  const polymer = std(0x14141a, .6, .15);
  const glove = std(0x2a2118, .85, .05);
  const sleeve = std(0x1b1b21, .93, .04);

  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = part(geo, mat, x, y, z, rx, ry, rz);
    m.castShadow = false;
    g.add(m);
    return m;
  };

  if (id === 'melee') {
    add(new THREE.BoxGeometry(.012, .52, .07), steel, 0, .18, -.22, .45);
    add(new THREE.BoxGeometry(.028, .05, .09), metal, 0, -.02, -.02);
    add(new THREE.CylinderGeometry(.022, .026, .16, 8), polymer, 0, -.1, .02, .15);
  } else {
    const long = { sniper: 1.0, mg: .86, shotgun: .8, rifle: .72, pistol: .34 }[id] ?? .6;
    // receiver / body
    add(new THREE.BoxGeometry(.062, .085, long * .55), metal, 0, 0, -.18);
    // rounded handguard
    add(new THREE.CylinderGeometry(.032, .034, long * .5, 10), polymer, 0, .012, -.18 - long * .3, Math.PI / 2);
    // barrel
    add(new THREE.CylinderGeometry(.015, .015, long * .55, 8), steel, 0, .012, -.3 - long * .45, Math.PI / 2);
    add(new THREE.CylinderGeometry(.024, .02, .06, 8), metal, 0, .012, -.3 - long * .72, Math.PI / 2);
    // grip + trigger guard
    add(new THREE.BoxGeometry(.045, .16, .06), polymer, 0, -.11, .02, .28);
    add(new THREE.TorusGeometry(.034, .008, 5, 10, Math.PI), metal, 0, -.06, -.03, Math.PI / 2, 0, 0);
    // stock
    if (id !== 'pistol') {
      add(new THREE.BoxGeometry(.05, .075, .26), id === 'shotgun' ? wood : polymer, 0, -.012, .12);
      add(new THREE.BoxGeometry(.055, .1, .05), polymer, 0, -.02, .235);
    }
    if (id === 'rifle' || id === 'mg') {
      add(new THREE.BoxGeometry(.05, .2, .07), polymer, 0, -.14, -.12, .16);
      if (id === 'mg') add(new THREE.CylinderGeometry(.045, .045, .2, 10), metal, 0, -.02, -.1, Math.PI / 2);
    }
    if (id === 'shotgun') {
      add(new THREE.CylinderGeometry(.026, .026, .34, 8), polymer, 0, -.028, -.42, Math.PI / 2);
      add(new THREE.BoxGeometry(.05, .045, .22), wood, 0, -.045, -.4);
    }
    if (id === 'sniper') {
      add(new THREE.CylinderGeometry(.028, .03, .34, 10), polymer, 0, .085, -.24, Math.PI / 2);
      add(new THREE.CylinderGeometry(.035, .035, .03, 10), metal, 0, .085, -.41, Math.PI / 2);
      add(new THREE.BoxGeometry(.04, .03, .05), metal, 0, .085, -.06);
    }
    if (id === 'pistol') {
      add(new THREE.CylinderGeometry(.035, .035, .05, 12), metal, 0, .0, -.06, Math.PI / 2);
      add(new THREE.BoxGeometry(.05, .12, .05), polymer, 0, -.1, .01, .25);
    }
  }
  // right hand gripping, left hand supporting
  add(new THREE.BoxGeometry(.07, .09, .1), glove, .01, -.1, -.02, .25);
  add(new THREE.CylinderGeometry(.045, .04, .16, 8), sleeve, .03, -.16, .07, .35);
  if (id !== 'pistol' && id !== 'melee') {
    add(new THREE.BoxGeometry(.07, .08, .1), glove, -.02, -.06, -.34);
    add(new THREE.CylinderGeometry(.04, .036, .18, 8), sleeve, -.09, -.13, -.24, .8, 0, .5);
  }

  bakeAll(g);
  g.scale.setScalar(.85);
  return g;
}

export default { buildHunter, buildZombie, buildViewWeapon, setCharacterShadows, bakeAll };
