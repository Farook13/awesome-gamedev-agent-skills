import { Mesh, MeshBuilder, Scene, Matrix, Vector3, TransformNode, ShaderMaterial, Color3 } from "@babylonjs/core";
import { WorldConfig } from "@/core/Config";
import { IslandHeightmap, Biome } from "./IslandHeightmap";
import { SeededRandom } from "./Noise";
import { createPlantAtlasTexture, createFoliageAlphaTexture } from "./ProceduralTextures";
import { createWindVegetationMaterial } from "./WindVegetationMaterial";

interface PlacedInstance {
    matrix: Matrix;
    phase: number;
}

/**
 * Procedurally scatters trees, bushes and grass across the island using the
 * shared heightmap/biome data, rendering each species as a single thin-
 * instanced draw call with wind animation. Density varies per biome.
 */
export class VegetationSystem {
    private time = 0;
    private windMaterials: ShaderMaterial[] = [];
    private rootNode: TransformNode;
    private baseMeshes: Mesh[] = [];

    constructor(private scene: Scene, private heightmap: IslandHeightmap) {
        this.rootNode = new TransformNode("vegetationRoot", scene);
        this.buildPalmTrees();
        this.buildJungleTrees();
        this.buildBushes();
        this.buildGrass();
    }

    private makePalmTreeMesh(): Mesh {
        const atlas = createPlantAtlasTexture(this.scene, 11, "#2f7a2a", "#3f9637");
        const trunk = MeshBuilder.CreateCylinder("palmTrunk", { height: 7, diameterTop: 0.22, diameterBottom: 0.42, tessellation: 6 }, this.scene);
        trunk.position.y = 3.5;
        trunk.bakeCurrentTransformIntoVertices();
        this.remapUVs(trunk, 0, 0.5);
        // slight lean
        trunk.rotate(Vector3.Forward(), 0.06);
        trunk.bakeCurrentTransformIntoVertices();

        const fronds: Mesh[] = [];
        const frondCount = 7;
        for (let i = 0; i < frondCount; i++) {
            const frond = MeshBuilder.CreatePlane("frond", { width: 1.0, height: 3.4, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
            frond.position.y = 1.7;
            frond.bakeCurrentTransformIntoVertices();
            frond.position.set(0, 7, 0);
            frond.rotate(Vector3.Right(), Math.PI / 2.6);
            const angle = (i / frondCount) * Math.PI * 2;
            frond.rotate(Vector3.Up(), angle);
            frond.bakeCurrentTransformIntoVertices();
            this.remapUVs(frond, 0.5, 1.0);
            fronds.push(frond);
        }

        const merged = Mesh.MergeMeshes([trunk, ...fronds], true, true, undefined, false, true);
        merged!.name = "palmTreeBase";
        const mat = createWindVegetationMaterial(this.scene, "palmWindMat", atlas);
        merged!.material = mat;
        this.windMaterials.push(mat);
        merged!.isVisible = true;
        merged!.doNotSyncBoundingInfo = false;
        merged!.alwaysSelectAsActiveMesh = true;
        return merged!;
    }

    private makeJungleTreeMesh(): Mesh {
        const atlas = createPlantAtlasTexture(this.scene, 12, "#245c1e", "#2f7a2a");
        const trunk = MeshBuilder.CreateCylinder("jungleTrunk", { height: 5.5, diameterTop: 0.5, diameterBottom: 0.8, tessellation: 7 }, this.scene);
        trunk.position.y = 2.75;
        trunk.bakeCurrentTransformIntoVertices();
        this.remapUVs(trunk, 0, 0.5);

        const canopy = MeshBuilder.CreateSphere("canopy", { diameterX: 4.6, diameterY: 3.2, diameterZ: 4.6, segments: 6 }, this.scene);
        canopy.position.y = 6.4;
        canopy.bakeCurrentTransformIntoVertices();
        this.remapUVs(canopy, 0.5, 1.0);

        const canopy2 = MeshBuilder.CreateSphere("canopy2", { diameterX: 3.0, diameterY: 2.2, diameterZ: 3.0, segments: 6 }, this.scene);
        canopy2.position.set(1.2, 7.4, 0.6);
        canopy2.bakeCurrentTransformIntoVertices();
        this.remapUVs(canopy2, 0.5, 1.0);

        const merged = Mesh.MergeMeshes([trunk, canopy, canopy2], true, true, undefined, false, true);
        merged!.name = "jungleTreeBase";
        const mat = createWindVegetationMaterial(this.scene, "jungleWindMat", atlas);
        merged!.material = mat;
        this.windMaterials.push(mat);
        merged!.alwaysSelectAsActiveMesh = true;
        return merged!;
    }

    private makeBushMesh(): Mesh {
        const tex = createFoliageAlphaTexture(this.scene, 21, "#3c7a30");
        const blobs: Mesh[] = [];
        for (let i = 0; i < 5; i++) {
            const plane = MeshBuilder.CreatePlane(`bushBlob${i}`, { width: 1.0, height: 1.1, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
            const angle = (i / 5) * Math.PI * 2;
            plane.position.set(Math.cos(angle) * 0.3, 0.55 + (i % 2) * 0.2, Math.sin(angle) * 0.3);
            plane.rotate(Vector3.Up(), angle);
            plane.bakeCurrentTransformIntoVertices();
            blobs.push(plane);
        }
        const merged = Mesh.MergeMeshes(blobs, true, true, undefined, false, true);
        merged!.name = "bushBase";
        const mat = createWindVegetationMaterial(this.scene, "bushWindMat", tex);
        merged!.material = mat;
        this.windMaterials.push(mat);
        merged!.alwaysSelectAsActiveMesh = true;
        return merged!;
    }

    private makeGrassMesh(): Mesh {
        const tex = createFoliageAlphaTexture(this.scene, 31, "#5c9a3f");
        const blades: Mesh[] = [];
        for (let i = 0; i < 3; i++) {
            const plane = MeshBuilder.CreatePlane(`blade${i}`, { width: 0.5, height: 0.6, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
            plane.position.y = 0.3;
            plane.bakeCurrentTransformIntoVertices();
            plane.rotate(Vector3.Up(), (i / 3) * Math.PI);
            plane.bakeCurrentTransformIntoVertices();
            blades.push(plane);
        }
        const merged = Mesh.MergeMeshes(blades, true, true, undefined, false, true);
        merged!.name = "grassBase";
        const mat = createWindVegetationMaterial(this.scene, "grassWindMat", tex);
        mat.setFloat("windStrength", 0.22);
        merged!.material = mat;
        this.windMaterials.push(mat);
        merged!.alwaysSelectAsActiveMesh = true;
        return merged!;
    }

    private remapUVs(mesh: Mesh, uMin: number, uMax: number): void {
        const uvs = mesh.getVerticesData("uv");
        if (!uvs) return;
        for (let i = 0; i < uvs.length; i += 2) {
            uvs[i] = uMin + uvs[i] * (uMax - uMin);
        }
        mesh.setVerticesData("uv", uvs);
    }

    private buildPalmTrees(): void {
        const mesh = this.makePalmTreeMesh();
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);
        this.scatterSimple(mesh, 220, 501, (b) => (b === Biome.Beach ? 0.5 : b === Biome.Grassland ? 0.12 : 0), [0.8, 1.3]);
    }

    private buildJungleTrees(): void {
        const mesh = this.makeJungleTreeMesh();
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);
        this.scatterSimple(
            mesh,
            420,
            502,
            (b) => (b === Biome.Forest ? 0.8 : b === Biome.DarkForest ? 0.95 : b === Biome.Grassland ? 0.08 : 0),
            [0.9, 1.6]
        );
    }

    private buildBushes(): void {
        const mesh = this.makeBushMesh();
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);
        this.scatterSimple(
            mesh,
            500,
            503,
            (b) => (b === Biome.Grassland ? 0.3 : b === Biome.Forest ? 0.5 : b === Biome.DarkForest ? 0.4 : b === Biome.Beach ? 0.05 : 0),
            [0.7, 1.2]
        );
    }

    private buildGrass(): void {
        const mesh = this.makeGrassMesh();
        mesh.parent = this.rootNode;
        this.baseMeshes.push(mesh);
        this.scatterSimple(
            mesh,
            1400,
            504,
            (b) => (b === Biome.Grassland ? 0.9 : b === Biome.Forest ? 0.4 : b === Biome.DarkForest ? 0.25 : 0),
            [0.8, 1.4]
        );
    }

    /** Simpler scatter helper using explicit quaternion rotation (avoids the Matrix API edge case above). */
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

            const scale = scaleRange[0] + rand.next() * (scaleRange[1] - scaleRange[0]);
            const rotY = rand.next() * Math.PI * 2;
            const matrix = Matrix.Scaling(scale, scale, scale)
                .multiply(Matrix.RotationY(rotY))
                .multiply(Matrix.Translation(x, sample.height, z));
            matrices.push(...matrix.asArray());
            phases.push(rand.next() * Math.PI * 2);
            placed++;
        }
        if (placed === 0) return;
        baseMesh.thinInstanceSetBuffer("matrix", new Float32Array(matrices), 16, false);
        baseMesh.thinInstanceSetBuffer("phase", new Float32Array(phases), 1, false);
    }

    /** Base (thin-instance master) meshes, exposed so the day/night shadow generator can cast shadows from every placed plant. */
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
        }
    }
}
