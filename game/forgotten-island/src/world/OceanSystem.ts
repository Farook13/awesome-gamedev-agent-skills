import { Mesh, MeshBuilder, Scene, Vector2, Vector3, Color3 } from "@babylonjs/core";
import { WaterMaterial } from "@babylonjs/materials/water/waterMaterial";
import { WorldConfig } from "@/core/Config";
import { createWaterBumpTexture } from "./ProceduralTextures";

/**
 * Large animated ocean plane using Babylon's built-in WaterMaterial: real-time
 * reflection/refraction, wind-driven waves, Fresnel blending between a near
 * (shallow) and far (deep) water colour, and shoreline-friendly transparency.
 */
export class OceanSystem {
    public readonly mesh: Mesh;
    public readonly material: WaterMaterial;

    constructor(scene: Scene, skyboxAndTerrainMeshes: Mesh[]) {
        const size = WorldConfig.terrainSize * 4; // looks endless from the island
        this.mesh = MeshBuilder.CreateGround("ocean", { width: size, height: size, subdivisions: 32 }, scene);
        this.mesh.position.y = WorldConfig.seaLevel;

        const mat = new WaterMaterial("oceanMaterial", scene, new Vector2(512, 512));
        mat.bumpTexture = createWaterBumpTexture(scene);
        mat.bumpHeight = 0.35;
        mat.windForce = 6;
        mat.windDirection = new Vector2(1, 0.4);
        mat.waveHeight = 0.28;
        mat.waveLength = 0.25;
        mat.waveSpeed = 22;
        mat.waveCount = 14;
        mat.bumpSuperimpose = true;
        mat.bumpAffectsReflection = true;
        mat.colorBlendFactor = 0.6;
        mat.colorBlendFactor2 = 0.85;
        mat.waterColor = new Color3(0.08, 0.45, 0.45); // shallow / near
        mat.waterColor2 = new Color3(0.02, 0.11, 0.22); // deep / far
        mat.specularColor = new Color3(0.6, 0.65, 0.65);
        mat.specularPower = 90;
        mat.disableClipPlane = false;

        for (const m of skyboxAndTerrainMeshes) {
            mat.addToRenderList(m);
        }

        this.mesh.material = mat;
        this.mesh.isPickable = false;
        this.material = mat;
    }

    public addToReflectionList(mesh: Mesh): void {
        this.material.addToRenderList(mesh);
    }

    public get seaLevel(): number {
        return WorldConfig.seaLevel;
    }

    public isUnderwater(position: Vector3): boolean {
        return position.y < WorldConfig.seaLevel;
    }

    public dispose(): void {
        this.mesh.dispose();
    }
}
