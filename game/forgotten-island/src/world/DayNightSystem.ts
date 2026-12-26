import { Color3, DirectionalLight, HemisphericLight, Scene, ShadowGenerator, Vector3 } from "@babylonjs/core";
import { DayNightConfig } from "@/core/Config";
import { SkySystem } from "./SkySystem";
import { gameEvents } from "@/core/EventBus";

function lerpColor(a: Color3, b: Color3, t: number): Color3 {
    return Color3.Lerp(a, b, Math.min(1, Math.max(0, t)));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

/** Palette anchors, mixed by sun elevation so every hour has coherent colour. */
const PALETTE = {
    night: {
        zenith: new Color3(0.02, 0.04, 0.1),
        horizon: new Color3(0.05, 0.09, 0.18),
        haze: new Color3(0.06, 0.1, 0.2),
        sun: new Color3(0.55, 0.66, 0.92),
        sunLight: new Color3(0.14, 0.2, 0.38),
        ambient: new Color3(0.1, 0.15, 0.28),
        ground: new Color3(0.03, 0.05, 0.09),
        fog: new Color3(0.05, 0.08, 0.16),
    },
    golden: {
        zenith: new Color3(0.16, 0.35, 0.62),
        horizon: new Color3(1.0, 0.68, 0.38),
        haze: new Color3(1.0, 0.82, 0.6),
        sun: new Color3(1.0, 0.74, 0.42),
        sunLight: new Color3(1.0, 0.72, 0.46),
        ambient: new Color3(0.46, 0.45, 0.5),
        ground: new Color3(0.32, 0.24, 0.16),
        fog: new Color3(0.86, 0.72, 0.58),
    },
    noon: {
        zenith: new Color3(0.19, 0.45, 0.78),
        horizon: new Color3(0.72, 0.85, 0.93),
        haze: new Color3(0.84, 0.9, 0.93),
        sun: new Color3(1.0, 0.97, 0.9),
        sunLight: new Color3(1.0, 0.97, 0.9),
        ambient: new Color3(0.58, 0.66, 0.74),
        ground: new Color3(0.4, 0.36, 0.3),
        fog: new Color3(0.78, 0.86, 0.9),
    },
};

/**
 * Continuous 24h cycle: moves a low golden-hour sun, recolours the procedural
 * sky dome, ambient bounce and distance haze, and drives the (blurred,
 * soft-edged) shadow map every other system relies on.
 */
export class DayNightSystem {
    public hour: number;
    public dayCount = 1;
    public readonly sun: DirectionalLight;
    public readonly ambient: HemisphericLight;
    public readonly shadowGenerator: ShadowGenerator;

    /** Direction pointing *towards* the sun (unit length). */
    public readonly sunDirection = new Vector3(0, 0.2, 1);

    private timeScale = 24 / DayNightConfig.dayLengthSeconds;
    private lastEmittedHourBucket = -1;
    private elapsed = 0;
    private _horizonColor = new Color3(0.95, 0.72, 0.45);

    constructor(private scene: Scene, private sky: SkySystem) {
        this.hour = DayNightConfig.startHour;

        this.sun = new DirectionalLight("sun", new Vector3(0, -1, 0), scene);
        this.sun.intensity = 2.6;
        this.sun.diffuse = PALETTE.golden.sunLight.clone();
        this.sun.shadowMinZ = 0.5;
        this.sun.shadowMaxZ = 260;

        this.ambient = new HemisphericLight("ambient", new Vector3(0, 1, 0), scene);
        this.ambient.intensity = 0.6;

        this.shadowGenerator = new ShadowGenerator(2048, this.sun);
        this.shadowGenerator.useBlurExponentialShadowMap = true;
        this.shadowGenerator.blurKernel = 20;
        this.shadowGenerator.setDarkness(0.32);
        this.shadowGenerator.bias = 0.0015;
        this.shadowGenerator.normalBias = 0.02;
        // A fixed-size ortho frustum that follows the player keeps 2048px of
        // shadow map on the camp and the near beach instead of smearing it
        // across the whole 640m island (thin-instanced palms would otherwise
        // blow the auto-extends out to the island bounds).
        this.sun.autoUpdateExtends = false;
        this.sun.orthoLeft = -55;
        this.sun.orthoRight = 55;
        this.sun.orthoTop = 55;
        this.sun.orthoBottom = -55;

        scene.fogEnabled = true;
        scene.fogMode = Scene.FOGMODE_EXP2;
        scene.fogDensity = 0.0026;

        this.update(0, Vector3.Zero());
    }

    public setSpeedMultiplier(mult: number): void {
        this.timeScale = (24 / DayNightConfig.dayLengthSeconds) * mult;
    }

    public get isNight(): boolean {
        return this.sunHeight < -0.02;
    }

    /** Sun elevation, -1 (midnight) .. 1 (noon). */
    private get sunHeight(): number {
        // Sunrise 06:00, sunset 19:30 -> a touch over 18:45 (the reference
        // HUD clock) the sun still sits just above the horizon.
        return Math.sin(((this.hour - 6) / 13.5) * Math.PI);
    }

    public update(dt: number, followTarget: Vector3): void {
        this.hour += dt * this.timeScale;
        this.elapsed += dt;
        if (this.hour >= 24) {
            this.hour -= 24;
            this.dayCount += 1;
        }

        const a = ((this.hour - 6) / 13.5) * Math.PI;
        const elevation = Math.sin(a);
        // The sun rises inland (-X) and sets out over the water (+X), so at the
        // 18:45 start it hangs low and warm straight ahead of the opening
        // camera -- the backlit, hazy look of the reference shot.
        const horizontal = -Math.cos(a);
        // At the 18:45 start this puts the low sun ahead and slightly to the
        // right of the opening shot: warm rim light on the survivor, long
        // shadows raking left across the sand and out over the water.
        this.sunDirection.set(horizontal * -0.45, elevation, horizontal * -0.89);
        if (this.sunDirection.lengthSquared() < 0.0001) this.sunDirection.set(0, 1, 0);
        this.sunDirection.normalize();

        // Light as if it came from the sun.
        this.sun.direction = this.sunDirection.scale(-1);
        this.sun.position = followTarget.add(this.sunDirection.scale(140)).add(new Vector3(0, 30, 0));

        const dayAmount = smoothstep(-0.02, 0.3, elevation);
        const goldenAmount = Math.max(0, 1 - Math.abs(elevation) * 2.6) * smoothstep(-0.12, 0.05, elevation);
        const noonAmount = smoothstep(0.45, 0.95, elevation);

        const mix = (key: "zenith" | "horizon" | "haze" | "sun" | "sunLight" | "ambient" | "ground" | "fog"): Color3 => {
            // night -> golden as the sun rises, then golden -> noon at high sun
            const golden = lerpColor(PALETTE.night[key], PALETTE.golden[key], smoothstep(-0.1, 0.06, elevation));
            return lerpColor(golden, PALETTE.noon[key], noonAmount);
        };

        const zenith = mix("zenith");
        const horizon = mix("horizon");
        this._horizonColor = horizon;
        const haze = mix("haze");
        const sunColor = mix("sun");

        this.sky.setSunDirection(this.sunDirection);
        this.sky.material.setColor3("zenithColor", zenith);
        this.sky.material.setColor3("horizonColor", horizon);
        this.sky.material.setColor3("hazeColor", haze);
        this.sky.material.setColor3("sunColor", sunColor);
        this.sky.material.setColor3("groundColor", mix("ground"));
        this.sky.material.setFloat("sunDiscStrength", elevation > -0.04 ? 1 : 0.1);
        this.sky.material.setFloat("hazeStrength", 0.42 + goldenAmount * 0.28);
        this.sky.setTime(this.elapsed);

        this.sun.diffuse = mix("sunLight");
        // Bright golden key around sunset, neutral at noon, near-off at night.
        this.sun.intensity = 0.06 + dayAmount * 2.15 + goldenAmount * 0.55;
        this.sun.specular = sunColor.scale(0.6);

        const ambientColor = mix("ambient");
        this.ambient.diffuse = ambientColor;
        this.ambient.groundColor = mix("ground");
        this.ambient.intensity = 0.16 + dayAmount * 0.5;

        const fogColor = mix("fog");
        this.scene.fogColor = fogColor;
        this.scene.fogDensity = 0.0034 - dayAmount * 0.0011;
        this.scene.clearColor.set(fogColor.r, fogColor.g, fogColor.b, 1);
        this.scene.ambientColor = ambientColor.scale(0.35);

        const bucket = Math.floor(this.hour);
        if (bucket !== this.lastEmittedHourBucket) {
            this.lastEmittedHourBucket = bucket;
            gameEvents.emit("time:changed", { hour: this.hour, dayCount: this.dayCount });
        }
    }

    /** Current horizon tint, so the ocean can fade into the same haze. */
    public get skyHorizonColor(): Color3 {
        return this._horizonColor;
    }

    /** 24h "HH:MM" text; the HUD converts it to the reference 12h form. */
    public getFormattedTime(): string {
        const h = Math.floor(this.hour) % 24;
        const m = Math.floor((this.hour - Math.floor(this.hour)) * 60);
        return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
    }
}
