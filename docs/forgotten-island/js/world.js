// world.js — builds the whole island: terrain (sand→summit), ocean, sky/sun/moon,
// vegetation, shipwreck, house, military base, research station, radio tower,
// ruins, caves, the underground Heart Chamber, resource nodes and player-built
// structures. Textures are the generated PNGs in assets/textures/.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight, groundHeightZone, slopeAt, riverDist, SITES, RIVER_PTS, WATER_Y, noise2, mulberry32, UNDERGROUND_Y } from './terrain.js';
import { ColliderGrid } from './physics.js';
import { makeTileableNoiseTexture, heightToNormalTexture } from './noise.js';

const TEX = 'assets/textures/';
function loadTex(name, rx=1, ry=1){
  const t = new THREE.TextureLoader().load(TEX+name);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(rx,ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy=4;
  return t;
}

// Full PBR material from the procedural map set: colour + normal + roughness + AO.
// All four maps share the same UV repeat so features line up pixel-for-pixel.
function pbrMaterial(name, rx, ry, opts={}){
  const base = name.replace('.png','');
  const lin = (n)=>{ const t=loadTex(`pbr/${base}_${n}.png`,rx,ry); t.colorSpace=THREE.NoColorSpace; return t; };
  const normalMap=lin('normal'), roughnessMap=lin('rough'), aoMap=lin('ao');
  aoMap.channel=0; // use the main UV set (three r160 map channels)
  void roughnessMap;
  return new THREE.MeshStandardMaterial(Object.assign({
    map:loadTex(name,rx,ry), normalMap, roughnessMap, aoMap, aoMapIntensity:0.85,
    roughness:1.0, normalScale:new THREE.Vector2(opts.ns??0.7, opts.ns??0.7),
  }, opts.extra||{}));
}

// PBR material from a Terrain3D demo texture pair (rock023 / ground037, MIT):
// downscaled albedo (JPG) + normal (PNG) in assets/textures/terrain3d/.
function terrain3dMaterial(albedo, normal, rx, ry, opts={}){
  const nT=loadTex(normal,rx,ry); nT.colorSpace=THREE.NoColorSpace;
  return new THREE.MeshStandardMaterial(Object.assign({
    map:loadTex(albedo,rx,ry), normalMap:nT,
    normalScale:new THREE.Vector2(opts.ns??0.85, opts.ns??0.85),
    roughness:opts.rough??0.95,
  }, opts.extra||{}));
}

function canvasSprite(inner, outer){
  const c=document.createElement('canvas'); c.width=c.height=128;
  const g=c.getContext('2d'); const gr=g.createRadialGradient(64,64,4,64,64,62);
  gr.addColorStop(0,inner); gr.addColorStop(1,outer);
  g.fillStyle=gr; g.fillRect(0,0,128,128);
  const t=new THREE.CanvasTexture(c); return t;
}
export const flameTex = () => canvasSprite('rgba(255,230,160,1)','rgba(255,120,20,0)');
// Alpha grass-blade card texture (crossed planes read as real tufts, not spikes)
function grassBladeTex(){
  const c=document.createElement('canvas'); c.width=c.height=128;
  const g=c.getContext('2d'); g.clearRect(0,0,128,128);
  const rng=mulberry32(4242);
  for(let i=0;i<54;i++){
    const bx=8+rng()*112, h=50+rng()*72, lean=(rng()-0.5)*48;
    g.strokeStyle=`hsl(${88+rng()*36},48%,${24+rng()*22}%)`;
    g.lineWidth=2.2+rng()*2.6; g.lineCap='round';
    g.beginPath(); g.moveTo(bx,128);
    g.quadraticCurveTo(bx+lean*0.3,128-h*0.6,bx+lean,128-h); g.stroke();
  }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; return t;
}
// Woven thatch texture for lean-to roofs (vertical straw strands)
function thatchTex(){
  const c=document.createElement('canvas'); c.width=c.height=256;
  const g=c.getContext('2d'); g.fillStyle='#7a6238'; g.fillRect(0,0,256,256);
  const rng=mulberry32(5150);
  for(let i=0;i<900;i++){
    const x=rng()*256, y=rng()*256, len=22+rng()*30;
    g.strokeStyle=`hsl(${38+rng()*16},${30+rng()*25}%,${22+rng()*26}%)`;
    g.lineWidth=1+rng()*1.6; g.beginPath(); g.moveTo(x,y); g.lineTo(x+(rng()-0.5)*5,y+len); g.stroke();
  }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(3,2); t.colorSpace=THREE.SRGBColorSpace; return t;
}
// Leaf-cluster card texture: hundreds of painted leaves, denser/brighter to the centre
function leafClusterTex(seed=99){
  const c=document.createElement('canvas'); c.width=c.height=256;
  const g=c.getContext('2d'); g.clearRect(0,0,256,256);
  const rng=mulberry32(seed);
  const pass=(n,l0,l1)=>{ for(let i=0;i<n;i++){
    const x=128+(rng()+rng()-1)*108, y=128+(rng()+rng()-1)*100;
    const len=11+rng()*13, a=rng()*Math.PI;
    g.save(); g.translate(x,y); g.rotate(a);
    g.fillStyle=`hsl(${85+rng()*42},46%,${l0+rng()*(l1-l0)}%)`;
    g.beginPath(); g.ellipse(0,0,len/2,len*0.21,0,0,7); g.fill(); g.restore();
  }};
  pass(150,15,27); pass(150,27,44); pass(60,44,56);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; return t;
}
// Soft cumulus puff sprite texture for clouds
function cloudSpriteTex(){
  const c=document.createElement('canvas'); c.width=256; c.height=128;
  const g=c.getContext('2d'); const rng=mulberry32(777);
  for(let i=0;i<30;i++){
    const x=28+rng()*200, y=46+rng()*40, r=18+rng()*30;
    const gr=g.createRadialGradient(x,y,2,x,y,r);
    gr.addColorStop(0,'rgba(255,255,255,.5)'); gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,7); g.fill();
  }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}
// Baked terrain-height texture so the ocean shader can hug the REAL shoreline
// (turquoise shallows + foam exactly where the land dips under water).
function landHeightTexture(){
  const N=256, data=new Uint8Array(N*N*4);
  for(let j=0;j<N;j++) for(let i=0;i<N;i++){
    const x=-230+460*i/(N-1), z=-230+460*j/(N-1);
    const v=Math.max(0,Math.min(255,Math.round((groundHeight(x,z)+10)/55*255)));
    const k=(j*N+i)*4; data[k]=v; data[k+1]=v; data[k+2]=v; data[k+3]=255;
  }
  const t=new THREE.DataTexture(data,N,N,THREE.RGBAFormat);
  t.magFilter=t.minFilter=THREE.LinearFilter; t.needsUpdate=true; return t;
}
export const glowTex  = () => canvasSprite('rgba(160,240,255,1)','rgba(40,140,255,0)');
export const smokeTex = () => canvasSprite('rgba(235,240,245,0.9)','rgba(235,240,245,0)');

const windUniform = { value:0 };
function windify(mat, amp=0.14){
  mat.onBeforeCompile = (sh)=>{
    sh.uniforms.uWind = windUniform;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         float ph = instanceMatrix[3][0]*0.35 + instanceMatrix[3][2]*0.41;
         transformed.x += sin(uWind*1.7+ph) * ${amp} * max(0.0, position.y);
         transformed.z += cos(uWind*1.3+ph*1.3) * ${amp*0.6} * max(0.0, position.y);
       #endif`);
  };
  return mat;
}

export function setupLights(scene){
  const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x4a6b3a, 0.75); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.left=-70; sun.shadow.camera.right=70; sun.shadow.camera.top=70; sun.shadow.camera.bottom=-70;
  sun.shadow.camera.near=1; sun.shadow.camera.far=320;
  sun.shadow.bias=-0.00035; sun.shadow.normalBias=0.18; sun.shadow.radius=2;
  scene.add(sun); scene.add(sun.target);
  const amb = new THREE.AmbientLight(0x334455, 0.35); scene.add(amb);
  // Bounce/fill light (sky+ocean bounce opposite the sun) — part of the ambient rig.
  const fill = new THREE.DirectionalLight(0xbfe3ff, 0.0);
  fill.castShadow=false; scene.add(fill); scene.add(fill.target);
  return { hemi, sun, amb, fill };
}
// Soft directional shadows (PCFSoft = 3x3 Poisson PCF kernel in three.js).
// Quality scales the shadow-map resolution; normalBias removes terrain acne.
export function configureShadows(sun, quality){
  const size = quality==='high'?2048 : quality==='medium'?1024 : 512;
  sun.castShadow = quality!=='low';
  if(sun.shadow.mapSize.x!==size){
    sun.shadow.mapSize.set(size,size);
    if(sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map=null; }
  }
  sun.shadow.normalBias = quality==='high'?0.12:0.2;
  sun.shadow.bias = quality==='high'?-0.00025:-0.0004;
  sun.shadow.radius = 2; // PCF kernel radius (soft edge spread)
}

// Sky dome shader: gradient + sun disc + moon + stars, driven by sun elevation.
export function createSky(){
  const uniforms = {
    uTop:{value:new THREE.Color(0x2f7fd0)}, uBottom:{value:new THREE.Color(0xbfe6f5)},
    uSunDir:{value:new THREE.Vector3(0,1,0)}, uSunCol:{value:new THREE.Color(0xffdf9e)},
    uMoonDir:{value:new THREE.Vector3(0,-1,0)}, uNight:{value:0}, uStorm:{value:0}, uToScreen:{value:0},
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, side:THREE.BackSide, depthWrite:false, fog:false,
    vertexShader:`varying vec3 vDir; void main(){ vDir=normalize(position);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`
      varying vec3 vDir; uniform vec3 uTop,uBottom,uSunDir,uSunCol,uMoonDir; uniform float uNight,uStorm,uToScreen;
      float hash(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      vec3 acesF(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
      vec3 lin2srgb(vec3 c){ vec3 lo=c*12.92; vec3 hi=1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-0.055; return mix(lo,hi,step(vec3(0.0031308),c)); }
      vec3 toScreen(vec3 c){ return lin2srgb(acesF(c*1.12)); }
      void main(){
        vec3 d=normalize(vDir);
        float h=clamp(d.y,0.0,1.0);
        vec3 col=mix(uBottom,uTop,pow(h,0.42));
        col=mix(col, vec3(0.32,0.36,0.42), uStorm*0.8);
        float s=max(dot(d,normalize(uSunDir)),0.0);
        col+=uSunCol*(pow(s,600.0)*3.0 + pow(s,18.0)*0.35)*(1.0-uStorm*0.92);
        col+=uSunCol*pow(s,3.0)*(1.0-h)*(1.0-uStorm*0.85)*0.30;
        col=mix(col, uBottom*0.92, smoothstep(0.0,-0.28,d.y));
        col=mix(col, uBottom*1.04, pow(1.0-h,7.0)*0.35*(1.0-uStorm*0.7));
        float m=max(dot(d,normalize(uMoonDir)),0.0);
        col+=vec3(0.75,0.82,0.95)*(pow(m,900.0)*1.6+pow(m,40.0)*0.10)*uNight;
        if(uNight>0.03 && d.y>0.0){
          vec3 cell=floor(d*220.0); float star=step(0.9985,hash(cell));
          col+=vec3(0.9)*star*uNight*smoothstep(0.02,0.25,d.y);
        }
        gl_FragColor=vec4(mix(col,toScreen(col),uToScreen),1.0);
      }`
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(850,32,18), mat);
  mesh.frustumCulled=false;
  return { mesh, uniforms };
}

export class World {
  constructor(scene){
    this.scene=scene; this.colliders=new ColliderGrid(8);
    this.nodes=[]; this.dynamics=[]; this.placed=[]; this.clouds=[]; this.harvestTrees=[];
    this.time=0;
    this.mats = {
      sand:  pbrMaterial('sand.png',60,60,{ns:0.5}),
      bark:  pbrMaterial('bark.png',1,2,{ns:0.9}),
      rock:  terrain3dMaterial('terrain3d/rock_albedo.jpg','terrain3d/rock_normal.png',2,2,{ns:0.85, extra:{flatShading:true}}),
      planks:pbrMaterial('wood_planks.png',2,2,{ns:0.55}),
      brick: pbrMaterial('stone_bricks.png',3,3,{ns:0.8}),
      metal: pbrMaterial('rusted_metal.png',2,2,{ns:0.4, extra:{metalness:0.55}}),
      canvas:pbrMaterial('canvas.png',2,2,{ns:0.3}),
      basalt:pbrMaterial('volcanic.png',3,3,{ns:1.0, extra:{flatShading:true}}),
      leaf:  new THREE.MeshStandardMaterial({ map:loadTex('palm_leaf.png'), alphaTest:0.45, side:THREE.DoubleSide, roughness:1 }),
      flame: new THREE.SpriteMaterial({ map:flameTex(), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending }),
      glow:  new THREE.SpriteMaterial({ map:glowTex(), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending }),
    };
    this.buildTerrain(); this.buildOcean(); this.buildRiver(); this.buildWaterfall();
    this.buildVegetation(); this.buildSeaStacks(); this.buildShipwreck(); this.buildOldHouse(); this.buildMilitary();
    this.buildResearch(); this.buildTower(); this.buildRuins(); this.buildCaves();
    this.buildUnderground(); this.buildClouds(); this.buildNodes(); this.buildBeacon();
  }
  groundAt(x,z,zone){ return groundHeightZone(x,z,zone); }
  reg(x,z,r,zone){ return this.colliders.add({x,z,r,zone}); }
  box(w,h,d,mat,x,y,z,ry=0,parent=this.scene){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    m.position.set(x,y,z); m.rotation.y=ry; m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
  }
  cyl(rt,rb,h,mat,x,y,z,seg=10,parent=this.scene){
    const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat);
    m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
  }

  // ---------- terrain: sand → grass → forest floor → rock → summit ----------
  buildTerrain(){
    const SEG=240, SIZE=440;
    const geo=new THREE.PlaneGeometry(SIZE,SIZE,SEG,SEG); geo.rotateX(-Math.PI/2);
    const pos=geo.attributes.position; const colors=new Float32Array(pos.count*3);
    const cSand=new THREE.Color(0xe2c88f), cWet=new THREE.Color(0xb99a68), cGrass=new THREE.Color(0x5c993c),
          cForest=new THREE.Color(0x38652a), cRock=new THREE.Color(0x767062), cDark=new THREE.Color(0x2c3a26),
          cMud=new THREE.Color(0x7d6242), cBasalt=new THREE.Color(0x3c3838), cPeak=new THREE.Color(0xbdb6a4),
          cDry=new THREE.Color(0xb0a05c), cLush=new THREE.Color(0x3d6b2a), tmp=new THREE.Color();
    // Baked vertex AO: a vertex lower than its grid neighbours sits in a hollow -> darkened.
    const heights=new Float32Array(pos.count);
    for(let i=0;i<pos.count;i++){ const h=groundHeight(pos.getX(i),pos.getZ(i)); heights[i]=h; pos.setY(i,h); }
    const STRIDE=SEG+1; const aoArr=new Float32Array(pos.count);
    for(let i=0;i<pos.count;i++){
      const ix=i%STRIDE, iy=(i/STRIDE)|0;
      let sum=0,cnt=0;
      if(ix>0){sum+=heights[i-1];cnt++;} if(ix<SEG){sum+=heights[i+1];cnt++;}
      if(iy>0){sum+=heights[i-STRIDE];cnt++;} if(iy<SEG){sum+=heights[i+STRIDE];cnt++;}
      const cavity=(sum/Math.max(1,cnt))-heights[i]; // >0 in hollows/valleys
      aoArr[i]=Math.max(0.62, Math.min(1.06, 1-cavity*0.16));
    }
    // vertex colours now carry only the baked AO (multiplied over the painted albedo)
    for(let i=0;i<pos.count;i++){ const a=aoArr[i]; colors[i*3]=a; colors[i*3+1]=a; colors[i*3+2]=a; }
    geo.setAttribute('color', new THREE.BufferAttribute(colors,3));
    geo.computeVertexNormals();
    // NOTE: no FFT-noise normal/roughness maps here — their blobby Sobel normals turned steep
    // cliffs into leopard spots. Surface detail comes from the splat layers' own PBR normals
    // (injected in-shader below) over the smooth geometric normals.
    const mat=new THREE.MeshStandardMaterial({ vertexColors:true, map:this.bakeSplatMap(), roughness:0.96 });
    // Terrain3D-style splat texturing: the baked RGBA mask (sand/grass/rock/dirt, sampled
    // through `map`) blends four repeating detail textures in-shader; world-space detail
    // octaves add near-camera grain on top. Rock areas also get lower roughness.
    const detailTex=makeTileableNoiseTexture({size:256,seed:777,octaves:4,base:0.5,amp:0.5,repeat:1});
    mat.onBeforeCompile=(sh)=>{
      sh.uniforms.uDetail={value:detailTex};
      sh.uniforms.uSandL={value:loadTex('sand.png')};
      sh.uniforms.uGrassL={value:loadTex('grass.png')};
      // Terrain3D demo PBR layers (Farook13/Terrain3D, MIT): rock023 + ground037, downscaled.
      sh.uniforms.uGroundL={value:loadTex('terrain3d/ground_albedo.jpg')};
      sh.uniforms.uRockL={value:loadTex('terrain3d/rock_albedo.jpg')};
      const dataTex=(n)=>{ const t=loadTex(n); t.colorSpace=THREE.NoColorSpace; return t; };
      sh.uniforms.uGroundN={value:dataTex('terrain3d/ground_normal.png')};
      sh.uniforms.uRockN={value:dataTex('terrain3d/rock_normal.png')};
      sh.uniforms.uDirtN={value:dataTex('pbr/forest_floor_normal.png')};
      sh.uniforms.uDirtL={value:loadTex('forest_floor.png')};
      sh.vertexShader='varying vec2 vPosXZ;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n\tvPosXZ = position.xz;');
      sh.fragmentShader=('uniform sampler2D uDetail,uSandL,uGrassL,uGroundL,uRockL,uGroundN,uRockN,uDirtN,uDirtL;\nvarying vec2 vPosXZ;\n')+sh.fragmentShader
        .replace('#include <map_fragment>',
      `#include <map_fragment>
       vec4 splatW = diffuseColor;
       float ws = max( splatW.r + splatW.g + splatW.b + splatW.a, 1e-4 );
       vec2 tuv = vMapUv * 95.0;
       vec3 grassC = mix( texture2D( uGrassL, tuv * 1.35 ).rgb,
                          texture2D( uGroundL, tuv * 1.5 ).rgb * vec3( 0.56, 1.02, 0.48 ), 0.62 );
       vec3 rockC = texture2D( uRockL, tuv * 2.2 ).rgb * vec3( 1.06, 1.0, 0.90 );
       vec3 tc = texture2D( uSandL, tuv ).rgb * splatW.r
               + grassC * splatW.g
               + rockC * splatW.b
               + texture2D( uDirtL, tuv * 1.1 ).rgb * splatW.a;
       diffuseColor.rgb = tc / ws * 1.06;
       diffuseColor.a = 1.0;
       float camd = length( vViewPosition );
       float detFade = 1.0 - smoothstep( 30.0, 110.0, camd );
       float det1 = texture2D( uDetail, vPosXZ * 0.32 ).r;
       float det2 = texture2D( uDetail, vPosXZ * 0.075 ).g;
       diffuseColor.rgb *= mix( 1.0, ( 0.88 + det1 * 0.24 ) * ( 0.93 + det2 * 0.16 ), detFade );`)
        .replace('#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
       {
         float rockW2 = splatW.b / ws;
         float grassW2 = splatW.g / ws;
         float dirtW2 = splatW.a / ws;
         float nBlend = clamp( rockW2 + grassW2 + dirtW2, 0.0, 1.0 );
         if( nBlend > 0.003 ){
           vec2 rockUv = tuv * 2.2;
           vec3 rN = texture2D( uRockN, rockUv ).rgb * 2.0 - 1.0;
           vec3 gN = texture2D( uGroundN, tuv * 1.5 ).rgb * 2.0 - 1.0;
           vec3 dN = texture2D( uDirtN, tuv * 1.8 ).rgb * 2.0 - 1.0;
           vec3 mapNt = normalize( rN * rockW2 + gN * grassW2 + dN * dirtW2 + vec3( 0.0, 0.0, 1.0 ) * nBlend );
           vec3 q0 = dFdx( - vViewPosition );
           vec3 q1 = dFdy( - vViewPosition );
           vec2 st0 = dFdx( rockUv );
           vec2 st1 = dFdy( rockUv );
           float detN = st0.s * st1.t - st0.t * st1.s;
           if( abs( detN ) > 1e-7 ){
             vec3 S = normalize( q0 * st1.t - q1 * st0.t );
             vec3 T = normalize( - q0 * st1.s + q1 * st0.s );
             vec3 Nn = normalize( normal );
             vec3 pert = normalize( S * mapNt.x + T * mapNt.y + Nn * mapNt.z );
             normal = normalize( mix( Nn, pert, nBlend * 0.85 ) );
           }
         }
       }`)
        .replace('#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
       roughnessFactor = clamp( roughnessFactor * ( 1.0 - splatW.b * 0.16 ), 0.55, 1.0 );`);
    };
    mat.customProgramCacheKey=()=>'terrain-splat';
    const m=new THREE.Mesh(geo,mat); m.receiveShadow=true; m.name='terrain'; this.scene.add(m);
    this.terrain=m;
  }

  // Baked RGBA splat mask (Terrain3D layer weights): R=sand G=grass B=rock A=dirt/forest-floor,
  // derived from height/slope/river/dryness rules over the (eroded) heightfield.
  bakeSplatMap(){
    const N=1024;
    const data=new Uint8Array(N*N*4); // DataTexture: no canvas premultiplied-alpha distortion
    const GN=256, riverG=new Float32Array(GN*GN), dryG=new Float32Array(GN*GN), nAG=new Float32Array(GN*GN);
    for(let j=0;j<GN;j++) for(let i=0;i<GN;i++){
      const x=-220+440*i/(GN-1), z=-220+440*j/(GN-1), k=j*GN+i;
      riverG[k]=riverDist(x,z);
      dryG[k]=noise2(x*0.045+31.7,z*0.045-17.3);
      nAG[k]=noise2(x*0.35,z*0.35)*0.5+0.5;
    }
    const sample=(g,x,z)=>{
      const gx=Math.max(0,Math.min(GN-1.001,(x+220)/440*(GN-1))), gz=Math.max(0,Math.min(GN-1.001,(z+220)/440*(GN-1)));
      const ix=gx|0, iz=gz|0, fx=gx-ix, fz=gz-iz, a=iz*GN+ix;
      return (g[a]*(1-fx)+g[a+1]*fx)*(1-fz)+(g[a+GN]*(1-fx)+g[a+GN+1]*fx)*fz; };
    const Hg=new Float32Array(N*N); const step=440/(N-1);
    for(let j=0;j<N;j++){ const z=-220+j*step; for(let i=0;i<N;i++) Hg[j*N+i]=groundHeight(-220+i*step,z); }
    for(let j=0;j<N;j++){
      const z=-220+j*step;
      for(let i=0;i<N;i++){
        const x=-220+i*step, k=j*N+i, h=Hg[k];
        const i0=Math.max(0,i-3), i1=Math.min(N-1,i+3), j0=Math.max(0,j-3), j1=Math.min(N-1,j+3);
        const sl=Math.hypot((Hg[j*N+i1]-Hg[j*N+i0])/((i1-i0)*step),(Hg[j1*N+i]-Hg[j0*N+i])/((j1-j0)*step));
        const rd=sample(riverG,x,z), na=sample(nAG,x,z), dryN=sample(dryG,x,z);
        const rockiness=Math.max(smoothstep(0.75,1.3,sl),smoothstep(26,38,h)*0.85);
        let wSand=1-smoothstep(2.6,4.6,h);
        let wGrass=smoothstep(2.2,4.2,h)*(1-rockiness)*(1-smoothstep(14,24,h));
        let wDirt=smoothstep(3.6,6.5,h)*(1-rockiness)*(0.45+na*0.45);
        let wRock=rockiness;
        const dry=smoothstep(0.52,0.78,dryN)*smoothstep(16,8,h)*smoothstep(1.2,3,h)*(1-rockiness);
        wGrass*=1-dry*0.7; wSand+=dry*0.55;
        if(rd<11&&h>1.0) wDirt+=(1-rd/11)*0.5;
        const milW=Math.exp(-((x-95)**2+(z+55)**2)/(2*26**2)); wDirt+=milW*0.85;
        const darkW=Math.exp(-((x+95)**2+(z+45)**2)/(2*44**2)); wDirt+=darkW*0.8;
        const volW=Math.exp(-((x+58)**2+(z-72)**2)/(2*20**2)); wRock+=volW*0.9;
        const sum=Math.max(1e-4,wSand+wGrass+wRock+wDirt), o=k*4;
        data[o]=255*wSand/sum; data[o+1]=255*wGrass/sum; data[o+2]=255*wRock/sum; data[o+3]=255*wDirt/sum;
      }
    }
    const t=new THREE.DataTexture(data,N,N,THREE.RGBAFormat);
    t.flipY=true; t.colorSpace=THREE.NoColorSpace; t.anisotropy=8;
    t.magFilter=t.minFilter=THREE.LinearFilter; t.needsUpdate=true; return t;
  }

  // ---------- ocean shader: waves + sun glint + shore foam ----------
  buildOcean(){
    this.oceanUniforms={ uTime:{value:0}, uSunDir:{value:new THREE.Vector3(0,1,0)}, uNight:{value:0}, uStorm:{value:0}, uNoise:{value:makeTileableNoiseTexture({size:256,seed:77,octaves:4,base:0.5,amp:0.5,repeat:1})}, uLand:{value:landHeightTexture()}, uSkyCol:{value:new THREE.Color(0xbfe6f5)}, uToScreen:{value:0} };
    const mat=new THREE.ShaderMaterial({
      uniforms:this.oceanUniforms, transparent:true, fog:true,
      vertexShader:`
        uniform float uTime,uStorm; varying vec3 vW; varying float vElev;
        void main(){
          vec4 wp=modelMatrix*vec4(position,1.0);
          float amp=0.13+uStorm*0.75;
          float w=sin(wp.x*0.045+uTime*1.1)*0.5+sin(wp.z*0.06-uTime*0.8)*0.35+sin((wp.x+wp.z)*0.025+uTime*0.5)*0.45;
          wp.y+=w*amp; vElev=w; vW=wp.xyz;
          gl_Position=projectionMatrix*viewMatrix*wp;
        }`,
      fragmentShader:`
        uniform float uTime,uNight,uStorm; uniform vec3 uSunDir; uniform sampler2D uNoise; uniform sampler2D uLand; uniform vec3 uSkyCol; uniform float uToScreen;
        varying vec3 vW; varying float vElev;
        vec3 acesF(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
      vec3 lin2srgb(vec3 c){ vec3 lo=c*12.92; vec3 hi=1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-0.055; return mix(lo,hi,step(vec3(0.0031308),c)); }
      vec3 toScreen(vec3 c){ return lin2srgb(acesF(c*1.12)); }
        void main(){
          vec3 V=normalize(cameraPosition-vW);
          float fres=pow(1.0-max(V.y,0.0),2.0);
          vec3 deep=vec3(0.004,0.11,0.24), shal=vec3(0.035,0.38,0.44);
          float th=texture2D(uLand, vW.xz/460.0+0.5).g*55.0-10.0;
          float depth=-th;
          float shore=1.0-smoothstep(0.5,3.4,depth);
          vec3 col=mix(deep,shal,shore*0.85+fres*0.18);
          col=mix(col,col*0.45,uNight*0.75);
          col=mix(col,vec3(0.05,0.09,0.12),uStorm*0.6);
          col=mix(col,uSkyCol,pow(fres,1.6)*0.34*(1.0-uNight*0.45));
          vec3 N=normalize(vec3(sin(uTime*0.9+vW.x*0.16)*0.05,1.0,sin(uTime*0.7+vW.z*0.14)*0.05));
          // two scrolling procedural-noise layers break up the specular (semi-realistic water)
          float wn1=texture2D(uNoise, vW.xz*0.030+vec2(uTime*0.016,uTime*0.011)).r;
          float wn2=texture2D(uNoise, vW.xz*0.085-vec2(uTime*0.013,uTime*0.019)).r;
          N=normalize(N+vec3(wn1-0.5,0.0,wn2-0.5)*0.42);
          vec3 R=reflect(-normalize(uSunDir),N);
          float spec=pow(max(dot(R,V),0.0),64.0);
          col+=vec3(1.0,0.85,0.6)*spec*0.38*(1.0-uNight*0.85)*(1.0-uStorm*0.7);
          // foam hugs the real waterline: animated bands by actual terrain depth
          float foamZone=(1.0-smoothstep(0.22,1.15,depth))*smoothstep(-0.55,0.02,depth);
          float fw=sin(depth*10.0-uTime*2.4+wn1*4.0)*0.5+0.5;
          float foam=foamZone*smoothstep(0.45,0.85,fw);
          col=mix(col,vec3(0.96),clamp(foam,0.0,1.0)*0.85);
          float alpha=mix(0.66,0.97, clamp(smoothstep(0.05,2.6,depth)+fres*0.55,0.0,1.0));
          gl_FragColor=vec4(mix(col,toScreen(col),uToScreen),alpha);
        }`
    });
    // ShaderMaterial + scene fog needs fog uniforms merged; simpler: no fog on ocean.
    mat.fog=false;
    const geo=new THREE.PlaneGeometry(1500,1500,110,110); geo.rotateX(-Math.PI/2);
    const m=new THREE.Mesh(geo,mat); m.position.y=WATER_Y; this.scene.add(m); this.ocean=m;
  }

  buildRiver(){
    const pts=[]; const idx=[]; const uvs=[];
    RIVER_PTS.forEach((p,i)=>{
      const y=Math.max(WATER_Y+0.18, groundHeight(p.x,p.z)+0.95);
      const q=RIVER_PTS[Math.min(i+1,RIVER_PTS.length-1)], pr=RIVER_PTS[Math.max(i-1,0)];
      let dx=q.x-pr.x, dz=q.z-pr.z; const L=Math.hypot(dx,dz)||1; dx/=L; dz/=L;
      const w=3.4;
      pts.push(p.x-dz*w,y,p.z+dx*w, p.x+dz*w,y,p.z-dx*w);
      uvs.push(0,i*0.6, 1,i*0.6);
      if(i>0){ const a=(i-1)*2; idx.push(a,a+1,a+2, a+1,a+3,a+2); }
    });
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts,3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs,2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const tex=loadTex('detail_noise.png',1,1);
    const mat=new THREE.MeshStandardMaterial({ color:0x4aa8d8, transparent:true, opacity:0.8, roughness:0.12, metalness:0.1, map:tex });
    const m=new THREE.Mesh(geo,mat); m.receiveShadow=true; this.scene.add(m); this.riverMat=mat; this.riverTex=tex;
  }
  buildWaterfall(){
    const g=new THREE.Group(); const x=-18,z=-70; const gy=groundHeight(x,z);
    const tex=loadTex('detail_noise.png',1,3);
    const mat=new THREE.MeshBasicMaterial({ color:0xbfeaff, transparent:true, opacity:0.55, map:tex, side:THREE.DoubleSide });
    const cliff=new THREE.Mesh(new THREE.DodecahedronGeometry(6.5,1),this.mats.rock);
    { const cp=cliff.geometry.attributes.position;
      for(let i=0;i<cp.count;i++){ const px=cp.getX(i),py=cp.getY(i),pz=cp.getZ(i);
        const hh=Math.abs(Math.sin(px*12.9898+py*78.233+pz*37.719)*43758.5453)%1; const sc=0.85+hh*0.3; cp.setXYZ(i,px*sc,py*sc,pz*sc); }
      cliff.geometry.computeVertexNormals(); }
    cliff.scale.set(1.15,1.5,0.8); cliff.position.set(x-1,gy+3.2,z-2.5); cliff.castShadow=true; cliff.receiveShadow=true; g.add(cliff);
    for(const [ox,hh2,ww] of [[-1.5,9.5,1.7],[0.4,11,2.6],[2.0,8.5,1.3]]){
      const fall=new THREE.Mesh(new THREE.PlaneGeometry(ww,hh2),mat);
      fall.position.set(x+ox,gy+hh2/2+0.6,z+1.2); fall.rotation.x=0.06; g.add(fall);
    }
    const foam=new THREE.Mesh(new THREE.CircleGeometry(3.6,18), new THREE.MeshBasicMaterial({color:0xeaf7ff,transparent:true,opacity:0.7}));
    foam.rotation.x=-Math.PI/2; foam.position.set(x,Math.max(WATER_Y+0.25,groundHeight(x,z+4)+0.4),z+3); g.add(foam);
    const mtex=cloudSpriteTex(); const puffs=[];
    for(let i=0;i<3;i++){
      const pm=new THREE.SpriteMaterial({map:mtex,color:0xeaf4fa,transparent:true,opacity:0.25,depthWrite:false});
      const ps=new THREE.Sprite(pm); ps.scale.set(7,3.4,1); ps.position.set(x-2+i*2,gy+1.2,z+3.4); ps.renderOrder=5; g.add(ps);
      puffs.push({pm,ph:i*2.1});
    }
    this.scene.add(g); this.waterfallTex=tex;
    this.dynamics.push({update:(dt,t)=>{ tex.offset.y-=dt*0.9;
      for(const p of puffs) p.pm.opacity=0.18+0.12*Math.sin(t*0.7+p.ph); }});
  }

  // ---------- vegetation (instanced) ----------
  buildVegetation(){
    const rng=mulberry32(2045);
    const dummy=new THREE.Object3D(); const col=new THREE.Color();
    const scatter=(test)=>{ const x=(rng()*2-1)*185, z=(rng()*2-1)*185; const h=groundHeight(x,z); return test(x,z,h)?{x,z,h}:null; };
    const collect=(n,test)=>{ const out=[]; let guard=n*30; while(out.length<n&&guard-->0){ const s=scatter(test); if(s)out.push(s);} return out; };
    const nearSite=(x,z,r)=>SITES.some(s=>Math.hypot(x-s.x,z-s.z)<r);

    // palms (beach)
    const palms=collect(190,(x,z,h)=>h>0.7&&h<4.5&&slopeAt(x,z)<0.7&&!nearSite(x,z,10));
    const trunkGeo=new THREE.CylinderGeometry(0.14,0.3,5.2,7); trunkGeo.translate(0,2.6,0);
    const trunkIM=new THREE.InstancedMesh(trunkGeo,this.mats.bark,palms.length);
    // frond canopy: bent planes merged
    const fronds=[];
    for(let i=0;i<9;i++){
      const f=new THREE.PlaneGeometry(1.25,4.6,1,6);
      const p=f.attributes.position;
      for(let j=0;j<p.count;j++){ const y=p.getY(j); const t=(y+2.3)/4.6; p.setZ(j,-t*t*2.1); p.setX(j,p.getX(j)*(1-t*0.5)); }
      f.translate(0,2.3,0); f.rotateX(-1.0); f.rotateY(i/9*Math.PI*2);
      fronds.push(f);
    }
    const palmTopGeo=mergeGeometries(fronds); palmTopGeo.translate(0,5.1,0);
    const palmLeafMat=windify(this.mats.leaf.clone(),0.16);
    const palmIM=new THREE.InstancedMesh(palmTopGeo,palmLeafMat,palms.length);
    const cocoParts=[]; for(const [cx,cy,cz] of [[0.24,5.0,0.1],[-0.2,4.92,-0.16],[0.02,5.12,-0.24]]){ const cs=new THREE.SphereGeometry(0.17,8,7); cs.translate(cx,cy,cz); cocoParts.push(cs); }
    const cocoIM=new THREE.InstancedMesh(mergeGeometries(cocoParts), new THREE.MeshStandardMaterial({color:0x6d7a35,roughness:0.9}), palms.length);
    palms.forEach((p,i)=>{
      const tilt=rng()*0.22, dir=rng()*Math.PI*2;
      dummy.position.set(p.x,p.h-0.2,p.z); dummy.rotation.set(Math.cos(dir)*tilt,rng()*6.28,Math.sin(dir)*tilt);
      const s=0.95+rng()*0.6; dummy.scale.setScalar(s); dummy.updateMatrix();
      trunkIM.setMatrixAt(i,dummy.matrix); palmIM.setMatrixAt(i,dummy.matrix); cocoIM.setMatrixAt(i,dummy.matrix);
      this.reg(p.x,p.z,0.5); this.harvestTrees.push({x:p.x,z:p.z,y:p.h,type:'palm'});
    });
    trunkIM.castShadow=palmIM.castShadow=cocoIM.castShadow=true; this.scene.add(trunkIM,palmIM,cocoIM);

    const blob=(geo,mat,list,scaleFn)=>{
      const im=new THREE.InstancedMesh(geo,mat,list.length);
      list.forEach((p,i)=>{ dummy.position.copy(p.pos); dummy.rotation.set(p.rx||0,p.ry||rng()*6.28,p.rz||0); dummy.scale.copy(p.scale); dummy.updateMatrix(); im.setMatrixAt(i,dummy.matrix); if(p.col) im.setColorAt(i,p.col); });
      im.castShadow=true; im.receiveShadow=true; this.scene.add(im); return im;
    };
    // broadleaf forest — branched trunk template + leaf-cluster cards + dark inner core.
    // Big jungle trees (template ~6.5 m tall instanced at 1.25-2.05x) so the forest feels grand.
    const plainsGeo=new THREE.IcosahedronGeometry(2.3,2);
    { const p=plainsGeo.attributes.position; for(let i=0;i<p.count;i++){ const x=p.getX(i),y=p.getY(i),z=p.getZ(i); const h=Math.abs(Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453)%1; const s2=0.86+h*0.3; p.setXYZ(i,x*s2,y*s2*0.82,z*s2);} plainsGeo.computeVertexNormals(); }
    const coreGeo=plainsGeo.clone(); coreGeo.scale(0.85,0.72,0.85); coreGeo.translate(0,4.85,0);
    const coreMat=new THREE.MeshStandardMaterial({ color:0x5d7a3c, map:loadTex('grass.png',2,2), roughness:1, flatShading:true });
    const coreMatDark=new THREE.MeshStandardMaterial({ color:0x42552c, map:loadTex('grass.png',2,2), roughness:1, flatShading:true });
    const leafTex=leafClusterTex();
    const leafCardMat=windify(new THREE.MeshStandardMaterial({ map:leafTex, alphaTest:0.42, side:THREE.DoubleSide, roughness:1 }),0.02);
    const leafCardMatDark=windify(new THREE.MeshStandardMaterial({ map:leafTex, color:0x87a07e, alphaTest:0.42, side:THREE.DoubleSide, roughness:1 }),0.02);
    const buildTreeTemplate=(forDark)=>{
      const parts=[], leaves=[];
      const trunk=new THREE.CylinderGeometry(0.17,0.44,3.6,7); trunk.translate(0,1.8,0);
      { const tp=trunk.attributes.position; for(let i=0;i<tp.count;i++){ const t=tp.getY(i)/3.6; tp.setX(i,tp.getX(i)+t*t*0.3);} trunk.computeVertexNormals(); }
      parts.push(trunk);
      const o=new THREE.Object3D(); o.rotation.order='YXZ';
      const tips=[new THREE.Vector3(0.15,5.9,0)];
      const nb=forDark?4:5;
      for(let i=0;i<nb;i++){
        const az=i/nb*Math.PI*2+rng()*0.9, tilt=0.55+rng()*0.5, len=1.9+rng()*0.9;
        const bg=new THREE.CylinderGeometry(0.045,0.11,len,5); bg.translate(0,len/2,0);
        o.position.set(0,2.7+rng()*0.5,0); o.rotation.set(0,az,tilt); o.updateMatrix();
        bg.applyMatrix4(o.matrix); parts.push(bg);
        tips.push(new THREE.Vector3(0,len,0).applyMatrix4(o.matrix));
      }
      tips.push(new THREE.Vector3(0,4.6,0));
      for(const c of tips) for(let k=0;k<4;k++){
        const pg=new THREE.PlaneGeometry(2.05,2.05);
        pg.rotateX((rng()-0.5)*0.7); pg.rotateY(k*Math.PI/4+rng()*0.7);
        pg.translate(c.x+(rng()-0.5)*0.5,c.y+(rng()-0.5)*0.4,c.z+(rng()-0.5)*0.5);
        leaves.push(pg);
      }
      return { trunkGeo:mergeGeometries(parts), leafGeo:mergeGeometries(leaves) };
    };
    const mkList=(spots,sMin,sMax,tintFn)=>spots.map(sp=>{ const sc=sMin+rng()*(sMax-sMin);
      return {...sp, pos:new THREE.Vector3(sp.x,sp.h-0.25,sp.z), scale:new THREE.Vector3(sc,sc*(0.92+rng()*0.16),sc), ry:rng()*6.28, col:tintFn()}; });
    const broadList=mkList(collect(240,(x,z,h)=>h>2.2&&h<17&&slopeAt(x,z)<0.8&&!nearSite(x,z,11)&&riverDist(x,z)>6),
      1.0,1.55,()=>new THREE.Color().setHSL(0.27+rng()*0.05,0.4,0.82+rng()*0.18));
    const tpl=buildTreeTemplate(false);
    blob(tpl.trunkGeo, this.mats.bark, broadList);
    blob(coreGeo, coreMat, broadList);
    blob(tpl.leafGeo, leafCardMat, broadList).castShadow=false; // cards don't cast (core does)
    this.fruitTreeSpots=[];
    broadList.forEach((p,i)=>{ if(i%22===0) this.fruitTreeSpots.push(p); });
    broadList.forEach(p=>{ this.reg(p.x,p.z,0.6); this.harvestTrees.push({x:p.x,z:p.z,y:p.h,type:'broadleaf'}); });

    // dark forest — same branched template with gloomy tints (fog does the rest)
    const darkList=mkList(collect(110,(x,z,h)=>h>1.5&&h<15&&Math.hypot(x+95,z+45)<52&&!nearSite(x,z,9)),
      0.95,1.45,()=>new THREE.Color().setHSL(0.3+rng()*0.04,0.32,0.62+rng()*0.2));
    const tplDark=buildTreeTemplate(true);
    blob(tplDark.trunkGeo, new THREE.MeshStandardMaterial({map:loadTex('bark.png',1,2),color:0x8a7a66,roughness:1}), darkList);
    blob(coreGeo, coreMatDark, darkList);
    blob(tplDark.leafGeo, leafCardMatDark, darkList).castShadow=false;
    darkList.forEach(p=>{ this.reg(p.x,p.z,0.65); this.harvestTrees.push({x:p.x,z:p.z,y:p.h,type:'dark'}); });

    // mountain pines
    const pineGeos=[]; [[1.9,3.2,2.2],[1.45,2.6,4.2],[0.9,2.2,5.8]].forEach(([r,h,y])=>{ const c=new THREE.ConeGeometry(r,h,10); c.translate(0,y,0); pineGeos.push(c); });
    const pineGeo=mergeGeometries(pineGeos);
    { const pp=pineGeo.attributes.position; for(let i=0;i<pp.count;i++){ const x=pp.getX(i),y=pp.getY(i),z=pp.getZ(i);
      const hh=Math.abs(Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453)%1; const k=1+(hh-0.5)*0.2;
      pp.setX(i,x*k); pp.setZ(i,z*k); } pineGeo.computeVertexNormals(); }
    const pineList=collect(130,(x,z,h)=>h>13&&h<32&&slopeAt(x,z)<1.0&&!nearSite(x,z,9)).map(p=>({pos:new THREE.Vector3(p.x,p.h-0.2,p.z),scale:new THREE.Vector3(1,1,1).multiplyScalar(1.15+rng()*0.95),x:p.x,z:p.z,col:new THREE.Color().setHSL(0.35+rng()*0.05,0.3,0.78+rng()*0.22)}));
    blob(new THREE.CylinderGeometry(0.16,0.3,2.4,6).translate(0,1.2,0), this.mats.bark, pineList);
    blob(pineGeo, windify(new THREE.MeshStandardMaterial({color:0x93bd97,map:loadTex('grass.png',2,2),roughness:1,flatShading:true}),0.03), pineList.map(p=>({...p,pos:new THREE.Vector3(p.pos.x,p.pos.y+1.6,p.pos.z)})));
    pineList.forEach(p=>{ this.reg(p.x,p.z,0.5); this.harvestTrees.push({x:p.x,z:p.z,y:p.pos.y,type:'pine'}); });

    // rocks everywhere
    const rockGeo=new THREE.DodecahedronGeometry(1.1,1);
    { const rp=rockGeo.attributes.position; for(let i=0;i<rp.count;i++){ const x=rp.getX(i),y=rp.getY(i),z=rp.getZ(i);
      const hh=Math.abs(Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453)%1; const sc=0.82+hh*0.36; rp.setXYZ(i,x*sc,y*sc,z*sc); } rockGeo.computeVertexNormals(); }
    const rockList=collect(320,(x,z,h)=>h>0.3&&slopeAt(x,z)>0.25).map(p=>({pos:new THREE.Vector3(p.x,p.h+0.2,p.z),scale:new THREE.Vector3(0.65+rng()*2.4,0.5+rng()*1.6,0.65+rng()*2.4),ry:rng()*6.28,x:p.x,z:p.z}));
    blob(rockGeo, this.mats.rock, rockList);
    rockList.forEach(p=>{ if(p.scale.x>0.9) this.reg(p.x,p.z,p.scale.x*0.9); });
    const shoreRocks=collect(80,(x,z,h)=>h>0.15&&h<2.4&&slopeAt(x,z)<0.55).map(p=>({pos:new THREE.Vector3(p.x,p.h+0.15,p.z),scale:new THREE.Vector3(0.4+rng()*1.1,0.3+rng()*0.7,0.4+rng()*1.1),ry:rng()*6.28,x:p.x,z:p.z}));
    blob(rockGeo, this.mats.rock, shoreRocks);
    shoreRocks.forEach(p=>{ if(p.scale.x>0.8) this.reg(p.x,p.z,p.scale.x*0.8); });
    const driftGeo=new THREE.CylinderGeometry(0.12,0.2,3.4,7); driftGeo.rotateZ(Math.PI/2);
    { const pp=driftGeo.attributes.position; for(let i=0;i<pp.count;i++){ const t=(pp.getX(i)+1.7)/3.4; pp.setY(i,pp.getY(i)+Math.sin(t*Math.PI)*0.2); } driftGeo.computeVertexNormals(); }
    const driftList=collect(26,(x,z,h)=>h>0.4&&h<2.6&&!nearSite(x,z,8)).map(p=>({pos:new THREE.Vector3(p.x,p.h+0.18,p.z),scale:new THREE.Vector3(0.8+rng()*0.8,1,1),ry:rng()*6.28,x:p.x,z:p.z}));
    blob(driftGeo, new THREE.MeshStandardMaterial({map:loadTex('bark.png',2,1),color:0xb8ab94,roughness:1}), driftList);

    // grass tufts: crossed alpha-tested blade cards, wind-swayed
    const tuftGeos=[]; for(let i=0;i<3;i++){ const pl=new THREE.PlaneGeometry(1.05,0.85); pl.translate(0,0.42,0); pl.rotateY(i*Math.PI/3); tuftGeos.push(pl); }
    const tuftGeo=mergeGeometries(tuftGeos);
    const grassMat=windify(new THREE.MeshStandardMaterial({ map:grassBladeTex(), alphaTest:0.42, side:THREE.DoubleSide, roughness:1 }),0.2);
    const grassList=collect(3000,(x,z,h)=>h>1.4&&h<20&&slopeAt(x,z)<0.9);
    const gim=new THREE.InstancedMesh(tuftGeo,grassMat,grassList.length);
    grassList.forEach((p,i)=>{ dummy.position.set(p.x,p.h,p.z); dummy.rotation.set(0,rng()*6.28,0); const s=0.85+rng()*0.95; dummy.scale.set(s,s*(0.9+rng()*0.5),s); dummy.updateMatrix(); gim.setMatrixAt(i,dummy.matrix); col.setHSL(0.24+rng()*0.06,0.42,0.6+rng()*0.4); gim.setColorAt(i,col); });
    gim.receiveShadow=true; this.scene.add(gim);

    // ferns & broad-leaf undergrowth in damp/shady spots
    const fernGeos=[];
    for(let i=0;i<5;i++){
      const pl=new THREE.PlaneGeometry(1.5,0.95,1,3);
      const pp=pl.attributes.position;
      for(let j=0;j<pp.count;j++){ const yy=pp.getY(j); const tt=(yy+0.475)/0.95; pp.setZ(j,-tt*tt*0.38); }
      pl.translate(0,0.42,0); pl.rotateX(-0.62); pl.rotateY(i/5*Math.PI*2);
      fernGeos.push(pl);
    }
    const fernGeo=mergeGeometries(fernGeos);
    const fernMat=windify(new THREE.MeshStandardMaterial({map:leafTex,alphaTest:0.42,side:THREE.DoubleSide,roughness:1}),0.05);
    const fernList=collect(550,(x,z,h)=>h>1.2&&h<15&&slopeAt(x,z)<0.8&&(riverDist(x,z)<26||Math.hypot(x+95,z+45)<55||h<4.5));
    const fim=new THREE.InstancedMesh(fernGeo,fernMat,fernList.length);
    fernList.forEach((p,i)=>{ dummy.position.set(p.x,p.h,p.z); dummy.rotation.set(0,rng()*6.28,0); const s=0.85+rng()*1.1; dummy.scale.set(s,s,s); dummy.updateMatrix(); fim.setMatrixAt(i,dummy.matrix); col.setHSL(0.28+rng()*0.05,0.45,0.55+rng()*0.3); fim.setColorAt(i,col); });
    fim.receiveShadow=true; this.scene.add(fim);

    // bushes
    const bushList=collect(220,(x,z,h)=>h>1.6&&h<16&&!nearSite(x,z,8)).map(p=>({pos:new THREE.Vector3(p.x,p.h+0.55,p.z),scale:new THREE.Vector3(1,0.7,1).multiplyScalar(0.7+rng()*0.8),x:p.x,z:p.z}));
    blob(new THREE.IcosahedronGeometry(0.95,1), new THREE.MeshStandardMaterial({color:0x466e2e,roughness:1,flatShading:true}), bushList);
    bushList.forEach(p=>this.reg(p.x,p.z,0.7));
  }

  // ---------- offshore sea stacks (rocky islets on the horizon) ----------
  buildSeaStacks(){
    const stacks=[[152,176,15,34],[208,118,10,24],[-158,152,13,28],[-36,-214,12,26],[196,-160,16,36]];
    for(const [sx,sz,sr,sh] of stacks){
      const geo=new THREE.ConeGeometry(1,1,8,4);
      const pp=geo.attributes.position;
      for(let i=0;i<pp.count;i++){ const x=pp.getX(i),y=pp.getY(i),z=pp.getZ(i);
        const hh=Math.abs(Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453)%1; const k=1+(hh-0.5)*0.95;
        pp.setX(i,x*k); pp.setZ(i,z*k); pp.setY(i,y*(1+(hh-0.5)*0.14)); }
      geo.computeVertexNormals();
      const m=new THREE.Mesh(geo,this.mats.basalt);
      m.scale.set(sr,sh,sr*(0.7+(((sx*7+sz*13)%10+10)%10)/22));
      m.position.set(sx,sh/2-9,sz); m.rotation.y=((sx+sz)%7)/3; m.rotation.z=(((sx*3+sz)%5)-2)*0.035;
      m.castShadow=true; m.receiveShadow=true; this.scene.add(m);
      this.reg(sx,sz,sr*0.62);
    }
  }

  // ---------- structures ----------
  buildShipwreck(){
    const g=new THREE.Group(); const s=SITES[1]; const y=s.baseH;
    g.position.set(s.x,y,s.z); g.rotation.y=0.7; this.scene.add(g);
    const hull=this.box(3.2,2.2,13,this.mats.planks,0,1.8,0,0,g); hull.rotation.z=0.16;
    // broken deck planks (not a full slab) + rusty cargo hatch
    for(let i=0;i<4;i++){ const dp=this.box(3.2,0.16,2.6,this.mats.planks,(i%2?0.5:-0.4),2.95,-4.5+i*2.9,i*0.35,g); dp.rotation.z=(i-1.5)*0.07; }
    this.box(2.0,0.7,2.6,this.mats.metal,0.3,3.2,2.5,0.2,g);
    const bow=this.box(2.6,2.0,3,this.mats.planks,0,1.4,7.4,0,g); bow.rotation.x=0.5;
    for(let i=0;i<5;i++){ const p=this.box(0.5,6,0.5,this.mats.planks,-2+ i*1.0,2.2,-3+i*0.4,0.2,g); p.rotation.z=0.5+i*0.12; }
    const mast=this.cyl(0.14,0.2,9,this.mats.bark,1.2,4.5,2,8,g); mast.rotation.z=0.5;
    this.box(2.2,2.2,2.4,this.mats.metal,-3.5,1.1,4,0.4,g);
    this.box(2.2,2.2,2.4,new THREE.MeshStandardMaterial({color:0x9a4a30,roughness:0.8,metalness:0.3}),-3.6,1.1,-1,0.9,g);
    for(let i=0;i<7;i++){ const a=i/7*6.28; this.cyl(0.5,0.5,1.1,this.mats.metal,Math.cos(a)*5,0.5,Math.sin(a)*5,10,g); }
    // scattered debris planks
    for(let i=0;i<14;i++){ const px=(i%5-2)*3.4, pz=6+Math.floor(i/5)*3.2; this.box(2.4,0.16,0.7,this.mats.planks,px,0.25,pz,i*0.7,g); }
    this.reg(s.x,s.z,4.5);
    this.shipwreckPos=new THREE.Vector3(s.x,y+1,s.z);
  }
  buildOldHouse(){
    const s=SITES[2], y=s.baseH; const g=new THREE.Group(); g.position.set(s.x,y,s.z); g.rotation.y=0.5; this.scene.add(g);
    const W=7,D=6,H=3.1,T=0.25;
    this.box(W,H,T,this.mats.planks,0,H/2,-D/2,0,g);
    this.box(T,H,D,this.mats.planks,-W/2,H/2,0,0,g);
    this.box(T,H,D,this.mats.planks,W/2,H/2,0,0,g);
    this.box(1.6,H,T,this.mats.planks,-W/4,H/2,D/2,0,g);            // front left segment (door gap right)
    this.box(2.4,H,T,this.mats.planks,W/2-1.2,H/2,D/2,0,g);
    this.box(W,0.2,D,this.mats.planks,0,0.1,0,0,g);
    const roofL=this.box(W+1.4,0.18,D/2+1.2,new THREE.MeshStandardMaterial({map:loadTex('canvas.png',3,2),color:0xb59a6a,roughness:1}),0,H+1.05,-D/4+0.2,0,g); roofL.rotation.x=0.62;
    const roofR=this.box(W+1.4,0.18,D/2+1.2,roofL.material,0,H+1.05,D/4-0.2,0,g); roofR.rotation.x=-0.62;
    this.box(1.4,0.9,1.0,this.mats.planks,-1.8,0.9,-1,0.3,g);          // table
    const nb=this.box(0.55,0.12,0.4,new THREE.MeshStandardMaterial({color:0x7a3b2e,emissive:0xffaa33,emissiveIntensity:0.55,roughness:0.7}),-1.8,1.42,-1,0.4,g);
    this.box(0.9,0.5,0.6,this.mats.metal,2.2,0.5,1.6,-0.4,g);          // crate
    this.box(1.1,1.8,0.3,new THREE.MeshStandardMaterial({color:0x1a140d}),2.9,0.9,-2.8,0,g); // window dark
    this.reg(s.x,s.z,4.2);
    this.houseNotebookPos=new THREE.Vector3(s.x-1.2,y+1.6,s.z-0.6);
    this.pulseAt(this.houseNotebookPos,0xffaa33);
  }
  pulseAt(pos,color=0xffcc66,r=0.55){
    const m=new THREE.Mesh(new THREE.TorusGeometry(r,0.05,8,28), new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.9}));
    m.position.copy(pos?pos.clone():new THREE.Vector3()); m.rotation.x=Math.PI/2; this.scene.add(m);
    this.dynamics.push({update:(dt,t)=>{ const s=1+Math.sin(t*3.2)*0.22; m.scale.set(s,s,s); m.material.opacity=0.55+Math.sin(t*3.2)*0.35; }});
    return m;
  }
  buildMilitary(){
    const s=SITES[3], y=s.baseH; const g=new THREE.Group(); g.position.set(s.x,y,s.z); g.rotation.y=-0.4; this.scene.add(g);
    const tent=(x,z,ry)=>{
      const t=new THREE.Group(); t.position.set(x,0,z); t.rotation.y=ry; g.add(t);
      const roofL=this.box(3.4,0.14,5.4,this.mats.canvas,-0.9,1.9,0,0,t); roofL.rotation.z=0.62;
      const roofR=this.box(3.4,0.14,5.4,this.mats.canvas,0.9,1.9,0,0,t); roofR.rotation.z=-0.62;
      this.box(3.6,0.15,5.6,this.mats.canvas,0,0.08,0,0,t);
      for(const px of [-1.7,1.7]) for(const pz of [-2.6,2.6]) this.cyl(0.05,0.05,2.2,this.mats.metal,px,1.1,pz,6,t);
      return t;
    };
    tent(-6,-4,0.3); tent(5,-6,-0.2); tent(-2,6,0.9);
    this.box(1.8,0.9,0.9,this.mats.metal,-6,0.5,-3.4,0.3,g);
    const radioMat=new THREE.MeshStandardMaterial({color:0x2c3833, roughness:0.6, metalness:0.3, emissive:0x22ff99, emissiveIntensity:0.25});
    const radio=this.box(0.85,0.5,0.45,radioMat,-6,1.2,-3.4,0.3,g);
    this.cyl(0.02,0.02,2.6,this.mats.metal,-5.5,2.2,-3.2,5,g);
    this.radioPos=new THREE.Vector3(s.x-5.4,y+1.4,s.z-3.2); this.radioMat=radioMat;
    this.pulseAt(this.radioPos,0x33ffaa,0.45);
    // crates, barrels, sandbag line, wrecked truck, watch platform
    for(let i=0;i<9;i++) this.box(1.1,1.1,1.1, i%2?this.mats.metal:this.mats.planks, 7+(i%3)*1.3, 0.55+Math.floor(i/3)*1.12, 4+(i%2), i*0.3, g);
    for(let i=0;i<6;i++) this.cyl(0.55,0.55,1.3,this.mats.metal, -9+i*1.3, 0.65, 3.5, 10, g);
    for(let i=0;i<10;i++){ const b=this.cyl(0.42,0.5,0.7,this.mats.canvas, -8+i*1.0, 0.35, 9.5, 8, g); b.rotation.x=Math.PI/2; }
    const truck=new THREE.Group(); truck.position.set(9,0,-3); truck.rotation.set(0,0.8,0.06); g.add(truck);
    this.box(4.6,1.1,1.9,this.mats.metal,0,1.0,0,0,truck); this.box(1.8,1.3,1.9,this.mats.metal,3.0,1.2,0,0,truck);
    [[-1.6,1],[1.6,1],[-1.6,-1],[1.6,-1]].forEach(([x,z])=>{ const w=this.cyl(0.62,0.62,0.4,new THREE.MeshStandardMaterial({color:0x181818,roughness:1}),x,0.62,z,12,truck); w.rotation.x=Math.PI/2; });
    for(const [x,z] of [[-1.6,-1.6],[1.6,-1.6],[-1.6,1.6],[1.6,1.6]]) this.cyl(0.09,0.09,4.6,this.mats.planks,x,2.3,z,6,g);
    this.box(4,0.25,4,this.mats.planks,0,4.7,0,0,g);
    // flag pole with torn flag
    this.cyl(0.06,0.08,7,this.mats.metal,3,3.5,7,8,g);
    const flag=this.box(1.6,0.9,0.04,new THREE.MeshStandardMaterial({color:0x6a7a4a,side:THREE.DoubleSide,roughness:1}),3.85,6.4,7,0,g);
    this.reg(s.x-6,s.z-4,2.4); this.reg(s.x+7,s.z+4,2.2); this.reg(s.x+9,s.z-3,2.6);
    this.militaryPos=new THREE.Vector3(s.x,y+1,s.z);
  }
  buildResearch(){
    const s=SITES[4], y=s.baseH; const g=new THREE.Group(); g.position.set(s.x,y,s.z); g.rotation.y=0.35; this.scene.add(g);
    this.box(11,3.4,6,this.mats.metal,0,1.7,0,0,g);
    this.box(11.6,0.4,6.6,this.mats.metal,0,3.6,0,0,g);
    const winMat=new THREE.MeshStandardMaterial({color:0x0e2a33, roughness:0.15, metalness:0.6, emissive:0x114455, emissiveIntensity:0.4});
    for(let i=0;i<4;i++) this.box(1.8,1.4,0.1,winMat,-4+i*2.6,2.0,3.05,0,g);
    this.box(1.4,2.6,0.15,new THREE.MeshStandardMaterial({color:0x333a36,roughness:0.7,metalness:0.4}),4.6,1.3,3.05,0,g);
    for(let i=0;i<3;i++){ const p=this.box(3.2,0.12,2.2,new THREE.MeshStandardMaterial({color:0x1c3f7a,roughness:0.3,metalness:0.5}),-6+i*0.4,1.0,6.5+i*0.8,-0.3,g); p.rotation.x=-0.5; this.cyl(0.08,0.08,1.2,this.mats.metal,-6+i*0.4,0.5,7.2+i*0.8,6,g); }
    // dish
    this.cyl(0.14,0.2,4.5,this.mats.metal,6.5,2.2,-2,8,g);
    const dish=new THREE.Mesh(new THREE.SphereGeometry(2.2,18,10,0,Math.PI*2,0,0.9), new THREE.MeshStandardMaterial({color:0xb8beb8,roughness:0.5,metalness:0.5,side:THREE.DoubleSide}));
    dish.position.set(6.5,4.9,-2); dish.rotation.set(0.9,0,0.5); dish.castShadow=true; g.add(dish);
    for(let i=0;i<5;i++) this.cyl(0.5,0.5,1.4,this.mats.metal,-4+i*2-3,0.7,5.2,10,g);
    this.reg(s.x,s.z,5.2);
    this.researchPos=new THREE.Vector3(s.x,y+1.6,s.z);
    this.sarahSpot=new THREE.Vector3(s.x+7.5, groundHeight(s.x+7.5,s.z+3), s.z+3);
  }
  buildTower(){
    const s=SITES[5], y=s.baseH; const g=new THREE.Group(); g.position.set(s.x,y,s.z); this.scene.add(g);
    const H=22;
    for(const [sx,sz] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
      const base=new THREE.Vector3(sx*2.4,0,sz*2.4), top=new THREE.Vector3(sx*0.7,H,sz*0.7);
      const dir=new THREE.Vector3().subVectors(top,base); const len=dir.length();
      const leg=this.cyl(0.13,0.2,len,this.mats.metal,0,0,0,6,g);
      leg.position.copy(base).addScaledVector(dir,0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
    }
    for(let lvl=1;lvl<=6;lvl++){
      const yy=lvl*H/7, w=4.8-(lvl*0.55);
      this.box(w,0.14,0.14,this.mats.metal,0,yy,-w/2+0.3,0,g); this.box(w,0.14,0.14,this.mats.metal,0,yy,w/2-0.3,0,g);
      this.box(0.14,0.14,w,this.mats.metal,-w/2+0.3,yy,0,0,g); this.box(0.14,0.14,w,this.mats.metal,w/2-0.3,yy,0,0,g);
    }
    this.box(3.4,0.3,3.4,this.mats.metal,0,H,0,0,g);
    this.dishBroken=new THREE.Group(); this.dishBroken.position.set(0,H+0.2,0); g.add(this.dishBroken);
    // parts that appear/repair when tower fixed
    this.towerRig=new THREE.Group(); g.add(this.towerRig);
    this.cyl(0.08,0.1,4.5,this.mats.metal,0,H+2.4,0,6,this.towerRig);
    const dish=new THREE.Mesh(new THREE.SphereGeometry(1.7,16,8,0,Math.PI*2,0,1.0), new THREE.MeshStandardMaterial({color:0xc8cec8,roughness:0.4,metalness:0.6,side:THREE.DoubleSide}));
    dish.position.set(0.8,H+3.4,0); dish.rotation.z=-0.9; dish.castShadow=true; this.towerRig.add(dish);
    this.towerBeaconMat=new THREE.MeshStandardMaterial({color:0xff3333, emissive:0xff2222, emissiveIntensity:0.2});
    const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.32,12,10), this.towerBeaconMat);
    beacon.position.set(0,H+4.8,0); this.towerRig.add(beacon);
    this.towerBeaconLight=new THREE.PointLight(0xff4444,0,40); this.towerBeaconLight.position.set(0,H+4.8,0); g.add(this.towerBeaconLight);
    this.towerRig.visible=false;
    this.box(1.6,1.4,1.0,new THREE.MeshStandardMaterial({color:0x2c3833,emissive:0x229966,emissiveIntensity:0.5,roughness:0.6}),0,0.7,3,0,g);
    this.reg(s.x,s.z,2.6);
    this.towerPos=new THREE.Vector3(s.x,y+1.6,s.z+3);
    this.towerTop=new THREE.Vector3(s.x,y+H+4,s.z);
  }
  setTowerRepaired(on){
    this.towerRig.visible=on;
    this.dynamics.length=this.dynamics.length; // keep other dynamics
    if(on && !this._towerDyn){
      this._towerDyn=true;
      this.dynamics.push({update:(dt,t)=>{ const p=(Math.sin(t*2.2)>0.4)?1:0;
        this.towerBeaconMat.emissiveIntensity=p?3:0.15; this.towerBeaconLight.intensity=p?60:0; }});
    }
  }
  buildRuins(){
    const s=SITES[6], y=s.baseH; const g=new THREE.Group(); g.position.set(s.x,y,s.z); g.rotation.y=0.25; this.scene.add(g);
    this.box(24,0.8,18,this.mats.brick,0,0.4,0,0,g);
    this.box(18,0.8,12,this.mats.brick,0,1.2,0,0,g);
    for(let i=0;i<5;i++) this.box(6,0.45,1.6,this.mats.brick,0,0.35+i*0.4,11.5-i*0.9,0,g);
    const pillar=(x,z,h,tilt=0)=>{
      const p=new THREE.Group(); p.position.set(x,1.6,z); p.rotation.z=tilt; g.add(p);
      this.cyl(0.85,1.05,h,this.mats.brick,0,h/2,0,10,p); this.box(2.2,0.7,2.2,this.mats.brick,0,h+0.35,0,0,p); this.box(2.3,0.5,2.3,this.mats.brick,0,0.25,0,0,p);
      return p;
    };
    pillar(-7,-4,6); pillar(7,-4,4.2,0.28); pillar(-7,4,3.1,0.12); pillar(7,4,6.4);
    const fallen=this.cyl(0.9,0.9,5,this.mats.brick,0,1.0,6.5,10,g); fallen.rotation.z=Math.PI/2; fallen.rotation.y=0.4;
    // arch
    this.box(1.4,6,1.4,this.mats.brick,-3.2,4.6,-6,0,g); this.box(1.4,6,1.4,this.mats.brick,3.2,4.6,-6,0,g);
    this.box(8.4,1.3,1.5,this.mats.brick,0,7.9,-6,0,g);
    const glyphMat=new THREE.MeshStandardMaterial({color:0x33ddcc, emissive:0x18ccbb, emissiveIntensity:1.6, roughness:0.4});
    this.box(3.2,0.8,0.1,glyphMat,0,7.9,-5.2,0,g);
    // central pedestal + ancient map scroll
    this.cyl(1.4,1.9,1.4,this.mats.brick,0,2.3,-1,8,g);
    const scroll=this.cyl(0.16,0.16,1.1,new THREE.MeshStandardMaterial({color:0xd8bd8a,emissive:0xffcc66,emissiveIntensity:0.5,roughness:0.8}),0,3.25,-1,8,g);
    scroll.rotation.z=Math.PI/2;
    this.ruinsMapPos=new THREE.Vector3(s.x,y+3.4,s.z);
    this.pulseAt(this.ruinsMapPos,0x33ddcc,0.6);
    // three seal obelisks
    this.seals=[];
    const sealCols=[0x33ddcc,0xffaa33,0xbb77ff];
    [[-9,-6],[9,5],[0,8]].forEach(([x,z],i)=>{
      const ob=new THREE.Group(); ob.position.set(x,1.6,z); ob.rotation.y=i*1.1; g.add(ob);
      this.box(1.3,0.7,1.3,this.mats.brick,0,0.35,0,0,ob);
      this.box(0.85,3.4,0.85,this.mats.brick,0,2.3,0,0,ob);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(0.62,1.1,4), new THREE.MeshStandardMaterial({color:sealCols[i],emissive:sealCols[i],emissiveIntensity:0.25,roughness:0.35}));
      tip.position.y=4.5; tip.rotation.y=Math.PI/4; tip.castShadow=true; ob.add(tip);
      const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshStandardMaterial({color:sealCols[i],emissive:sealCols[i],emissiveIntensity:2.2,roughness:0.2,transparent:true,opacity:0.95}));
      crystal.position.y=2.5; ob.add(crystal);
      this.seals.push({group:ob,tip,tipMat:tip.material,crystal,crystalMat:crystal.material,
        pos:new THREE.Vector3(s.x+x*Math.cos(0.25)+z*Math.sin(0.25), y+4, s.z-x*Math.sin(0.25)+z*Math.cos(0.25))});
      const pp=this.pulseAt(this.seals[i].pos,sealCols[i],0.7); pp.position.copy(this.seals[i].pos);
    });
    this.reg(s.x,s.z-6,3.4); this.reg(s.x-7,s.z-3,1.6); this.reg(s.x+7,s.z-3,1.6);
  }
  setSeal(i,on){
    const s=this.seals[i]; if(!s) return;
    s.tipMat.emissiveIntensity=on?2.6:0.25; s.crystalMat.emissiveIntensity=on?4.5:2.2;
    s.crystal.visible=!on;
  }
  buildCaves(){
    // mountain cave portal (story teleport to underground lab entrance sits at fissure;
    // mountain cave holds the second Heart Crystal seal)
    const s=SITES[7], y=s.baseH;
    const arch=new THREE.Group(); arch.position.set(s.x,y,s.z); arch.rotation.y=2.6; this.scene.add(arch);
    this.box(5.5,6,2.2,this.mats.rock,-3.4,2.4,0,0.2,arch); this.box(5.5,6,2.2,this.mats.rock,3.4,2.4,0,-0.2,arch);
    this.box(9,2.4,2.4,this.mats.rock,0,6.2,0,0,arch);
    const dark=new THREE.Mesh(new THREE.PlaneGeometry(4.6,5.2), new THREE.MeshBasicMaterial({color:0x020608}));
    dark.position.set(0,2.4,-1.05); arch.add(dark);
    const glowMat=new THREE.MeshStandardMaterial({color:0xbb77ff,emissive:0xaa55ff,emissiveIntensity:1.4,roughness:0.3});
    const cr=new THREE.Mesh(new THREE.OctahedronGeometry(0.75),glowMat); cr.position.set(0,2.6,-0.6); arch.add(cr);
    this.mountainCaveCrystal=cr; this.mountainCaveCrystalMat=glowMat;
    this.reg(s.x,s.z,3.2);
    this.mountainCavePos=new THREE.Vector3(s.x,y+2.2,s.z);
    this.pulseAt(this.mountainCavePos,0xbb77ff,0.8);
    // Heart fissure (south-west portal) — sealed until after the Great Storm
    const f=SITES[8], fy=f.baseH;
    const fg=new THREE.Group(); fg.position.set(f.x,fy,f.z); fg.rotation.y=-0.6; this.scene.add(fg);
    for(let i=0;i<9;i++){
      const a=i/9*Math.PI*2; const crys=new THREE.Mesh(new THREE.ConeGeometry(0.5,2.2+((i*37)%10)/6,5),
        new THREE.MeshStandardMaterial({color:0x2a4a55,roughness:0.4,flatShading:true}));
      crys.position.set(Math.cos(a)*3.4,0.8,Math.sin(a)*3.4); crys.rotation.set(Math.sin(a)*0.5,a,Math.cos(a)*0.5); crys.castShadow=true; fg.add(crys);
    }
    this.fissureRing=new THREE.Mesh(new THREE.TorusGeometry(2.6,0.28,10,28),
      new THREE.MeshStandardMaterial({color:0x1188aa,emissive:0x22ccff,emissiveIntensity:2.2,roughness:0.3,transparent:true,opacity:0.95}));
    this.fissureRing.position.y=2.8; this.fissureRing.castShadow=true; fg.add(this.fissureRing);
    const portal=new THREE.Mesh(new THREE.CircleGeometry(2.45,28),
      new THREE.MeshBasicMaterial({color:0x66d9ff,transparent:true,opacity:0.32,side:THREE.DoubleSide}));
    portal.position.y=2.8; fg.add(portal); this.fissurePortal=portal;
    this.fissureLight=new THREE.PointLight(0x33bbff,0,30); this.fissureLight.position.set(0,3,0); fg.add(this.fissureLight);
    this.fissurePos=new THREE.Vector3(f.x,fy+2,f.z);
    this.setFissureOpen(false);
    this.reg(f.x,f.z,3.0);
    // dark forest shrine crystal (third seal source is military; shrine holds loot/crystal node)
    const ds=SITES[9], dy=ds.baseH;
    for(let i=0;i<5;i++){ const a=i*1.3; this.cyl(0.4,0.55,3.2-i*0.3,this.mats.brick,ds.x+Math.cos(a)*2.6,dy+1.4,ds.z+Math.sin(a)*2.6,7).rotation.z=Math.cos(a)*0.16; }
    const shrineCrys=new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshStandardMaterial({color:0xffaa33,emissive:0xff9922,emissiveIntensity:1.8,roughness:0.3}));
    shrineCrys.position.set(ds.x,dy+1.8,ds.z); this.scene.add(shrineCrys); this.shrineCrystal=shrineCrys;
    this.dynamics.push({update:(dt,t)=>{ shrineCrys.rotation.y+=dt*0.7; shrineCrys.position.y=dy+1.8+Math.sin(t*1.6)*0.15; if(cr&&this.mountainCaveCrystal){ this.mountainCaveCrystal.rotation.y+=dt*0.5; } }});
  }
  setFissureOpen(on){
    this.fissureOpen=on;
    if(this.fissureRing){ this.fissureRing.material.emissiveIntensity=on?3.2:0.35; this.fissureRing.material.opacity=on?1:0.55; }
    if(this.fissurePortal) this.fissurePortal.material.opacity=on?0.4:0.05;
    if(this.fissureLight) this.fissureLight.intensity=on?70:0;
  }
  setMountainCrystal(on){ if(this.mountainCaveCrystal) this.mountainCaveCrystal.visible=!on; if(this.mountainCaveCrystalMat) this.mountainCaveCrystalMat.emissiveIntensity=on?0.2:1.4; }
  // ---------- underground laboratory + Heart Chamber ----------
  buildUnderground(){
    const Y=UNDERGROUND_Y; const g=new THREE.Group(); this.scene.add(g); this.underGroup=g;
    const floor=new THREE.Mesh(new THREE.CircleGeometry(58,48), new THREE.MeshStandardMaterial({map:loadTex('stone_bricks.png',10,10),color:0x9aa0a4,roughness:0.9}));
    floor.rotation.x=-Math.PI/2; floor.position.y=Y+0.12; floor.receiveShadow=true; g.add(floor);
    const rim=new THREE.Mesh(new THREE.RingGeometry(20,21.2,48), new THREE.MeshBasicMaterial({color:0x22ccff,transparent:true,opacity:0.5,side:THREE.DoubleSide}));
    rim.rotation.x=-Math.PI/2; rim.position.y=Y+0.2; g.add(rim); this.arenaRim=rim;
    const wallMat=new THREE.MeshStandardMaterial({map:loadTex('terrain3d/rock_albedo.jpg',10,3),color:0x6a6f72,roughness:1,side:THREE.BackSide});
    const wall=new THREE.Mesh(new THREE.CylinderGeometry(58,58,34,40,1,true), wallMat);
    wall.position.y=Y+17; g.add(wall);
    const ceil=new THREE.Mesh(new THREE.CircleGeometry(58,32), new THREE.MeshStandardMaterial({color:0x11151a,roughness:1,side:THREE.DoubleSide}));
    ceil.rotation.x=Math.PI/2; ceil.position.y=Y+34; g.add(ceil);
    // entrance door (south)
    const door=new THREE.Group(); door.position.set(0,Y,52); g.add(door);
    const doorSlab=this.box(7,9,1.2,this.mats.metal,0,4.5,0,0,door);
    const doorGlow=new THREE.Mesh(new THREE.TorusGeometry(2.8,0.18,8,26), new THREE.MeshStandardMaterial({color:0x22ccff,emissive:0x22ccff,emissiveIntensity:2}));
    doorGlow.position.set(0,4.5,-0.8); door.add(doorGlow);
    this.underDoorPos=new THREE.Vector3(0,Y+1.6,49);
    // perimeter lab pods, tanks, pipes (broken Project Eclipse facility)
    const podMat=this.mats.metal;
    for(let i=0;i<9;i++){
      const a=(i/9)*Math.PI*2+0.35; if(Math.abs(Math.sin(a))<0.2&&Math.cos(a)>0) continue;
      const x=Math.cos(a)*46, z=Math.sin(a)*46;
      const pod=new THREE.Group(); pod.position.set(x,Y,z); pod.rotation.y=-a+Math.PI/2; g.add(pod);
      this.box(7,4.2,4,podMat,0,2.1,0,0,pod);
      const win=new THREE.Mesh(new THREE.PlaneGeometry(5,2.2), new THREE.MeshStandardMaterial({color:0x0a2e22,emissive:i%3?0x0a3322:0x442200,emissiveIntensity:0.7,roughness:0.3}));
      win.position.set(0,2.3,-2.05); win.rotation.y=Math.PI; pod.add(win);
      this.cyl(0.3,0.3,6,new THREE.MeshStandardMaterial({color:0x7a8a88,metalness:0.6,roughness:0.5}),3.4,3,0.5,8,pod);
      this.cyl(0.5,0.5,3.4,podMat,-3.6,1.7,1,10,pod);
    }
    // ---- the Heart machine (north) ----
    const heartG=new THREE.Group(); heartG.position.set(0,Y,-36); g.add(heartG);
    this.cyl(11,13,1.2,this.mats.brick,0,0.6,0,24,heartG);
    for(let i=0;i<3;i++) this.box(10-i*2.4,0.8,2.2,this.mats.brick,0,1.4+i*0.8,4.6-i*1.4,0,heartG);
    const heartMat=new THREE.MeshStandardMaterial({color:0xff7a9a, emissive:0xff3377, emissiveIntensity:1.1, roughness:0.35, transparent:true, opacity:0.96});
    const heart=new THREE.Mesh(new THREE.SphereGeometry(5.2,28,22), heartMat);
    heart.scale.set(1,1.18,1); heart.position.y=8.5; heart.castShadow=true; heartG.add(heart);
    this.heartMesh=heart; this.heartMat=heartMat;
    // veins / crystal spikes around heart
    const spikeMat=new THREE.MeshStandardMaterial({color:0x66eaff,emissive:0x22bbdd,emissiveIntensity:1.4,roughness:0.25,flatShading:true,transparent:true,opacity:0.92});
    this.spikeMat=spikeMat;
    for(let i=0;i<10;i++){
      const a=i/10*Math.PI*2;
      const sp=new THREE.Mesh(new THREE.ConeGeometry(0.7,4.5+((i*29)%7)/2,5), spikeMat);
      sp.position.set(Math.cos(a)*6.4,6.5+((i*13)%3),Math.sin(a)*6.4);
      sp.rotation.set(Math.sin(a)*0.55,a,Math.cos(a)*0.55); sp.castShadow=true; heartG.add(sp);
    }
    const ring=new THREE.Mesh(new THREE.TorusGeometry(8.6,0.55,10,40), this.mats.metal);
    ring.position.y=8.5; ring.rotation.x=0.5; ring.castShadow=true; heartG.add(ring); this.heartRing=ring;
    const ring2=new THREE.Mesh(new THREE.TorusGeometry(10.2,0.3,8,40), new THREE.MeshStandardMaterial({color:0x33ccff,emissive:0x22aaff,emissiveIntensity:1.2,metalness:0.5,roughness:0.4}));
    ring2.position.y=8.5; ring2.rotation.z=0.4; heartG.add(ring2); this.heartRing2=ring2;
    const hl=new THREE.PointLight(0xff5588,420,95); hl.position.set(0,9,0); heartG.add(hl); this.heartLight=hl;
    const hl2=new THREE.PointLight(0x33ccff,220,65); hl2.position.set(0,5,8); heartG.add(hl2);
    // shield dome (boss)
    this.shieldMat=new THREE.MeshBasicMaterial({color:0x44ddff,transparent:true,opacity:0.16,side:THREE.DoubleSide,depthWrite:false});
    const shield=new THREE.Mesh(new THREE.SphereGeometry(15,28,18,0,Math.PI*2,0,Math.PI*0.62), this.shieldMat);
    shield.position.y=1.2; heartG.add(shield); this.bossShield=shield;
    // energy pylons (disable during boss fight)
    this.pylons=[];
    [[-17,-13],[17,-13],[-17,9],[17,9]].forEach(([x,z],i)=>{
      const pg=new THREE.Group(); pg.position.set(x,Y+1.2,z); g.add(pg);
      this.cyl(0.7,1.1,6.5,this.mats.metal,0,3.2,0,8,pg);
      const crys=new THREE.Mesh(new THREE.OctahedronGeometry(1.05), new THREE.MeshStandardMaterial({color:0x55eaff,emissive:0x22ccff,emissiveIntensity:3,roughness:0.2,transparent:true,opacity:0.95}));
      crys.position.y=8; crys.castShadow=true; pg.add(crys);
      const pl=new THREE.PointLight(0x33ccff,70,30); pl.position.y=8; pg.add(pl);
      this.pylons.push({group:pg,crystal:crys,mat:crys.material,light:pl,pos:new THREE.Vector3(x,Y+9,z),active:true});
      this.reg(x,z,1.5,'underground');
    });
    // control terminal (ending choice) on platform steps
    this.terminalPos=new THREE.Vector3(4.5,Y+2.6,-28);
    const term=new THREE.Group(); term.position.copy(this.terminalPos).setY(Y+1.2); term.rotation.y=Math.PI; g.add(term);
    this.box(1.8,1.5,0.7,this.mats.metal,0,0.75,0,0,term);
    const screen=new THREE.Mesh(new THREE.PlaneGeometry(1.5,1.0), new THREE.MeshStandardMaterial({color:0x06222e,emissive:0x22ddff,emissiveIntensity:1.6}));
    screen.position.set(0,1.8,-0.2); screen.rotation.x=-0.35; screen.rotation.y=Math.PI; term.add(screen);
    this.terminalScreenMat=screen.material;
    this.pulseAt(new THREE.Vector3(4.5,Y+3,-28),0xff5577,0.7);
    // recording terminals
    this.recordings=[];
    [[-12,-22],[13,-20],[-24,6]].forEach(([x,z],i)=>{
      const rg=new THREE.Group(); rg.position.set(x,Y,z); rg.rotation.y=-Math.atan2(x,z)+Math.PI; g.add(rg);
      this.box(1.2,1.3,0.6,this.mats.metal,0,0.65,0,0,rg);
      const scr=new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.6), new THREE.MeshStandardMaterial({color:0x0a2015,emissive:0x33ff88,emissiveIntensity:1.9}));
      scr.position.set(0,1.5,0.34); scr.rotation.x=-0.3; rg.add(scr);
      this.recordings.push({pos:new THREE.Vector3(x,Y+1.6,z), mat:scr.material});
    });
    this.heartChamberPos=new THREE.Vector3(0,Y+2,-24);
    this.underSpawn=new THREE.Vector3(0,Y+1.2,44);
    this.dynamics.push({update:(dt,t)=>{
      const beat=1+Math.pow(Math.max(0,Math.sin(t*2.1)),3)*0.09;
      if(this.heartMesh) this.heartMesh.scale.set(beat,1.18*beat,beat);
      if(this.heartRing){ this.heartRing.rotation.z+=dt*0.25; this.heartRing.rotation.x=0.5+Math.sin(t*0.4)*0.18; }
      if(this.heartRing2){ this.heartRing2.rotation.z-=dt*0.18; this.heartRing2.rotation.y+=dt*0.12; }
      if(this.heartLight) this.heartLight.intensity=400+Math.sin(t*2.1)*110;
      this.pylons.forEach((p,i)=>{ if(p.active){ p.crystal.rotation.y+=dt*1.2; p.crystal.position.y=8+Math.sin(t*1.8+i)*0.2; } });
      if(this.arenaRim) this.arenaRim.material.opacity=0.35+Math.sin(t*1.5)*0.15;
    }});
  }
  setPylonOff(i){
    const p=this.pylons[i]; if(!p)return; p.active=false;
    p.mat.emissiveIntensity=0.15; p.mat.color.set(0x224444); p.light.intensity=0; p.crystal.position.y=6.4;
  }
  setBossShield(on,frac=1){
    if(this.shieldMat){ this.shieldMat.opacity=on?0.10+0.12*frac:0; this.bossShield.visible=on; }
  }
  buildClouds(){
    const tex=cloudSpriteTex();
    for(let i=0;i<15;i++){
      const g=new THREE.Group();
      const n=2+Math.floor(Math.random()*2);
      for(let j=0;j<n;j++){
        const m=new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,opacity:0.5+Math.random()*0.3});
        const s=new THREE.Sprite(m);
        const w=90+Math.random()*80;
        s.scale.set(w,w*0.36,1);
        s.position.set((j-n/2)*46,(Math.random()-0.5)*7,(Math.random()-0.5)*22);
        g.add(s);
      }
      g.position.set(Math.random()*700-350, 105+Math.random()*50, Math.random()*700-350);
      this.scene.add(g); this.clouds.push(g);
    }
    // Low mist banks over valley/beach/forest edge (fake volumetric height-fog);
    // opacity is driven by opts.mist from main.js (dawn/night humidity).
    this.mists=[];
    const mistTex=cloudSpriteTex();
    const mistSpots=[[35,45],[18,18],[4,72],[-58,-12],[-80,-35]]; // valley + dark forest (kept off the spawn beach)
    for(const [mx,mz] of mistSpots){
      const mm=new THREE.MeshBasicMaterial({map:mistTex,color:0xe8f2fb,transparent:true,opacity:0,depthWrite:false});
      const mg=new THREE.PlaneGeometry(85,30); mg.rotateX(-Math.PI/2);
      const m1=new THREE.Mesh(mg,mm);
      m1.position.set(mx,Math.max(groundHeight(mx,mz)+1.6,WATER_Y+2.0),mz);
      m1.rotation.y=Math.random()*3.14; m1.renderOrder=5;
      this.scene.add(m1);
      this.mists.push({mesh:m1,mat:mm,cx:mx,base:0.15+Math.random()*0.12,phase:Math.random()*6.28,spin:(Math.random()-0.5)*0.02});
    }
  }
  buildBeacon(){
    const beacon=new THREE.Mesh(new THREE.CylinderGeometry(0.75,0.75,46,14,1,true),
      new THREE.MeshBasicMaterial({color:0xffdd55,transparent:true,opacity:0.08,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
    beacon.position.set(0,-200,0); beacon.visible=false; this.scene.add(beacon); this.objectiveBeacon=beacon;
    const ring=new THREE.Mesh(new THREE.TorusGeometry(1.8,0.12,8,30), new THREE.MeshBasicMaterial({color:0xffdd55,transparent:true,opacity:0.85}));
    ring.rotation.x=Math.PI/2; ring.visible=false; this.scene.add(ring); this.objectiveRing=ring;
  }
  setObjectiveMarker(pos,zone){
    if(!pos){ this.objectiveBeacon.visible=false; this.objectiveRing.visible=false; return; }
    const gy=zone==='underground'?UNDERGROUND_Y:groundHeight(pos.x,pos.z);
    this.objectiveBeacon.position.set(pos.x,gy+23,pos.z); this.objectiveBeacon.visible=true;
    this.objectiveRing.position.set(pos.x,gy+0.35,pos.z); this.objectiveRing.visible=true;
    this.objectiveBeacon.material.color.set(zone==='underground'?0x55ddff:0xffdd55);
  }

  // ---------- resource / loot nodes ----------
  addNode(kind,x,z,label,opts={}){
    const y=groundHeight(x,z);
    const pos=new THREE.Vector3(x, opts.y!==undefined?opts.y:y, z);
    const node={ id:kind+'_'+this.nodes.length, kind, pos, label, radius:opts.radius||3.2,
      amount:opts.amount??1, max:opts.amount??1, respawn:opts.respawn??90, available:true, timer:0,
      loot:opts.loot||null, special:opts.special||null, group:opts.group||null, zone:opts.zone||'surface' };
    this.nodes.push(node); return node;
  }
  buildNodes(){
    const rng=mulberry32(777);
    const berryMat=new THREE.MeshStandardMaterial({color:0x3f6d2a,roughness:1,flatShading:true});
    const berryRed=new THREE.MeshBasicMaterial({color:0xd84a6a});
    const makeBush=(x,z,berries=true)=>{
      const g=new THREE.Group(); const y=groundHeight(x,z); g.position.set(x,y,z); this.scene.add(g);
      for(let i=0;i<3;i++){ const b=new THREE.Mesh(new THREE.IcosahedronGeometry(0.75,1),berryMat); b.position.set((i-1)*0.6,0.65,(i%2)*0.5-0.25); b.scale.y=0.75; b.castShadow=true; g.add(b); }
      if(berries) for(let i=0;i<9;i++){ const s=new THREE.Mesh(new THREE.SphereGeometry(0.11,8,8),berryRed); const a=rng()*6.28; s.position.set(Math.cos(a)*0.95,0.6+rng()*0.55,Math.sin(a)*0.95); g.add(s); }
      this.reg(x,z,0.6);
      return g;
    };
    const spots=[[30,30],[55,-20],[70,20],[-30,45],[10,-35],[-60,-10],[85,30],[20,75],[-15,-30],[48,62],[-75,60],[100,-30],[-40,-70],[12,-70],[75,-75],[-110,-20],[35,95],[-25,85]];
    spots.forEach(([x,z])=>{ const g=makeBush(x,z,true); this.addNode('berryBush',x,z,'Gather berries',{group:g,amount:3,respawn:120}); });
    // fruit trees (mango) — small fruit spheres on spots recorded during scatter
    (this.fruitTreeSpots||[]).slice(0,14).forEach(p=>{
      const g=new THREE.Group(); g.position.set(p.pos.x,p.pos.y+1.2,p.pos.z); this.scene.add(g);
      const mat=new THREE.MeshStandardMaterial({color:0xffaa33,roughness:0.6,emissive:0x442200,emissiveIntensity:0.4});
      for(let i=0;i<6;i++){ const a=rng()*6.28; const m=new THREE.Mesh(new THREE.SphereGeometry(0.22,9,9),mat); m.position.set(Math.cos(a)*1.7,Math.random()*1.4,Math.sin(a)*1.7); m.scale.y=1.25; g.add(m); }
      this.addNode('fruitTree',p.pos.x,p.pos.z,'Pick mangoes',{group:g,amount:3,respawn:150,y:p.pos.y});
    });
    // coconut palms (marked trees near beach)
    [[52,88],[70,92],[44,102],[80,100],[58,80]].forEach(([x,z])=>{
      const g=new THREE.Group(); const y=groundHeight(x,z); g.position.set(x,y+4.4,z); this.scene.add(g);
      const mat=new THREE.MeshStandardMaterial({color:0x7a5a34,roughness:0.9});
      for(let i=0;i<4;i++){ const a=i*1.7; const c=new THREE.Mesh(new THREE.SphereGeometry(0.3,10,10),mat); c.position.set(Math.cos(a)*0.55,-0.2,Math.sin(a)*0.55); g.add(c); }
      this.addNode('coconutPalm',x,z,'Take coconuts',{group:g,amount:3,respawn:140,y:y+2});
    });
    // mineral rocks (stone +, rare crystal, mountain/military/dark)
    const minSpots=[[-15,-70],[-35,-95],[5,-95],[-55,-60],[95,-48],[88,-62],[-95,-50],[20,-115],[-70,-95],[60,-90]];
    minSpots.forEach(([x,z],i)=>{
      const g=new THREE.Group(); const y=groundHeight(x,z); g.position.set(x,y,z); this.scene.add(g);
      const r=new THREE.Mesh(new THREE.DodecahedronGeometry(1.1,0),this.mats.rock); r.position.y=0.6; r.castShadow=true; g.add(r);
      const fleck=new THREE.MeshStandardMaterial({color:i%3?0x9a8a70:0x66eaff,emissive:i%3?0x000000:0x2299bb,emissiveIntensity:i%3?0:1.2,roughness:0.4});
      for(let k=0;k<4;k++){ const s=new THREE.Mesh(new THREE.OctahedronGeometry(0.2),fleck); s.position.set((rng()-0.5)*1.4,0.5+rng()*0.8,(rng()-0.5)*1.4); g.add(s); }
      this.reg(x,z,1.0);
      this.addNode(i%3?'mineralRock':'crystalRock',x,z, i%3?'Mine stone':'Mine crystal rock',{group:g,amount:i%3?4:2,respawn:180});
    });
    // searchable crates / wreck loot
    const crate=(x,z,label,loot)=>{
      const g=new THREE.Group(); const y=groundHeight(x,z); g.position.set(x,y,z); this.scene.add(g);
      this.box(1.25,1.0,1.25,this.mats.metal,0,0.5,0,rng()*3,g); this.box(1.35,0.22,1.35,this.mats.planks,0,1.05,0,0,g);
      this.reg(x,z,0.95);
      return this.addNode('lootCrate',x,z,label,{group:g,amount:1,respawn:0,loot});
    };
    crate(63,106,'Search wreckage',['wood','wood','metalScrap','fiber','coconut']);
    crate(66,112,'Search wreck containers',['metalScrap','wire','fuelCan']);
    crate(99,-50,'Search military supplies',['bandage','ammo','ammo','metalScrap']);
    crate(91,-60,'Search military crates',['metalScrap','wire','bandage','steelBlade']);
    crate(85,-52,'Open supply crate',['ammo','cookedMeat','metalScrap']);
    crate(42,-94,'Search research supplies',['bandage','wire','metalScrap','herbs']);
    crate(-46,16,'Search old house stores',['berry','bandage','fiber']);
    crate(-80,20,'Search ruins cache',['crystal','bone','herbs']);
    // scattered sticks & stones piles (quick early-game gathering)
    for(let i=0;i<26;i++){
      const a=rng()*6.28, rr=25+rng()*90; const x=Math.cos(a)*rr+30, z=Math.sin(a)*rr+40;
      const h=groundHeight(x,z); if(h<1.2||h>22) continue;
      const isWood=i%2===0;
      const g=new THREE.Group(); g.position.set(x,h,z); this.scene.add(g);
      if(isWood){ for(let k=0;k<3;k++){ const log=this.cyl(0.09,0.11,1.1,this.mats.bark,(k-1)*0.25,0.12,k*0.2-0.2,6,g); log.rotation.z=Math.PI/2; log.rotation.y=k*0.7; } }
      else { for(let k=0;k<3;k++){ const st=new THREE.Mesh(new THREE.DodecahedronGeometry(0.28,0),this.mats.rock); st.position.set((k-1)*0.35,0.18,k*0.22-0.2); st.castShadow=true; g.add(st); } }
      this.addNode(isWood?'stickPile':'stonePile',x,z,isWood?'Collect wood':'Collect stone',{group:g,amount:2,respawn:110});
    }
    // special story nodes (actions handled by the story engine in main.js)
    this.addNode('notebook',this.houseNotebookPos.x,this.houseNotebookPos.z,'Read the notebook',{y:this.houseNotebookPos.y,special:'notebook',radius:3.4});
    this.addNode('radio',this.radioPos.x,this.radioPos.z,'Use the radio',{y:this.radioPos.y,special:'radio',radius:3.6});
    this.addNode('towerRepair',this.towerPos.x,this.towerPos.z,'Repair radio tower (6 scrap + 2 wire)',{y:this.towerPos.y,special:'tower',radius:4});
    this.addNode('ancientMap',this.ruinsMapPos.x,this.ruinsMapPos.z,'Take the ancient map',{y:this.ruinsMapPos.y,special:'map',radius:4});
    this.seals.forEach((s,i)=>this.addNode('seal',s.pos.x,s.pos.z,`Activate Heart Seal ${i+1}`,{y:s.pos.y,special:'seal'+i,radius:4.2}));
    this.addNode('mountainCrystal',this.mountainCavePos.x,this.mountainCavePos.z,'Take the cave crystal',{y:this.mountainCavePos.y,special:'caveCrystal',radius:4.4});
    this.addNode('shrineCrystal',-98,-52,'Take the shrine crystal',{y:groundHeight(-98,-52)+1.8,special:'shrineCrystal',radius:4});
    this.addNode('heartPortal',this.fissurePos.x,this.fissurePos.z,'Enter the Heart Chamber',{y:this.fissurePos.y,special:'portal',radius:4.6});
    this.addNode('mountainCave',this.mountainCavePos.x,this.mountainCavePos.z,'Enter mountain cave',{y:this.mountainCavePos.y,special:'mountainCave',radius:4.6});
    this.recordings.forEach((r,i)=>this.addNode('recording',r.pos.x,r.pos.z,`Play recording ${i+1}`,{y:r.pos.y,special:'rec'+i,radius:3.6,zone:'underground'}));
    this.addNode('heartTerminal',this.terminalPos.x,this.terminalPos.z,'Use the Heart control terminal',{y:this.terminalPos.y,special:'terminal',radius:4.2,zone:'underground'});
    this.addNode('underExit',0,49,'Return to the surface',{y:UNDERGROUND_Y+1.6,special:'underExit',radius:4,zone:'underground'});
    this.pylons.forEach((p,i)=>this.addNode('pylon',p.pos.x,p.pos.z,`Destroy energy pylon ${i+1}`,{y:p.pos.y,special:'pylon'+i,radius:4.4,zone:'underground'}));
  }
  setNodeAvailable(node,on){
    node.available=on; if(node.group) node.group.visible=on;
    if(on) node.amount=node.max;
  }
  // ---------- player-built structures ----------
  buildPlaced(id,pos,ry,savedLight=true){
    const g=new THREE.Group(); g.position.copy(pos); g.rotation.y=ry; this.scene.add(g);
    const dyn={ group:g, id, light:null, flame:null, age:0, pos:pos.clone(), zone: pos.y<-30?'underground':'surface' };
    const flame=(x,y,z,s=1)=>{
      const sp=new THREE.Sprite(this.mats.flame); sp.position.set(x,y,z); sp.scale.set(1.1*s,1.5*s,1); g.add(sp); dyn.flame=sp;
      const l=new THREE.PointLight(0xff9944,26,19,1.6); l.position.set(x,y+0.4,z); g.add(l); dyn.light=l; return sp;
    };
    if(id==='campfire'){
      for(let i=0;i<8;i++){ const a=i/8*6.28; const st=new THREE.Mesh(new THREE.DodecahedronGeometry(0.32,0),this.mats.rock); st.position.set(Math.cos(a)*1.05,0.22,Math.sin(a)*1.05); st.castShadow=true; g.add(st); }
      for(let i=0;i<4;i++){ const log=this.cyl(0.09,0.11,1.5,this.mats.bark,0,0.28,0,6,g); log.rotation.set(Math.PI/2.4,i*1.57,0); }
      flame(0,1.0,0,1.1);
      { const sTex=smokeTex(); dyn.smoke=[];
        for(let i=0;i<6;i++){
          const sm=new THREE.SpriteMaterial({map:sTex,color:0x9aa4ab,transparent:true,opacity:0,depthWrite:false});
          const sp=new THREE.Sprite(sm); sp.position.set(0,1.4,0); sp.renderOrder=6; g.add(sp);
          dyn.smoke.push({sp,ph:i/6});
        } }
      this.reg(pos.x,pos.z,1.25,dyn.zone);
    } else if(id==='shelter'||id==='bed'){
      const pole=(x,z,h)=>this.cyl(0.09,0.13,h,this.mats.bark,x,h/2,z,7,g);
      pole(-2.1,1.5,2.9); pole(2.1,1.5,2.9); pole(-2.1,-1.5,1.5); pole(2.1,-1.5,1.5);
      const ridge=this.cyl(0.07,0.07,4.9,this.mats.bark,0,2.84,1.5,7,g); ridge.rotation.z=Math.PI/2;
      const thatch=new THREE.MeshStandardMaterial({map:thatchTex(),side:THREE.DoubleSide,roughness:1});
      const roof=this.box(5.0,0.13,3.9,thatch,0,2.2,-0.05,0,g); roof.rotation.x=-Math.atan2(1.4,3.0);
      if(id==='bed'){ this.box(2.6,0.35,1.4,this.mats.planks,0,0.45,-0.4,0,g); this.box(2.5,0.25,1.3,new THREE.MeshStandardMaterial({color:0x6d8a44,roughness:1}),0,0.72,-0.4,0,g); }
      else { this.box(2.4,0.2,1.5,this.mats.canvas,0,0.35,0.5,0.3,g); }
      this.reg(pos.x,pos.z,2.2,dyn.zone);
    } else if(id==='wall'){
      this.box(4.6,2.7,0.35,this.mats.planks,0,1.35,0,0,g);
      for(const x of [-2.1,0,2.1]) this.box(0.35,3.1,0.5,this.mats.bark,x,1.55,0,0,g);
      // collider circles along the wall
      for(let k=-1;k<=1;k++) this.reg(pos.x+Math.cos(ry)*k*1.6, pos.z-Math.sin(ry)*k*1.6, 1.1, dyn.zone);
    } else if(id==='storage'){
      this.box(1.7,1.2,1.7,this.mats.planks,0,0.6,0,0,g); this.box(1.85,0.25,1.85,this.mats.bark,0,1.3,0,0,g);
      this.reg(pos.x,pos.z,1.2,dyn.zone);
    } else if(id==='workbench'){
      this.box(2.8,0.25,1.4,this.mats.planks,0,1.0,0,0,g);
      for(const [x,z] of [[-1.2,-0.5],[1.2,-0.5],[-1.2,0.5],[1.2,0.5]]) this.cyl(0.1,0.12,1.0,this.mats.bark,x,0.5,z,6,g);
      this.box(0.7,0.3,0.4,this.mats.metal,-0.6,1.3,0.2,0.5,g); this.box(0.5,0.15,0.8,this.mats.rock,0.7,1.2,-0.2,-0.4,g);
      dyn.station=true; this.reg(pos.x,pos.z,1.5,dyn.zone);
    } else if(id==='farm'){
      this.box(3.2,0.5,2.4,new THREE.MeshStandardMaterial({map:loadTex('forest_floor.png',2,2),color:0x8a6a44,roughness:1}),0,0.25,0,0,g);
      for(let i=0;i<4;i++) this.box(3.3,0.18,0.25,this.mats.bark,0,0.5,-0.9+i*0.6,0,g);
      const sprouts=new THREE.Group(); g.add(sprouts);
      for(let i=0;i<8;i++){ const s=new THREE.Mesh(new THREE.ConeGeometry(0.22,0.6,6),new THREE.MeshStandardMaterial({color:0x5d9a3e,roughness:1,flatShading:true})); s.position.set(-1.3+(i%4)*0.85,0.75,-0.5+Math.floor(i/4)*1.0); sprouts.add(s); }
      dyn.sprouts=sprouts; this.reg(pos.x,pos.z,1.8,dyn.zone);
    } else if(id==='trap'){
      this.box(2.6,0.3,2.6,this.mats.bark,0,0.15,0,0,g);
      const spikeMat=new THREE.MeshStandardMaterial({color:0xa8845a,roughness:0.9,flatShading:true});
      for(let i=0;i<9;i++){ const sp=new THREE.Mesh(new THREE.ConeGeometry(0.2,1.3,6),spikeMat); sp.position.set(-0.8+(i%3)*0.8,0.85,-0.8+Math.floor(i/3)*0.8); sp.castShadow=true; g.add(sp); }
      dyn.trap=true;
    } else if(id==='collector'){
      this.cyl(0.75,0.6,1.3,this.mats.planks,0,0.65,0,10,g);
      const fun=new THREE.Mesh(new THREE.ConeGeometry(1.5,0.9,12,1,true), new THREE.MeshStandardMaterial({map:loadTex('palm_leaf.png'),alphaTest:0.4,side:THREE.DoubleSide,color:0x9ab06a,roughness:1}));
      fun.position.y=1.9; fun.rotation.x=Math.PI; g.add(fun);
      this.reg(pos.x,pos.z,1.0,dyn.zone);
    } else if(id==='torchPost'){
      this.cyl(0.09,0.13,2.6,this.mats.bark,0,1.3,0,7,g);
      flame(0,2.9,0,0.8);
      this.reg(pos.x,pos.z,0.45,dyn.zone);
    }
    this.placed.push(dyn);
    this.dynamics.push({update:(dt,t)=>{
      if(dyn.flame){ const s=1+Math.sin(t*11+pos.x)*0.16+Math.sin(t*23)*0.07; dyn.flame.scale.set(1.1*s,1.55*s,1); }
      if(dyn.smoke) for(const sm of dyn.smoke){ const cy=(t*0.13+sm.ph)%1;
        sm.sp.position.set(Math.sin(t*0.9+sm.ph*9)*0.22*cy+cy*0.9, 1.3+cy*3.4, Math.cos(t*0.7+sm.ph*7)*0.18*cy);
        const sc=0.55+cy*2.3; sm.sp.scale.set(sc,sc,1);
        sm.sp.material.opacity=Math.sin(cy*Math.PI)*0.26; }
      if(dyn.light) dyn.light.intensity=24+Math.sin(t*13+pos.x*2)*5+Math.sin(t*29)*3;
      if(dyn.sprouts){ const sc=Math.min(1.3,0.35+dyn.age/50); dyn.sprouts.scale.set(sc,sc,sc); }
    }});
    return dyn;
  }
  buildRaft(){
    const g=new THREE.Group();
    for(let i=0;i<6;i++){ const log=this.cyl(0.28,0.3,5.4,this.mats.bark,-1.5+i*0.6,0.3,0,8,g); log.rotation.x=Math.PI/2; }
    this.box(3.6,0.18,1.1,this.mats.planks,0,0.62,-1.6,0,g); this.box(3.6,0.18,1.1,this.mats.planks,0,0.62,1.6,0,g);
    this.cyl(0.09,0.11,4.4,this.mats.bark,0,2.4,-1.2,7,g);
    const sail=new THREE.Mesh(new THREE.PlaneGeometry(2.8,2.6), new THREE.MeshStandardMaterial({map:loadTex('canvas.png',2,2),side:THREE.DoubleSide,roughness:1,color:0xe8dcc0}));
    sail.position.set(0,3.0,-1.15); sail.castShadow=true; g.add(sail);
    const crate=this.box(1.0,0.8,1.0,this.mats.planks,0.9,1.0,1.4,0.4,g);
    return g;
  }
  // cooked-meat / torch hand flame etc handled in main.

  update(dt, opts={}){
    this.time+=dt; const t=this.time;
    windUniform.value=t;
    if(this.oceanUniforms){ this.oceanUniforms.uTime.value=t;
      if(opts.sunDir) this.oceanUniforms.uSunDir.value.copy(opts.sunDir); }
    if(this.riverTex) this.riverTex.offset.y-=dt*0.55;
    if(this.waterfallTex) this.waterfallTex.offset.y-=dt*1.4;
    const windBoost = opts.storm?2.4:1;
    for(const c of this.clouds){ c.position.x+=dt*(1.2*windBoost+opts.wind||0); if(c.position.x>420)c.position.x=-420; }
    if(this.mists){ const mistF=(opts.mist!==undefined?opts.mist:0);
      for(const m of this.mists){ m.mat.opacity=m.base*mistF*(0.75+0.25*Math.sin(this.time*0.13+m.phase));
        m.mesh.rotation.y+=dt*m.spin; m.mesh.position.x=m.cx+Math.sin(this.time*0.021+m.phase)*7; } }
    if(this.fissureOpen&&this.fissureRing){ this.fissureRing.rotation.z+=dt*0.8; this.fissureRing.rotation.x=Math.sin(t*0.7)*0.25; }
    if(this.objectiveBeacon&&this.objectiveBeacon.visible){ this.objectiveBeacon.material.opacity=0.12+Math.sin(t*2.4)*0.05; this.objectiveBeacon.rotation.y+=dt*0.4; }
    // node respawn timers
    for(const n of this.nodes){
      if(!n.available && n.respawn>0){
        n.timer+=dt;
        if(n.timer>=n.respawn){ n.timer=0; this.setNodeAvailable(n,true); }
      }
    }
    // placed farm growth & trap damage handled by gameplay code via age here:
    for(const p of this.placed) p.age+=dt;
    // limit dynamic lights: only nearest 3 placed lights glow strong
    if(opts.playerPos){
      let lights=this.placed.filter(p=>p.light);
      lights.sort((a,b)=>a.pos.distanceToSquared(opts.playerPos)-b.pos.distanceToSquared(opts.playerPos));
      lights.forEach((p,i)=>{ p.light.visible = i<3; });
    }
    for(const d of this.dynamics) d.update && d.update(dt,t);
  }
}
function smoothstep(a,b,x){ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); }

