import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Scene, Texture, Vector3 } from "@babylonjs/core";
import { IslandHeightmap, Biome } from "./IslandHeightmap";
import { SeededRandom } from "./Noise";
import { createRockTexture } from "./ProceduralTextures";

function hash3(x: number, y: number, z: number): number {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return s - Math.floor(s);
}

function noise3(x: number, y: number, z: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fy = y - iy;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const uz = fz * fz * (3 - 2 * fz);

    const c = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz);
    const x00 = c(0, 0, 0) * (1 - ux) + c(1, 0, 0) * ux;
    const x10 = c(0, 1, 0) * (1 - ux) + c(1, 1, 0) * ux;
    const x01 = c(0, 0, 1) * (1 - ux) + c(1, 0, 1) * ux;
    const x11 = c(0, 1, 1) * (1 - ux) + c(1, 1, 1) * ux;
    const y0 = x00 * (1 - uy) + x10 * uy;
    const y1 = x01 * (1 - uy) + x11 * uy;
    return y0 * (1 - uz) + y1 * uz;
}

/**
 * Coastal boulders and cliff faces.
 *
 * The reference shot is framed by a weathered rock headland jutting into the
 * surf, so this system both dresses the spawn bay (a handful of very large,
 * partially buried rocks) and scatters boulders across the island's slopes.
 * Every rock is an icosphere displaced by 3D value noise: cheap, seamless,
 * and faceted enough to read as stone under the low sun.
 */
export class RockSystem {
    private meshes: Mesh[] = [];
    private material: PBRMaterial;

    constructor(private scene: Scene, private heightmap: IslandHeightmap, campCenter?: Vector3) {
        this.material = this.buildMaterial();

        if (campCenter) {
            this.buildHeadland(campCenter);
        }
        this.scatterBoulders();
    }

    private buildMaterial(): PBRMaterial {
        const mat = new PBRMaterial("rockPbr", this.scene);
        mat.albedoColor = new Color3(0.72, 0.7, 0.66);
        const albedo = createRockTexture(this.scene, 5);
        albedo.uScale = 3;
        albedo.vScale = 3;
        mat.albedoTexture = albedo;
        const bump = this.buildNormalTexture();
        bump.uScale = 4;
        bump.vScale = 4;
        bump.level = 1.1;
        mat.bumpTexture = bump;
        mat.metallic = 0;
        mat.roughness = 0.92;
        mat.specularIntensity = 0.12;
        mat.environmentIntensity = 0.3;
        return mat;
    }

    private buildNormalTexture(): Texture {
        const res = 128;
        const dt = new DynamicTexture("rockNormal", res, this.scene, false);
        const ctx = dt.getContext() as CanvasRenderingContext2D;
        const image = ctx.createImageData(res, res);
        const h = new Float32Array(res * res);
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                h[y * res + x] = noise3(x * 0.12, y * 0.12, 3.7) * 0.7 + noise3(x * 0.4, y * 0.4, 9.1) * 0.3;
            }
        }
        for (let y = 0; y < res; y++) {
            for (let x = 0; x < res; x++) {
                const xl = h[y * res + ((x - 1 + res) % res)];
                const xr = h[y * res + ((x + 1) % res)];
                const yu = h[((y - 1 + res) % res) * res + x];
                const yd = h[((y + 1) % res) * res + x];
                const nx = (xl - xr) * 3;
                const ny = (yu - yd) * 3;
                const len = Math.hypot(nx, ny, 1);
                const i = (y * res + x) * 4;
                image.data[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
                image.data[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
                image.data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
                image.data[i + 3] = 255;
            }
        }
        ctx.putImageData(image, 0, 0);
        dt.update(false);
        return dt;
    }

    private createRock(seed: number, radius: number, detail: number): Mesh {
        const mesh = MeshBuilder.CreateIcoSphere(
            `rock${seed}`,
            { radius, subdivisions: detail, flat: true },
            this.scene
        );
        const positions = mesh.getVerticesData("position")!;
        const rand = new SeededRandom(seed);
        const offset = rand.next() * 100;
        for (let i = 0; i < positions.length; i += 3) {
            const x = positions[i];
            const y = positions[i + 1];
            const z = positions[i + 2];
            const n =
                noise3(x * 0.35 + offset, y * 0.35, z * 0.35) * 0.55 +
                noise3(x * 0.9, y * 0.9 + offset, z * 0.9) * 0.3 +
                noise3(x * 2.1, y * 2.1, z * 2.1 + offset) * 0.15;
            const scale = 0.62 + n * 0.7;
            positions[i] = x * scale;
            positions[i + 1] = y * scale * 0.85;
            positions[i + 2] = z * scale;
        }
        mesh.setVerticesData("position", positions);
        mesh.setVerticesData("normal", VertexNormals(positions, mesh.getIndices()!));
        mesh.material = this.material;
        mesh.receiveShadows = true;
        return mesh;
    }

    /**
     * A slab of rock jutting out of the surf near the camp: partly offshore so
     * the water breaks around it, plus a taller spine behind it.
     */
    private buildHeadland(camp: Vector3): void {
        const rand = new SeededRandom(909);
        const outward = new Vector3(camp.x, 0, camp.z);
        outward.normalize();
        // Shoreline tangent pointing "ahead" when the camera looks along the
        // beach in the opening shot (sea on the left).
        const along = new Vector3(outward.z, 0, -outward.x);

        const boulders = [
            { dist: 18, side: 42, radius: 9, scale: [1.5, 1.9, 1.3], sink: 2 },
            { dist: 26, side: 30, radius: 7, scale: [1.2, 1.7, 1.1], sink: 1.4 },
            { dist: 34, side: 52, radius: 11, scale: [1.1, 2.4, 1.0], sink: 2.4 },
            { dist: 10, side: 58, radius: 4.6, scale: [1.4, 1.2, 1.2], sink: 0.9 },
        ];

        for (let i = 0; i < boulders.length; i++) {
            const b = boulders[i];
            const x = camp.x + outward.x * b.dist + along.x * b.side;
            const z = camp.z + outward.z * b.dist + along.z * b.side;
            const ground = this.heightmap.getHeight(x, z);
            const rock = this.createRock(920 + i, b.radius, 3);
            rock.position.set(x, Math.max(ground, 0) - b.sink + b.radius * 0.25, z);
            rock.scaling.set(b.scale[0], b.scale[1], b.scale[2]);
            rock.rotation.set(rand.next() * 0.4, rand.next() * Math.PI * 2, rand.next() * 0.3);
            this.meshes.push(rock);
        }
    }

    private scatterBoulders(): void {
        const rand = new SeededRandom(404);
        const radius = this.heightmap.islandRadius;
        let placed = 0;
        let attempts = 0;
        while (placed < 90 && attempts < 4000) {
            attempts++;
            const x = (rand.next() * 2 - 1) * radius;
            const z = (rand.next() * 2 - 1) * radius;
            const sample = this.heightmap.sample(x, z);
            if (sample.biome === Biome.Ocean) continue;
            const coastal = sample.biome === Biome.Beach || sample.biome === Biome.Mountain || sample.biome === Biome.Peak;
            if (!coastal && rand.next() > 0.22) continue;

            const size = 0.5 + rand.next() * 2.4;
            const rock = this.createRock(1000 + placed, size, size > 1.8 ? 2 : 1);
            rock.position.set(x, sample.height - size * 0.35, z);
            rock.scaling.set(0.8 + rand.next() * 0.8, 0.55 + rand.next() * 0.9, 0.8 + rand.next() * 0.8);
            rock.rotation.set(rand.next() * 0.5, rand.next() * Math.PI * 2, rand.next() * 0.5);
            this.meshes.push(rock);
            placed++;
        }
    }

    public getShadowCasterMeshes(): Mesh[] {
        return this.meshes;
    }

    public get collisionMeshes(): Mesh[] {
        return this.meshes;
    }
}

/** Flat-shaded normals for a non-indexed (or indexed) position buffer. */
function VertexNormals(positions: ArrayLike<number>, indices: ArrayLike<number>): number[] {
    const normals = new Array<number>(positions.length).fill(0);
    for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] * 3;
        const b = indices[i + 1] * 3;
        const c = indices[i + 2] * 3;
        const abx = positions[b] - positions[a];
        const aby = positions[b + 1] - positions[a + 1];
        const abz = positions[b + 2] - positions[a + 2];
        const acx = positions[c] - positions[a];
        const acy = positions[c + 1] - positions[a + 1];
        const acz = positions[c + 2] - positions[a + 2];
        const nx = aby * acz - abz * acy;
        const ny = abz * acx - abx * acz;
        const nz = abx * acy - aby * acx;
        for (const idx of [a, b, c]) {
            normals[idx] += nx;
            normals[idx + 1] += ny;
            normals[idx + 2] += nz;
        }
    }
    for (let i = 0; i < normals.length; i += 3) {
        const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
        normals[i] /= len;
        normals[i + 1] /= len;
        normals[i + 2] /= len;
    }
    return normals;
}
