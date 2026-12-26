import { Color3, DirectionalLight, HemisphericLight, Scene, ShadowGenerator, Vector3 } from "@babylonjs/core";
import { DayNightConfig } from "@/core/Config";
import { SkySystem } from "./SkySystem";
import { gameEvents } from "@/core/EventBus";

function lerpColor(a: Color3, b: Color3, t: number): Color3 {
    return Color3.Lerp(a, b, Math.min(1, Math.max(0, t)));
}

/**
 * Continuous 24h day/night cycle: moves the sun, recolors sky/ambient/fog,
 * and exposes `hour`/`isNight` for every other system (survival temperature,
 * AI spawning, lighting of fires, etc.) to react to.
 */
export class DayNightSystem {
    public hour: number;
    public dayCount = 1;
    public readonly sun: DirectionalLight;
    public readonly ambient: HemisphericLight;
    public readonly shadowGenerator: ShadowGenerator;

    private timeScale = 24 / DayNightConfig.dayLengthSeconds; // in-game hours per real second
    private lastEmittedHourBucket = -1;

    constructor(private scene: Scene, private sky: SkySystem) {
        this.hour = DayNightConfig.startHour;

        this.sun = new DirectionalLight("sun", new Vector3(0, -1, 0), scene);
        this.sun.intensity = 3.2;
        this.sun.shadowMinZ = 1;
        this.sun.shadowMaxZ = 400;

        this.ambient = new HemisphericLight("ambient", new Vector3(0, 1, 0), scene);
        this.ambient.intensity = 0.55;

        this.shadowGenerator = new ShadowGenerator(2048, this.sun);
        this.shadowGenerator.useBlurExponentialShadowMap = true;
        this.shadowGenerator.blurKernel = 32;
        this.shadowGenerator.setDarkness(0.25);

        scene.fogEnabled = true;
        scene.fogMode = Scene.FOGMODE_EXP2;
        scene.fogDensity = 0.0018;

        this.update(0, Vector3.Zero());
    }

    public setSpeedMultiplier(mult: number): void {
        this.timeScale = (24 / DayNightConfig.dayLengthSeconds) * mult;
    }

    public get isNight(): boolean {
        return this.hour < 5.5 || this.hour > 19.5;
    }

    /** sunHeight in [-1, 1]; >0 is daytime. */
    private get sunHeight(): number {
        return Math.sin((this.hour / 24) * Math.PI * 2 - Math.PI / 2);
    }

    public update(dt: number, followTarget: Vector3): void {
        this.hour += dt * this.timeScale;
        if (this.hour >= 24) {
            this.hour -= 24;
            this.dayCount += 1;
        }

        const sunAngle = (this.hour / 24) * Math.PI * 2 - Math.PI / 2;
        const sunDir = new Vector3(Math.cos(sunAngle) * 0.65, Math.sin(sunAngle), Math.sin(sunAngle * 0.4) * 0.5).normalize();
        this.sun.direction = sunDir.scale(-1);
        this.sun.position = followTarget.add(sunDir.scale(-150)).add(new Vector3(0, 60, 0));

        const height = this.sunHeight;
        const dayFactor = Math.max(0, height);
        const duskFactor = Math.max(0, 1 - Math.abs(height) * 4) * (height > -0.25 ? 1 : 0);

        // Sky
        this.sky.material.inclination = height * 0.5;
        this.sky.material.luminance = 0.25 + dayFactor * 0.75;

        // Sun light intensity & color: warm at dawn/dusk, bright white at noon, off at night.
        const nightColor = new Color3(0.05, 0.08, 0.18);
        const duskColor = new Color3(1.0, 0.55, 0.28);
        const dayColor = new Color3(1.0, 0.98, 0.92);
        let sunColor = lerpColor(nightColor, duskColor, Math.min(1, duskFactor * 1.6));
        sunColor = lerpColor(sunColor, dayColor, dayFactor);
        this.sun.diffuse = sunColor;
        this.sun.intensity = 0.15 + dayFactor * 3.2 + duskFactor * 0.6;

        // Ambient
        const ambientNight = new Color3(0.08, 0.1, 0.22);
        const ambientDay = new Color3(0.55, 0.58, 0.6);
        this.ambient.diffuse = lerpColor(ambientNight, ambientDay, dayFactor);
        this.ambient.groundColor = lerpColor(new Color3(0.02, 0.02, 0.05), new Color3(0.25, 0.22, 0.18), dayFactor);
        this.ambient.intensity = 0.25 + dayFactor * 0.55;

        // Fog
        const fogNight = new Color3(0.02, 0.03, 0.06);
        const fogDusk = new Color3(0.55, 0.35, 0.3);
        const fogDay = new Color3(0.68, 0.78, 0.82);
        let fogColor = lerpColor(fogNight, fogDusk, Math.min(1, duskFactor * 1.6));
        fogColor = lerpColor(fogColor, fogDay, dayFactor);
        this.scene.fogColor = fogColor;
        this.scene.clearColor.set(fogColor.r, fogColor.g, fogColor.b, 1);

        const bucket = Math.floor(this.hour);
        if (bucket !== this.lastEmittedHourBucket) {
            this.lastEmittedHourBucket = bucket;
            gameEvents.emit("time:changed", { hour: this.hour, dayCount: this.dayCount });
        }
    }

    public getFormattedTime(): string {
        const h = Math.floor(this.hour);
        const m = Math.floor((this.hour - h) * 60);
        return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
    }
}
