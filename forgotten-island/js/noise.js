// noise.js — runtime PROCEDURAL NOISE (seeded, tileable).
// Value-noise fBm with lattice wrapping per octave, so textures tile seamlessly
// at any repeat. Used for the terrain detail + normal maps at runtime; the
// offline PBR maps in assets/textures/pbr/ are baked by tools/generate_assets.py
// from the same family of noise.
import * as THREE from 'three';

function hash2(ix, iy, seed){
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 974634211);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967295);
}
function smooth(t){ return t * t * (3 - 2 * t); }
export function tileableNoise(u, v, seed = 2045, octaves = 5, basePeriod = 4){
  let sum = 0, amp = 0.55, norm = 0, period = basePeriod;
  for(let o = 0; o < octaves; o++){
    const x = u * period, y = v * period;
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = smooth(x - ix), fy = smooth(y - iy);
    const x0 = ((ix % period) + period) % period, x1 = (x0 + 1) % period;
    const y0 = ((iy % period) + period) % period, y1 = (y0 + 1) % period;
    const s = seed + o * 1013;
    const v00 = hash2(x0, y0, s), v10 = hash2(x1, y0, s), v01 = hash2(x0, y1, s), v11 = hash2(x1, y1, s);
    const val = (v00 + (v10 - v00) * fx) + ((v01 + (v11 - v01) * fx) - (v00 + (v10 - v00) * fx)) * fy;
    sum += val * amp; norm += amp;
    amp *= 0.55; period = Math.min(period * 2, 256);
  }
  return sum / norm; // 0..1
}
// Grayscale canvas texture around `base` (±amp), RepeatWrapping.
export function makeTileableNoiseTexture({ size = 256, seed = 2045, octaves = 5, base = 0.80, amp = 0.20, repeat = 1 } = {}){
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for(let y = 0; y < size; y++){
    for(let x = 0; x < size; x++){
      const n = tileableNoise(x / size, y / size, seed, octaves);
      const g = Math.max(0, Math.min(255, (base + (n - 0.5) * 2 * amp) * 255));
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = g; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
// Sobel height→normal conversion (wrap-around edges = tileable), for canvas textures.
export function heightToNormalTexture(sourceTex, strength = 2.2){
  const src = sourceTex.image;
  const w = src.width, hgt = src.height;
  const sctx = src.getContext('2d');
  const data = sctx.getImageData(0, 0, w, hgt).data;
  const height = new Float32Array(w * hgt);
  for(let i = 0; i < w * hgt; i++) height[i] = data[i * 4] / 255;
  const at = (x, y) => height[(((y % hgt) + hgt) % hgt) * w + (((x % w) + w) % w)];
  const c = document.createElement('canvas'); c.width = w; c.height = hgt;
  const ctx = c.getContext('2d');
  const out = ctx.createImageData(w, hgt);
  for(let y = 0; y < hgt; y++){
    for(let x = 0; x < w; x++){
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx, ny = dy, nz = 1;
      const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
      const i = (y * w + x) * 4;
      out.data[i] = (nx * 0.5 + 0.5) * 255;
      out.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      out.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.copy(sourceTex.repeat);
  return tex; // NoColorSpace (linear) — correct for normal maps
}
