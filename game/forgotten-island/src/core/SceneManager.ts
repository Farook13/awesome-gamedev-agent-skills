import { Engine, Scene, Vector3 } from "@babylonjs/core";
import { TerrainSystem } from "@/world/TerrainSystem";
import { OceanSystem } from "@/world/OceanSystem";
import { SkySystem } from "@/world/SkySystem";
import { DayNightSystem } from "@/world/DayNightSystem";
import { VegetationSystem } from "@/world/VegetationSystem";
import { RockSystem } from "@/world/RockSystem";
import { findBeachSpawn } from "./SpawnPoint";

/**
 * Owns the Babylon Engine/Scene and the always-present environment systems
 * (terrain, ocean, sky, day/night, vegetation, rocks). Gameplay systems
 * (player, survival, camp, AI...) are wired in by Game.ts on top of this.
 *
 * The spawn point is resolved here rather than in Game because the vegetation
 * and rock systems need it: palms crowd the spawn beach and the headland is
 * placed relative to the camp.
 */
export class SceneManager {
    public readonly engine: Engine;
    public readonly scene: Scene;
    public readonly terrain: TerrainSystem;
    public readonly ocean: OceanSystem;
    public readonly sky: SkySystem;
    public readonly dayNight: DayNightSystem;
    public readonly vegetation: VegetationSystem;
    public readonly rocks: RockSystem;
    public readonly spawnPoint: Vector3;

    constructor(private canvas: HTMLCanvasElement) {
        this.engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: true, antialias: true }, true);
        this.scene = new Scene(this.engine);
        this.scene.collisionsEnabled = true;
        this.scene.gravity = new Vector3(0, 0, 0); // gravity is applied in PlayerController

        this.terrain = new TerrainSystem(this.scene);
        this.spawnPoint = findBeachSpawn(this.terrain.heightmap);

        this.sky = new SkySystem(this.scene);
        this.ocean = new OceanSystem(this.scene, [this.terrain.mesh, this.sky.mesh], this.terrain.heightmap);
        this.dayNight = new DayNightSystem(this.scene, this.sky);
        this.vegetation = new VegetationSystem(this.scene, this.terrain.heightmap, this.spawnPoint);
        this.rocks = new RockSystem(this.scene, this.terrain.heightmap, this.spawnPoint);

        window.addEventListener("resize", () => this.engine.resize());
    }

    public setQuality(quality: "low" | "medium" | "high"): void {
        const shadowMapSizes = { low: 512, medium: 1024, high: 2048 };
        this.dayNight.shadowGenerator.getShadowMap()?.resize(shadowMapSizes[quality]);
        this.engine.setHardwareScalingLevel(quality === "low" ? 1.5 : quality === "medium" ? 1.0 : 0.85);
        this.scene.fogEnabled = true;
        this.scene.postProcessesEnabled = quality !== "low";
    }

    /** Receives exceptions thrown from inside the render loop (see Diagnostics). */
    public onLoopError?: (error: unknown) => void;

    public runRenderLoop(update: (dt: number) => void): void {
        let lastReport = 0;
        this.engine.runRenderLoop(() => {
            const dt = Math.min(0.1, this.engine.getDeltaTime() / 1000);
            try {
                update(dt);
                this.scene.render();
            } catch (error) {
                // One exception per frame used to kill the loop silently and
                // leave a frozen/brown frame on screen. Report and keep going.
                const now = performance.now();
                if (now - lastReport > 2000) {
                    lastReport = now;
                    console.error("Forgotten Island: render loop error", error);
                    this.onLoopError?.(error);
                }
            }
        });
    }
}
