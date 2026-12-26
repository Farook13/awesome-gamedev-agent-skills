import { Mesh, MeshBuilder, Scene, Matrix, Vector3, TransformNode, ShaderMaterial, Color3 } from "@babylonjs/core";
import { IslandHeightmap, Biome } from "./IslandHeightmap";
import { SeededRandom } from "./Noise";
import { createPalmAtlasTexture, createFoliageAlphaTexture, createPlantAtlasTexture } from "./ProceduralTextures";
import { createWindVegetationMaterial } from "./WindVegetationMaterial";

/**
 * Procedurally scatters palms, jungle trees, bushes, ferns and grass across
 * the island using the shared heightmap/biome data. Each species is a single
 * merged mesh drawn with thin instances (one draw call per species) and
 * animated by the shared wind shader, so a palm forest costs the same as a
 * handful of objects.
 *
 * The palm in particular is built to read from a distance the way the
 * reference beach does: a curved, ringed, tapering trunk crowned by a full
 * skirt of feathered fronds and coconuts -- not a cylinder with two flat
 * billboards.
 */
export class VegetationSystem {
    private time = 0;
    private windMaterials: ShaderMaterial[] = [];
    private rootNode: TransformNode;
    private baseMeshes: Mesh[] = [];
    private palmMatrices: number[] = [];
    private palmPhases: number[] = [];

    constructor(private scene: Scene, private heightmap: IslandHeightmap, private campCenter?: Vector3) {
        this.rootNode = new TransformNode("vegetationRoot", scene);
        this.buildPalms();
        this.buildJungleTrees();
        this.buildBushes();
        this.buildFerns();
        this.buildGrass();
        this.buildBeachGrass();
    }

    private remapUVs(mesh: Mesh, uMin: number, uMax: number): void {
        const uvs = mesh.getVerticesData("uv");
        if (!uvs) return;
        for (let i = 0; i < uvs.length; i += 2) {
            uvs[i] = uMin + uvs[i] * (uMax - uMin);
        }
        mesh.setVerticesData("uv", uvs);
    }

    /** Curved trunk, drooping feathered fronds and a coconut cluster, merged into one mesh. */
    private makePalmTreeMesh(): Mesh {
        const atlas = createPalmAtlasTexture(this.scene);
        const parts: Mesh[] = [];
        const height = 7.4;
        const segments = 8;
        const segH = height / segments;
        let bendX = 0;
        let bendZ = 0;

        for (let i = 0; i < segments; i++) {
            const t = i / segments;
            const rBottom = 0.36 - t * 0.16;
            const rTop = 0.36 - (i + 1) / segments * 0.16;
            const seg = MeshBuilder.CreateCylinder(
                `palmTrunkSeg${i}`,
                { height: segH * 1.04, diameterTop: rTop * 2, diameterBottom: rBottom * 2, tessellation: 10 },
                this.scene
            );
            seg.position.set(bendX, i * segH + segH / 2, bendZ);
            seg.bakeCurrentTransformIntoVertices();
            this.remapUVs(seg, 0, 0.499);
            parts.push(seg);
            bendX += 0.055 + i * 0.02;
            bendZ += 0.012;
        }

        const crownX = bendX;
        const crownY = height;
        const crownZ = bendZ;

        // Fronds: a plane per blade, drooping more the further round the crown.
        const frondCount = 12;
        for (let i = 0; i < frondCount; i++) {
            const angle = (i / frondCount) * Math.PI * 2 + (i % 3) * 0.18;
            const droop = 0.55 + (i % 4) * 0.16;
            const length = 3.1 + (i % 5) * 0.28;
            const frond = MeshBuilder.CreatePlane(
                `frond${i}`,
                { width: 1.25, height: length, sideOrientation: Mesh.DOUBLESIDE },
                this.scene
            );
            frond.position.set(0, length / 2, 0);
            frond.bakeCurrentTransformIntoVertices();
            frond.rotate(Vector3.Right(), Math.PI / 2 - droop);
            frond.rotate(Vector3.Up(), angle);
            frond.position.set(crownX, crownY, crownZ);
            frond.bakeCurrentTransformIntoVertices();
            this.remapUVs(frond, 0.501, 1.0);
            parts.push(frond);
        }

        // Coconuts tucked under the crown (bark UVs = warm brown).
        const rand = new SeededRandom(404);
        for (let i = 0; i < 5; i++) {
            const angle = rand.next() * Math.PI * 2;
            const nut = MeshBuilder.CreateSphere(`coconut${i}`, { diameter: 0.26, segments: 8 }, this.scene);
            nut.position.set(crownX + Math.cos(angle) * 0.28, crownY - 0.25 - rand.next() * 0.2, crownZ + Math.sin(angle) * 0.28);
            nut.bakeCurrentTransformIntoVertices();
            this.remapUVs(nut, 0.02, 0.45);
            parts.push(nut);
        }

        const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, true);
        merged!.name = "palmTreeBase";
        const mat = createWindVegetationMaterial(this.scene, "palmWindMat", atlas, 0.42);
        merged!.material = mat;
        this.windMaterials.push(mat);
        merged!.alwaysSelectAsActiveMesh = true;
        return merged!;
    }

    private makeJungleTreeMesh(): Mesh {
        const atlas = createPlantAtlasTexture(this.scene, 12, "#245c1e", "#2f7a2a");
        const trunk = MeshBuilder.CreateCylinder("jungleTrunk", { height: 6.2, diameterTop: 0.45, diameterBottom: 0.85, tessellation: 9 }, this.scene);
        trunk.position.y = 3.1;
        trunk.bakeCurrentTransformIntoVertices();
        this.remapUVs(trunk, 0, 0.5);

        const canopies: Mesh[] = [];
        const blobs = [
            { x: 0, y: 7.0, z: 0, d: 5.0 },
            { x: 1.4, y: 8.1, z: 0.7, d: 3.4 },
            { x: -1.3, y: 7.9, z: -0.9, d: 3.0 },
            { x: 0.3, y: 9.0, z: -0.4, d: 2.4 },
        ];
        for (const blob of blobs) {
            const canopy = MeshBuilder.CreateSphere(
                "canopy",
                { diameterX: blob.d, diameterY: blob.d * 0.72, diameterZ: blob.d, segments: 8 },
                this.scene
            );
            canopy.position.set(blob.x, blob.y, blob.z);
            canopy.bakeCurrentTransformIntoVertices();
            this.remapUVs(canopy, 0.5, 1.0);
            canopies.push(canopy);
        }

        const merged = Mesh.MergeMeshes([trunk, ...canopies], true, true, undefined, false, true);
        merged!.name = "jungleTreeBase";
        const mat = createWindVegetationMaterial(this.scene, "jungleWindMat", atlas, 0.18);
        merged!.material = mat;
        this.windMaterials.push(mat);
        merged!.alwaysSelectAsActiveMesh = true;
        return merged!;
    }

    private makeBushMesh(): Mesh {
        const atlas = createPlantAtlasTexture(this.scene, 21, "#2f6b28", "#498c37");
        const blobs: Mesh[] = [];
        const rand = new SeededRandom(212);
        for (let i = 0; i < 7; i++) {
            const angle = (i / 7) * Math.PI * 2;
            const blob = MeshBuilder.CreateSphere(
                `bushBlob${i}`,
                { diameterX: 0.8 + rand.next() * 0.5, diameterY: 0.7 + rand.next() * 0.4, diameterZ: 0.8 + rand.next() * 0.5, segments: 6 },
                this.scene
            );
            blob.position.set(Math.cos(angle) * 0.42, 0.45 + (i % 3) * 0.18, Math.sin(angle) * 0.42);
            blob.bakeCurrentTransformIntoVertices();
            this.remapUVs(blob, 0.5, 1.0);
            blobs.push(blob);
        }
        const merged = Mesh.MergeMeshes(blobs, true, true, undefined, false, true);
        merged!.name = "bushBase";
        const mat = createWindVegetationMaterial(this.scene, "bushWindMat", atlas, 0.16);
        merged!.material = mat;
        this.windMaterials.push(mat);
        merged!.alwaysSelectAsActiveMesh = true;
        return merged!;
    }

    private makeFernMesh(): Mesh {
        const tex = createFoliageAlphaTexture(this.scene, 41, "#4b8a35");
        const blades: Mesh[] = [];
        for (let i = 0; i < 6; i++) {
            const angle = (i / 6) * Math.PI * 2;
            const blade = MeshBuilder.CreatePlane(`fern${i}`, { width: 0.55, height: 1.15, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
            blade.position.set(0, 0.55, 0);
            blade.bakeCurrentTransformIntoVertices();
            blade.rotate(Vector3.Right(), 0.5);
            blade.rotate(Vector3.Up(), angle);
            blade.bakeCurrentTransformIntoVertices();
            blades.push(blade);
        }
        const merged = Mesh.MergeMeshes(blades, true, true, undefined, false, true);
        merged!.name = "fernBase";
        const mat = createWindVegetationMaterial(this.scene, "fernWindMat", tex, 0.2);
        merged!.material = mat;
        this.windMaterials.push(mat);
        merged!.alwaysSelectAsActiveMesh = true;
        return merged!;
    }

    private makeGrassMesh(name = "grassBase", windStrength = 0.26): Mesh {
        const tex = createFoliageAlphaTexture(this.scene, 31, "#5c9a3f");
        const blades: Mesh[] = [];
        for (let i = 0; i < 4; i++) {
            const plane = MeshBuilder.CreatePlane(`blade${i}`, { width: 0.6, height: 0.8, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
            plane.position.set((i - 1.5) * 0.12, 0.4, 0);
            plane.bakeCurrentTransformIntoVertices();
            plane.rotate(Vector3.Up(), (i / 4) * Math.PI);
            plane.bakeCurrentTransformIntoVertices();
            blades.push(plane);
        }
        const merged = Mesh.MergeMeshes(blades, true, true, undefined, false, true);
        merged!.name = name;
        const mat = createWindVegetationMaterial(this.scene, `${name}Mat`, tex, windStrength);
        merged!.material = mat;
        this.windMaterials.push(mat);
        merged!.alwaysSelectAsActiveMesh = true;
        return merged!;
    }

    private buildPalms(): void {
        const mesh = this.makePalmTreeMesh();
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);

        // Beach palms, with a dense grove around the camp so the opening shot
        // is framed by trunks and fronds like the reference screenshot.
        const rand = new SeededRandom(501);
        const radius = this.heightmap.islandRadius;
        const matrices: number[] = [];
        const phases: number[] = [];
        let placed = 0;
        let attempts = 0;
        while (placed < 260 && attempts < 20000) {
            attempts++;
            const x = (rand.next() * 2 - 1) * radius;
            const z = (rand.next() * 2 - 1) * radius;
            const sample = this.heightmap.sample(x, z);
            if (sample.biome === Biome.Ocean || sample.slope > 0.6) continue;

            const nearCamp = this.campCenter ? Vector3.Distance(new Vector3(x, sample.height, z), this.campCenter) : 999;
            let chance = sample.biome === Biome.Beach ? 0.55 : sample.biome === Biome.Grassland ? 0.1 : sample.biome === Biome.Forest ? 0.05 : 0;
            if (nearCamp < 55) chance = Math.max(chance, 0.92);
            if (nearCamp < 15) continue; // keep the camp clearing open
            if (chance <= 0 || rand.next() > chance) continue;

            const scale = (nearCamp < 60 ? 1.0 : 0.82) + rand.next() * 0.45;
            const rotY = rand.next() * Math.PI * 2;
            const matrix = Matrix.Scaling(scale, scale * (0.92 + rand.next() * 0.2), scale)
                .multiply(Matrix.RotationY(rotY))
                .multiply(Matrix.Translation(x, sample.height - 0.05, z));
            matrices.push(...matrix.asArray());
            phases.push(rand.next() * Math.PI * 2);
            placed++;
        }
        this.palmMatrices = matrices;
        this.palmPhases = phases;
        this.applyInstances(mesh, matrices, phases);
    }

    private buildJungleTrees(): void {
        const mesh = this.makeJungleTreeMesh();
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);
        this.scatterSimple(
            mesh,
            420,
            502,
            (b) => (b === Biome.Forest ? 0.8 : b === Biome.DarkForest ? 0.95 : b === Biome.Grassland ? 0.06 : 0),
            [0.9, 1.7]
        );
    }

    private buildBushes(): void {
        const mesh = this.makeBushMesh();
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);
        this.scatterSimple(
            mesh,
            520,
            503,
            (b) => (b === Biome.Grassland ? 0.35 : b === Biome.Forest ? 0.5 : b === Biome.DarkForest ? 0.45 : b === Biome.Beach ? 0.14 : 0),
            [0.7, 1.3]
        );
    }

    private buildFerns(): void {
        const mesh = this.makeFernMesh();
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);
        this.scatterSimple(
            mesh,
            900,
            505,
            (b) => (b === Biome.Forest ? 0.8 : b === Biome.DarkForest ? 0.9 : b === Biome.Grassland ? 0.25 : 0),
            [0.8, 1.5]
        );
    }

    private buildGrass(): void {
        const mesh = this.makeGrassMesh();
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);
        this.scatterSimple(
            mesh,
            1500,
            504,
            (b) => (b === Biome.Grassland ? 0.9 : b === Biome.Forest ? 0.4 : b === Biome.DarkForest ? 0.2 : 0),
            [0.8, 1.5]
        );
    }

    private buildBeachGrass(): void {
        // Sparse dry tufts growing out of the dune line -- the beach in the
        // reference shot is not a clean, empty strip of sand.
        const mesh = this.makeGrassMesh("beachGrassBase", 0.34);
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);
        this.scatterSimple(mesh, 500, 506, (b) => (b === Biome.Beach ? 0.55 : 0), [0.6, 1.1]);
    }

    private applyInstances(baseMesh: Mesh, matrices: number[], phases: number[]): void {
        if (matrices.length === 0) return;
        baseMesh.thinInstanceSetBuffer("matrix", new Float32Array(matrices), 16, false);
        baseMesh.thinInstanceSetBuffer("phase", new Float32Array(phases), 1, false);
    }

    private scatterSimple(
        baseMesh: Mesh,
        count: number,
        seed: number,
        accept: (biome: Biome, moisture: number) => number,
        scaleRange: [number, number]
    ): void {
        const rand = new SeededRandom(seed);
        const radius = this.heightmap.islandRadius;
        const matrices: number[] = [];
        const phases: number[] = [];
        let placed = 0;
        let attempts = 0;
        const maxAttempts = count * 50;

        while (placed < count && attempts < maxAttempts) {
            attempts++;
            const x = (rand.next() * 2 - 1) * radius;
            const z = (rand.next() * 2 - 1) * radius;
            const sample = this.heightmap.sample(x, z);
            if (sample.biome === Biome.Ocean) continue;
            const chance = accept(sample.biome, sample.moisture);
            if (chance <= 0 || rand.next() > chance) continue;
            if (sample.slope > 0.65) continue;
            // Leave the camp clearing readable.
            if (this.campCenter && Vector3.Distance(new Vector3(x, sample.height, z), this.campCenter) < 6) continue;

            const scale = scaleRange[0] + rand.next() * (scaleRange[1] - scaleRange[0]);
            const rotY = rand.next() * Math.PI * 2;
            const matrix = Matrix.Scaling(scale, scale, scale)
                .multiply(Matrix.RotationY(rotY))
                .multiply(Matrix.Translation(x, sample.height, z));
            matrices.push(...matrix.asArray());
            phases.push(rand.next() * Math.PI * 2);
            placed++;
        }
        this.applyInstances(baseMesh, matrices, phases);
    }

    /** Base (thin-instance master) meshes, used by the shadow generator. */
    public getShadowCasterMeshes(): Mesh[] {
        return this.baseMeshes;
    }

    public update(dt: number, sunDirection: Vector3, sunColor: Color3, ambientColor: Color3): void {
        this.time += dt;
        for (const mat of this.windMaterials) {
            mat.setFloat("time", this.time);
            mat.setVector3("sunDirection", sunDirection);
            mat.setColor3("sunColor", sunColor);
            mat.setColor3("ambientColor", ambientColor);
            if (this.scene.fogEnabled) {
                mat.setColor3("fogColor", this.scene.fogColor);
                mat.setFloat("fogDensity", this.scene.fogDensity);
            }
        }
    }

    /** Backwards-compatible helper used by older scene code/tests. */
    public get palmCount(): number {
        return this.palmMatrices.length / 16;
    }
}
