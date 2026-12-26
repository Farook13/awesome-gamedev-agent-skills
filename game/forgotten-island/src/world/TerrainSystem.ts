import { Mesh, Scene, VertexData, Vector3, Color4, Texture, DynamicTexture } from "@babylonjs/core";
import { MixMaterial } from "@babylonjs/materials/mix/mixMaterial";
import { WorldConfig } from "@/core/Config";
import { IslandHeightmap, Biome } from "./IslandHeightmap";

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

/**
 * Builds the single large island terrain mesh from the shared IslandHeightmap
 * and paints a procedural splat (mix) texture so the ground material blends
 * sand -> grass -> rock -> snow-capped rock based on height & slope, instead
 * of a single repeating texture.
 */
export class TerrainSystem {
    public readonly mesh: Mesh;
    public readonly heightmap: IslandHeightmap;
    private size: number;

    constructor(private scene: Scene) {
        this.heightmap = new IslandHeightmap();
        this.size = WorldConfig.terrainSize;
        this.mesh = this.buildMesh();
        this.mesh.material = this.buildMaterial();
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

    private buildSplatTexture(): Texture {
        const res = 512;
        const dt = new DynamicTexture("terrainSplat", res, this.scene, false);
        const ctx = dt.getContext() as CanvasRenderingContext2D;
        const imageData = ctx.createImageData(res, res);
        const half = this.size / 2;

        for (let py = 0; py < res; py++) {
            for (let px = 0; px < res; px++) {
                const x = (px / res) * this.size - half;
                const z = (py / res) * this.size - half;
                const sample = this.heightmap.sample(x, z);
                const h = sample.height;
                const slope = sample.slope;

                let wSand = 1 - smoothstep(WorldConfig.seaLevel + 1, WorldConfig.seaLevel + 7, h);
                let wPeak = smoothstep(55, 72, h) * 0.6 + smoothstep(0.82, 1.0, slope) * 0.6;
                let wRock = smoothstep(0.35, 0.8, slope) + smoothstep(38, 60, h) * 0.5;
                wRock = Math.max(0, wRock - wPeak);
                let wGrass = Math.max(0, 1 - wSand - wRock - wPeak);

                const total = wSand + wGrass + wRock + wPeak || 1;
                wSand /= total;
                wGrass /= total;
                wRock /= total;
                wPeak /= total;

                const idx = (py * res + px) * 4;
                imageData.data[idx + 0] = Math.round(wSand * 255);
                imageData.data[idx + 1] = Math.round(wGrass * 255);
                imageData.data[idx + 2] = Math.round(wRock * 255);
                imageData.data[idx + 3] = Math.round(wPeak * 255);
            }
        }
        ctx.putImageData(imageData, 0, 0);
        dt.update(false);
        return dt;
    }

    private buildMaterial(): MixMaterial {
        const mat = new MixMaterial("islandTerrainMat", this.scene);
        mat.mixTexture1 = this.buildSplatTexture();
        mat.diffuseTexture1 = new Texture("/textures/sand.jpg", this.scene);
        mat.diffuseTexture2 = new Texture("/textures/grass.jpg", this.scene);
        mat.diffuseTexture3 = new Texture("/textures/rock.jpg", this.scene);
        mat.diffuseTexture4 = new Texture("/textures/peak_rock.jpg", this.scene);

        for (const tex of [mat.diffuseTexture1, mat.diffuseTexture2, mat.diffuseTexture3, mat.diffuseTexture4]) {
            tex.uScale = this.size / 14;
            tex.vScale = this.size / 14;
        }
        mat.specularPower = 64;
        mat.specularColor.set(0.05, 0.05, 0.05);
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
