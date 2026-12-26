import { DynamicTexture, Mesh, PBRMaterial, Scene, Texture, VertexData } from "@babylonjs/core";
import { WorldConfig } from "@/core/Config";
import { IslandHeightmap, Biome } from "./IslandHeightmap";

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

function hash2(x: number, y: number): number {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

/**
 * Builds the island terrain from the shared IslandHeightmap.
 *
 * The material is a physically based one driven by a hand-painted macro
 * atlas: every texel is coloured from real height/slope/moisture data, so
 * the beach reads as wet-to-dry sand with a foam line, the flats as dry
 * savannah grass, the slopes as exposed rock and the summits as pale stone --
 * instead of one texture repeated everywhere. A tiling micro-normal map adds
 * the sand grain and rock relief the atlas is too coarse to hold.
 */
export class TerrainSystem {
    public readonly mesh: Mesh;
    public readonly heightmap: IslandHeightmap;
    public readonly material: PBRMaterial;
    private size: number;

    constructor(private scene: Scene) {
        this.heightmap = new IslandHeightmap();
        this.size = WorldConfig.terrainSize;
        this.mesh = this.buildMesh();
        this.material = this.buildMaterial();
        this.mesh.material = this.material;
        this.mesh.checkCollisions = true;
        this.mesh.receiveShadows = true;
        this.mesh.freezeWorldMatrix();
    }

    private buildMesh(): Mesh {
        const subdivisions = WorldConfig.terrainSubdivisions;
        const size = this.size;
        const verticesPerSide = subdivisions + 1;
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        const colors: number[] = [];

        const half = size / 2;
        for (let iz = 0; iz < verticesPerSide; iz++) {
            for (let ix = 0; ix < verticesPerSide; ix++) {
                const x = (ix / subdivisions) * size - half;
                const z = (iz / subdivisions) * size - half;
                const h = this.heightmap.getHeight(x, z);
                positions.push(x, h, z);
                uvs.push((x + half) / size, (z + half) / size);
                colors.push(1, 1, 1, 1);
            }
        }

        for (let iz = 0; iz < subdivisions; iz++) {
            for (let ix = 0; ix < subdivisions; ix++) {
                const i0 = iz * verticesPerSide + ix;
                const i1 = i0 + 1;
                const i2 = i0 + verticesPerSide;
                const i3 = i2 + 1;
                indices.push(i0, i2, i1);
                indices.push(i1, i2, i3);
            }
        }

        const normals: number[] = [];
        VertexData.ComputeNormals(positions, indices, normals);

        const vertexData = new VertexData();
        vertexData.positions = positions;
        vertexData.indices = indices;
        vertexData.normals = normals;
        vertexData.uvs = uvs;
        vertexData.colors = colors;

        const mesh = new Mesh("islandTerrain", this.scene);
        vertexData.applyToMesh(mesh, false);
        return mesh;
    }

    /** Paints sand/grass/rock/foam into one atlas from the real heightfield. */
    private buildAlbedoAtlas(): Texture {
        const res = 512;
        const dt = new DynamicTexture("terrainAlbedo", res, this.scene, false);
        const ctx = dt.getContext() as CanvasRenderingContext2D;
        const image = ctx.createImageData(res, res);
        const data = image.data;
        const size = this.size;
        const half = size / 2;
        const step = size / res;

        // One height evaluation per texel, slopes derived from neighbours.
        const grid = new Float32Array((res + 1) * (res + 1));
        for (let y = 0; y <= res; y++) {
            for (let x = 0; x <= res; x++) {
                grid[y * (res + 1) + x] = this.heightmap.getHeight((x / res) * size - half, (y / res) * size - half);
            }
        }

        const sand = [0.84, 0.75, 0.58];
        const wetSand = [0.55, 0.49, 0.39];
        const grass = [0.4, 0.5, 0.24];
        const jungle = [0.24, 0.36, 0.17];
        const rock = [0.5, 0.48, 0.44];
        const peak = [0.68, 0.67, 0.64];
        const foam = [0.93, 0.93, 0.88];

        for (let py = 0; py < res; py++) {
            for (let px = 0; px < res; px++) {
                const x = (px / res) * size - half;
                const z = (py / res) * size - half;
                const h = grid[py * (res + 1) + px];
                const hx = grid[py * (res + 1) + Math.min(res, px + 1)];
                const hz = grid[Math.min(res, py + 1) * (res + 1) + px];
                const slope = Math.min(1, Math.hypot(hx - h, hz - h) / step / 6);
                const moisture = this.heightmap.getMoisture(x, z);

                const sandW = 1 - smoothstep(1.1, 4.6, h);
                let rockW = smoothstep(0.32, 0.62, slope) * 0.95 + smoothstep(26, 52, h) * 0.55;
                rockW = Math.min(1, rockW);
                let grassW = (1 - sandW) * (1 - rockW);
                const peakW = smoothstep(52, 74, h) * (0.55 + slope * 0.45);
                rockW = Math.max(0, rockW - peakW * 0.7);
                grassW = Math.max(0, grassW - peakW);

                // Wet band: darker, cooler sand just above the waterline, with a
                // bright foam lip exactly at the shore.
                const wet = smoothstep(1.7, 0.05, h) * (h < 1.7 ? 1 : 0);
                const shoreFoam = smoothstep(0.42, 0.02, Math.abs(h - 0.04)) * 0.85;

                let r = sand[0] * sandW + grass[0] * grassW + rock[0] * rockW + peak[0] * peakW;
                let g = sand[1] * sandW + grass[1] * grassW + rock[1] * rockW + peak[1] * peakW;
                let b = sand[2] * sandW + grass[2] * grassW + rock[2] * rockW + peak[2] * peakW;

                // Moisture pushes grass toward darker jungle green.
                const jungleMix = grassW * smoothstep(0.45, 0.8, moisture);
                r = r * (1 - jungleMix) + jungle[0] * jungleMix;
                g = g * (1 - jungleMix) + jungle[1] * jungleMix;
                b = b * (1 - jungleMix) + jungle[2] * jungleMix;

                r = r * (1 - wet) + wetSand[0] * wet;
                g = g * (1 - wet) + wetSand[1] * wet;
                b = b * (1 - wet) + wetSand[2] * wet;

                // Grain + patchiness at two scales.
                const grain = 1 + (valueNoise(px * 0.55, py * 0.55) - 0.5) * 0.16;
                const patch = 1 + (valueNoise(px * 0.08 + 11.3, py * 0.08 + 7.1) - 0.5) * 0.2;
                const shade = grain * patch;

                r = r * shade;
                g = g * shade;
                b = b * shade;

                r = r * (1 - shoreFoam) + foam[0] * shoreFoam;
                g = g * (1 - shoreFoam) + foam[1] * shoreFoam;
                b = b * (1 - shoreFoam) + foam[2] * shoreFoam;

                const idx = (py * res + px) * 4;
                data[idx] = Math.max(0, Math.min(255, Math.round(r * 255)));
                data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
                data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
                data[idx + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
        dt.update(false);
        dt.wrapU = Texture.CLAMP_ADDRESSMODE;
        dt.wrapV = Texture.CLAMP_ADDRESSMODE;
        dt.anisotropicFilteringLevel = 8;
        return dt;
    }

    /** Tiling micro-relief: sand ripples plus rock grain as a tangent normal map. */
    private buildDetailNormal(): Texture {
        const res = 256;
        const dt = new DynamicTexture("terrainDetailNormal", res, this.scene, false);
        const ctx = dt.getContext() as CanvasRenderingContext2D;
        const image = ctx.createImageData(res, res);
        const height = new Float32Array(res * res);
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                const ripple = Math.sin((x + y * 0.35) * 0.55) * 0.5 + 0.5;
                height[y * res + x] =
                    valueNoise(x * 0.18, y * 0.18) * 0.6 + valueNoise(x * 0.55, y * 0.55) * 0.3 + ripple * 0.1;
            }
        }
        const strength = 2.2;
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                const xl = height[y * res + ((x - 1 + res) % res)];
                const xr = height[y * res + ((x + 1) % res)];
                const yu = height[((y - 1 + res) % res) * res + x];
                const yd = height[((y + 1) % res) * res + x];
                const nx = (xl - xr) * strength;
                const ny = (yu - yd) * strength;
                const nz = 1;
                const len = Math.hypot(nx, ny, nz);
                const idx = (y * res + x) * 4;
                image.data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
                image.data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
                image.data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
                image.data[idx + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
        dt.update(false);
        dt.wrapU = Texture.WRAP_ADDRESSMODE;
        dt.wrapV = Texture.WRAP_ADDRESSMODE;
        return dt;
    }

    private buildMaterial(): PBRMaterial {
        const mat = new PBRMaterial("islandTerrainMat", this.scene);
        mat.albedoTexture = this.buildAlbedoAtlas();
        const bump = this.buildDetailNormal();
        bump.uScale = 150;
        bump.vScale = 150;
        bump.level = 0.85;
        mat.bumpTexture = bump;
        mat.metallic = 0;
        mat.roughness = 0.94;
        mat.specularIntensity = 0.08;
        mat.environmentIntensity = 0.35;
        mat.usePhysicalLightFalloff = false;
        return mat;
    }

    public getHeightAt(x: number, z: number): number {
        return this.heightmap.getHeight(x, z);
    }

    public getBiomeAt(x: number, z: number): Biome {
        return this.heightmap.sample(x, z).biome;
    }

    public dispose(): void {
        this.mesh.dispose(false, true);
    }
}
