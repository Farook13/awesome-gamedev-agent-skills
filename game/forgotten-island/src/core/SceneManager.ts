import { Engine, Scene, Vector3 } from "@babylonjs/core";
import { TerrainSystem } from "@/world/TerrainSystem";
import { OceanSystem } from "@/world/OceanSystem";
import { SkySystem } from "@/world/SkySystem";
import { DayNightSystem } from "@/world/DayNightSystem";
import { VegetationSystem } from "@/world/VegetationSystem";

/**
 * Owns the Babylon Engine/Scene and the always-present environment systems
 * (terrain, ocean, sky, day/night, background vegetation). Gameplay systems
 * (player, survival, AI...) are wired in by Game.ts on top of this.
 */
export class SceneManager {
    public readonly engine: Engine;
    public readonly scene: Scene;
    public readonly terrain: TerrainSystem;
    public readonly ocean: OceanSystem;
    public readonly sky: SkySystem;
    public readonly dayNight: DayNightSystem;
    public readonly vegetation: VegetationSystem;

    constructor(private canvas: HTMLCanvasElement) {
        this.engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: true, antialias: true }, true);
        this.scene = new Scene(this.engine);
        this.scene.collisionsEnabled = true;
        this.scene.gravity = new Vector3(0, 0, 0); // we apply our own gravity in PlayerController for full control

        this.sky = new SkySystem(this.scene);
        this.terrain = new TerrainSystem(this.scene);
        this.ocean = new OceanSystem(this.scene, [this.terrain.mesh, this.sky.mesh]);
        this.dayNight = new DayNightSystem(this.scene, this.sky);
        this.vegetation = new VegetationSystem(this.scene, this.terrain.heightmap);

        window.addEventListener("resize", () => this.engine.resize());
    }

    public setQuality(quality: "low" | "medium" | "high"): void {
        const shadowMapSizes = { low: 512, medium: 1024, high: 2048 };
        this.dayNight.shadowGenerator.getShadowMap()?.resize(shadowMapSizes[quality]);
        this.engine.setHardwareScalingLevel(quality === "low" ? 1.5 : quality === "medium" ? 1.0 : 0.85);
        this.scene.fogEnabled = true;
        this.scene.postProcessesEnabled = quality !== "low";
    }

    public runRenderLoop(update: (dt: number) => void): void {
        this.engine.runRenderLoop(() => {
            const dt = Math.min(0.1, this.engine.getDeltaTime() / 1000);
            update(dt);
            this.scene.render();
        });
    }
}
