import { Mesh, MeshBuilder, Scene } from "@babylonjs/core";
import { SkyMaterial } from "@babylonjs/materials/sky/skyMaterial";

/**
 * Procedural atmospheric scattering sky dome (Babylon's physically inspired
 * SkyMaterial). Driven every frame by DayNightSystem via `inclination`.
 */
export class SkySystem {
    public readonly mesh: Mesh;
    public readonly material: SkyMaterial;

    constructor(scene: Scene) {
        this.mesh = MeshBuilder.CreateSphere("skyDome", { diameter: 4000, segments: 16, sideOrientation: Mesh.BACKSIDE }, scene);
        this.mesh.isPickable = false;
        this.mesh.infiniteDistance = true;

        const mat = new SkyMaterial("skyMaterial", scene);
        mat.turbidity = 8;
        mat.luminance = 0.9;
        mat.rayleigh = 1.8;
        mat.mieCoefficient = 0.01;
        mat.mieDirectionalG = 0.9;
        mat.inclination = 0.0;
        mat.azimuth = 0.25;
        mat.useSunPosition = false;
        this.mesh.material = mat;
        this.material = mat;
    }

    public dispose(): void {
        this.mesh.dispose();
    }
}
