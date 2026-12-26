// terrain.js — the island heightfield. ONE analytic function is the single source of
// truth for: terrain mesh, player/enemy ground physics, minimap, placement and the
// printed map in tools/generate_assets.py. Change it here, everything follows.
export const WATER_Y = 0.0;
export const ISLAND_SIZE = 440;
export const UNDERGROUND_Y = -60;          // Heart Chamber floor (teleport arena)
export const UNDERGROUND_R = 58;

function clamp(v,a,b){ return Math.max(a, Math.min(b,v)); }
function smooth(a,b,x){ const t = clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); }
function lerp(a,b,t){ return a+(b-a)*t; }
export function mulberry32(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
// deterministic value-noise-ish fbm from sin hashing (cheap, no tables)
export function noise2(x,z){
  let v = Math.sin(x*0.045+1.7)*Math.cos(z*0.05-0.6)*0.55
        + Math.sin(x*0.11-2.1)*Math.cos(z*0.09+1.2)*0.30
        + Math.sin(x*0.23+0.4)*Math.cos(z*0.21+2.8)*0.15;
  return v; // ~[-1,1]
}
function gauss(x,z,cx,cz,sigma){ const dx=x-cx,dz=z-cz; return Math.exp(-(dx*dx+dz*dz)/(2*sigma*sigma)); }

// River: from the mountain lake, south-east to the sea. Polyline sampled once.
export const RIVER_PTS = [];
for(let i=0;i<=60;i++){
  const t=i/60;
  RIVER_PTS.push({ x:-18 + t*92 + Math.sin(t*9.0)*13, z:-64 + t*178 });
}
export function riverDist(x,z){
  let m=1e9;
  for(let i=0;i<RIVER_PTS.length-1;i++){
    const a=RIVER_PTS[i], b=RIVER_PTS[i+1];
    const abx=b.x-a.x, abz=b.z-a.z, apx=x-a.x, apz=z-a.z;
    const t=clamp((apx*abx+apz*abz)/Math.max(1e-6,(abx*abx+abz*abz)),0,1);
    const dx=apx-abx*t, dz=apz-abz*t, d=dx*dx+dz*dz;
    if(d<m)m=d;
  }
  return Math.sqrt(m);
}

// Flat building sites (structures sit level). baseH resolved from raw height.
export const SITES = [
  { id:'beachCamp',  x:58,  z:100, r:18 },
  { id:'shipwreck',  x:68,  z:112, r:12 },
  { id:'oldHouse',   x:-48, z:18,  r:13 },
  { id:'military',   x:95,  z:-55, r:26 },
  { id:'research',   x:38,  z:-98, r:17 },
  { id:'tower',      x:-12, z:-122,r:11 },
  { id:'ruins',      x:-85, z:25,  r:24 },
  { id:'mountainCave',x:-40,z:-110,r:12 },
  { id:'heartFissure',x:-58,z:72,  r:15 },
  { id:'darkShrine', x:-98, z:-52, r:12 },
];
function rawHeight(x,z){
  const d = Math.hypot(x,z);
  const fall = clamp(1 - d/185, 0, 1);
  let h = Math.pow(fall,1.55)*17;
  // northern mountain massif
  h += 34 * gauss(x,z,-20,-85,40) * (0.35+0.65*fall);
  h += 13 * gauss(x,z,-52,-108,26);
  // rolling hills
  h += 6 * gauss(x,z,70,-35,36);
  h += 5 * gauss(x,z,78,45,34);
  h += 5 * gauss(x,z,-88,42,32);
  h += 3.5 * gauss(x,z,-120,-70,30);
  // general undulation (suppressed on beach)
  const und = noise2(x,z) * (2.2 + 3.5*fall);
  h += und * smooth(2,9,h);
  // volcanic rise around the Heart fissure (south-west)
  h += 4.5 * gauss(x,z,-62,68,20);
  // go under water offshore
  h -= smooth(158,205,d)*9;
  h -= 2.2;
  // carve the river channel (deeper where land is higher)
  const rd = riverDist(x,z);
  const carve = (1-smooth(0,10,rd)) * clamp(0.55 + h*0.10, 0.6, 3.4);
  h -= carve;
  return h;
}
// Eroded heightfield grid (Terrain3D-style thermal erosion baked at load):
// rawHeight is sampled onto a grid, relaxed with talus-limited transfers so steep
// faces shed scree/gullies instead of staying analytic-smooth. The river channel
// and deep seabed are protected. groundHeight() then bilinear-samples this grid.
const GN=384, GCELL=440/(GN-1);
const hgrid=new Float32Array(GN*GN);
for(let j=0;j<GN;j++) for(let i=0;i<GN;i++) hgrid[j*GN+i]=rawHeight(-220+i*GCELL,-220+j*GCELL);
{
  const prot=new Uint8Array(GN*GN);
  for(let j=0;j<GN;j++) for(let i=0;i<GN;i++){ const k=j*GN+i;
    if(hgrid[k]<-3||riverDist(-220+i*GCELL,-220+j*GCELL)<7) prot[k]=1; }
  const delta=new Float32Array(GN*GN); const TALUS=0.85, RATE=0.22;
  const move=(k,nk)=>{ if(prot[nk])return; const diff=hgrid[k]-hgrid[nk];
    if(diff>TALUS){ const mv=(diff-TALUS)*RATE; delta[k]-=mv; delta[nk]+=mv; } };
  for(let it=0;it<4;it++){
    delta.fill(0);
    for(let j=1;j<GN-1;j++) for(let i=1;i<GN-1;i++){
      const k=j*GN+i; if(prot[k]) continue;
      move(k,k+1); move(k,k-1); move(k,k+GN); move(k,k-GN);
    }
    for(let k=0;k<GN*GN;k++) hgrid[k]+=delta[k];
  }
}
function gridSample(x,z){
  const gx=clamp((x+220)/GCELL,0,GN-1.001), gz=clamp((z+220)/GCELL,0,GN-1.001);
  const ix=gx|0, iz=gz|0, fx=gx-ix, fz=gz-iz, a=iz*GN+ix;
  return (hgrid[a]*(1-fx)+hgrid[a+1]*fx)*(1-fz)+(hgrid[a+GN]*(1-fx)+hgrid[a+GN+1]*fx)*fz;
}
for(const s of SITES){ s.baseH = Math.max(gridSample(s.x,s.z), s.id==='beachCamp'||s.id==='shipwreck' ? 1.1 : 0.4); }

export function groundHeight(x,z){
  let h = gridSample(x,z);
  for(const s of SITES){
    const d = Math.hypot(x-s.x, z-s.z);
    if(d < s.r*1.6){
      const t = smooth(s.r*0.55, s.r*1.35, d);
      h = lerp(s.baseH, h, t);
    }
  }
  return h;
}
export function groundHeightZone(x,z,zone){
  if(zone==='underground'){
    const d=Math.hypot(x,z);
    return UNDERGROUND_Y + noise2(x*0.4,z*0.4)*0.25 - smooth(48,58,d)*3;
  }
  return groundHeight(x,z);
}
export function slopeAt(x,z,zone='surface'){
  const e=1.2;
  const dx=groundHeightZone(x+e,z,zone)-groundHeightZone(x-e,z,zone);
  const dz=groundHeightZone(x,z+e,zone)-groundHeightZone(x,z-e,zone);
  return Math.hypot(dx,dz)/(2*e);
}

export const REGIONS = [
  { id:'beach',    name:'Shipwreck Beach',       diff:'Easy',    x:62,  z:100, r:34 },
  { id:'forest',   name:'Green Forest',          diff:'Easy',    x:45,  z:-5,  r:42 },
  { id:'river',    name:'River Valley',          diff:'Easy',    x:35,  z:48,  r:36 },
  { id:'dark',     name:'Dark Forest',           diff:'Medium',  x:-95, z:-45, r:46 },
  { id:'mountain', name:'Mountain Region',       diff:'Medium',  x:-20, z:-88, r:48 },
  { id:'military', name:'Abandoned Military Base',diff:'Hard',   x:95,  z:-55, r:32 },
  { id:'ruins',    name:'Ancient Ruins',         diff:'Hard',    x:-85, z:25,  r:34 },
  { id:'heart',    name:'Heart Chamber (underground)', diff:'Extreme', x:-58, z:72, r:26 },
];
export function regionAt(x,z,zone){
  if(zone==='underground') return REGIONS[7];
  let best=null, bd=1e9;
  for(const r of REGIONS){ const d=Math.hypot(x-r.x,z-r.z); if(d<bd){bd=d;best=r;} }
  return best;
}
export function discoveryText(r){ return `${r.name} — ${r.diff}`; }
