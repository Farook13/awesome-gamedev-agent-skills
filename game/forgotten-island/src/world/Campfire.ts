import {
    Color3,
    Color4,
    DynamicTexture,
    Mesh,
    MeshBuilder,
    ParticleSystem,
    PointLight,
    Scene,
    Texture,
    TransformNode,
    Vector3,
} from "@babylonjs/core";
import { InteractionSystem } from "./InteractionSystem";
import { InventoryManager } from "@/inventory/InventoryManager";
import { AudioManager } from "@/audio/AudioManager";
import { gameEvents } from "@/core/EventBus";
import { getCampMaterials, createSimpleMaterial } from "./CampProps";

let fireTexture: Texture | null = null;
let smokeTexture: Texture | null = null;
let emberTexture: Texture | null = null;

function radialTexture(scene: Scene, name: string, stops: Array<[number, string]>): Texture {
    const size = 128;
    const dt = new DynamicTexture(name, size, scene, false);
    const ctx = dt.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [offset, color] of stops) grad.addColorStop(offset, color);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    dt.hasAlpha = true;
    dt.update(false);
    return dt;
}

function getFlameTexture(scene: Scene): Texture {
    if (!fireTexture) {
        fireTexture = radialTexture(scene, "fireParticleTex", [
            [0, "rgba(255,246,214,1)"],
            [0.35, "rgba(255,176,72,0.92)"],
            [0.7, "rgba(236,96,24,0.42)"],
            [1, "rgba(90,24,4,0)"],
        ]);
    }
    return fireTexture;
}

function getSmokeTexture(scene: Scene): Texture {
    if (!smokeTexture) {
        smokeTexture = radialTexture(scene, "smokeParticleTex", [
            [0, "rgba(190,186,178,0.55)"],
            [0.55, "rgba(150,146,140,0.22)"],
            [1, "rgba(120,118,112,0)"],
        ]);
    }
    return smokeTexture;
}

function getEmberTexture(scene: Scene): Texture {
    if (!emberTexture) {
        emberTexture = radialTexture(scene, "emberParticleTex", [
            [0, "rgba(255,214,140,1)"],
            [0.4, "rgba(255,132,40,0.8)"],
            [1, "rgba(255,80,10,0)"],
        ]);
    }
    return emberTexture;
}

/**
 * A campfire built the way the reference shot's is: a ring of wet stones, a
 * charred log teepee, layered flame particles, drifting smoke and rising
 * embers, plus a flickering warm point light that actually matters at dusk.
 *
 * Gameplay is unchanged: it provides warmth, lets the player cook raw fish
 * and consumes fuel over time.
 */
export class Campfire {
    public position: Vector3;
    public isLit = true;
    public fuel = 100;
    public readonly id: string;

    private light: PointLight;
    private flames: ParticleSystem;
    private embers: ParticleSystem;
    private smoke: ParticleSystem;
    private glow: Mesh;
    private flickerSeed = Math.random() * 10;

    constructor(
        private scene: Scene,
        position: Vector3,
        interaction: InteractionSystem,
        private inventory: InventoryManager,
        private audio: AudioManager,
        id: string
    ) {
        this.id = id;
        this.position = position.clone();

        const mats = getCampMaterials(scene);
        const root = new TransformNode(`${id}_root`, scene);
        root.position.copyFrom(this.position);

        // Stone ring
        const stoneMat = createSimpleMaterial(scene, `${id}_stoneMat`, new Color3(0.42, 0.41, 0.38));
        for (let i = 0; i < 11; i++) {
            const angle = (i / 11) * Math.PI * 2;
            const stone = MeshBuilder.CreateIcoSphere(
                `${id}_stone${i}`,
                { radius: 0.17 + ((i * 37) % 7) * 0.012, subdivisions: 1, flat: true },
                scene
            );
            stone.position.set(Math.cos(angle) * 0.62, 0.1, Math.sin(angle) * 0.62);
            stone.scaling.set(1.25, 0.8, 1.1);
            stone.rotation.y = angle;
            stone.material = stoneMat;
            stone.parent = root;
            stone.receiveShadows = true;
        }

        // Charred logs, teepee style
        for (let i = 0; i < 4; i++) {
            const angle = (i / 4) * Math.PI * 2 + 0.4;
            const log = MeshBuilder.CreateCylinder(`${id}_log${i}`, { height: 0.95, diameter: 0.13, tessellation: 7 }, scene);
            log.position.set(Math.cos(angle) * 0.16, 0.36, Math.sin(angle) * 0.16);
            log.rotation.set(Math.cos(angle) * 0.55, 0, Math.sin(angle) * 0.55);
            log.material = mats.charred;
            log.parent = root;
            log.receiveShadows = true;
        }

        // Ash bed
        const ash = MeshBuilder.CreateCylinder(`${id}_ash`, { height: 0.04, diameter: 0.95, tessellation: 16 }, scene);
        ash.position.y = 0.02;
        ash.material = mats.charred;
        ash.parent = root;

        this.light = new PointLight(`${id}_light`, this.position.add(new Vector3(0, 0.9, 0)), scene);
        this.light.diffuse = new Color3(1, 0.62, 0.28);
        this.light.specular = new Color3(1, 0.72, 0.4);
        this.light.intensity = 1.6;
        this.light.range = 16;

        // A soft emissive glow sphere: cheap volumetric-ish halo around the fire.
        const glowMat = createSimpleMaterial(scene, `${id}_glowMat`, new Color3(0, 0, 0), new Color3(1, 0.55, 0.2));
        glowMat.disableLighting = true;
        glowMat.alpha = 0.16;
        this.glow = MeshBuilder.CreateSphere(`${id}_glow`, { diameter: 1.5, segments: 8 }, scene);
        this.glow.material = glowMat;
        this.glow.position.copyFrom(this.position.add(new Vector3(0, 0.45, 0)));
        this.glow.isPickable = false;

        this.flames = this.createFlames(scene);
        this.embers = this.createEmbers(scene);
        this.smoke = this.createSmoke(scene);

        interaction.register({
            id,
            position: this.position,
            range: 3,
            getPrompt: () => {
                if (!this.isLit) return "Press E to light campfire";
                if (this.inventory.hasQuantity("rawFish", 1)) return "Press E to cook fish";
                return "Campfire (warm)";
            },
            onInteract: () => {
                if (!this.isLit) {
                    this.relight();
                } else if (this.inventory.hasQuantity("rawFish", 1)) {
                    this.inventory.remove("rawFish", 1);
                    this.inventory.add("cookedFish", 1);
                    this.audio.playCraft();
                    gameEvents.emit("ui:toast", { message: "Cooked a fish over the campfire." });
                }
            },
        });
    }

    private createFlames(scene: Scene): ParticleSystem {
        const flames = new ParticleSystem(`${this.id}_flames`, 220, scene);
        flames.particleTexture = getFlameTexture(scene);
        flames.emitter = this.position.add(new Vector3(0, 0.16, 0));
        flames.minEmitBox = new Vector3(-0.22, 0, -0.22);
        flames.maxEmitBox = new Vector3(0.22, 0.05, 0.22);
        flames.color1 = new Color4(1, 0.86, 0.45, 0.95);
        flames.color2 = new Color4(1, 0.5, 0.14, 0.9);
        flames.colorDead = new Color4(0.18, 0.05, 0.02, 0);
        flames.minSize = 0.28;
        flames.maxSize = 0.72;
        flames.minScaleX = 0.7;
        flames.maxScaleX = 1.1;
        flames.minScaleY = 1.1;
        flames.maxScaleY = 2.0;
        flames.minLifeTime = 0.32;
        flames.maxLifeTime = 0.72;
        flames.emitRate = 130;
        flames.blendMode = ParticleSystem.BLENDMODE_ADD;
        flames.direction1 = new Vector3(-0.25, 1.2, -0.25);
        flames.direction2 = new Vector3(0.25, 2.0, 0.25);
        flames.minEmitPower = 0.5;
        flames.maxEmitPower = 1.3;
        flames.updateSpeed = 0.018;
        flames.start();
        return flames;
    }

    private createEmbers(scene: Scene): ParticleSystem {
        const embers = new ParticleSystem(`${this.id}_embers`, 60, scene);
        embers.particleTexture = getEmberTexture(scene);
        embers.emitter = this.position.add(new Vector3(0, 0.4, 0));
        embers.minEmitBox = new Vector3(-0.25, 0, -0.25);
        embers.maxEmitBox = new Vector3(0.25, 0.2, 0.25);
        embers.color1 = new Color4(1, 0.8, 0.4, 1);
        embers.color2 = new Color4(1, 0.45, 0.12, 1);
        embers.colorDead = new Color4(0.6, 0.2, 0.05, 0);
        embers.minSize = 0.035;
        embers.maxSize = 0.085;
        embers.minLifeTime = 1.1;
        embers.maxLifeTime = 2.6;
        embers.emitRate = 14;
        embers.blendMode = ParticleSystem.BLENDMODE_ADD;
        embers.gravity = new Vector3(0.25, 1.1, -0.1);
        embers.direction1 = new Vector3(-0.5, 0.7, -0.5);
        embers.direction2 = new Vector3(0.5, 1.4, 0.5);
        embers.minEmitPower = 0.4;
        embers.maxEmitPower = 1.1;
        embers.updateSpeed = 0.015;
        embers.start();
        return embers;
    }

    private createSmoke(scene: Scene): ParticleSystem {
        const smoke = new ParticleSystem(`${this.id}_smoke`, 120, scene);
        smoke.particleTexture = getSmokeTexture(scene);
        smoke.emitter = this.position.add(new Vector3(0, 0.9, 0));
        smoke.minEmitBox = new Vector3(-0.18, 0, -0.18);
        smoke.maxEmitBox = new Vector3(0.18, 0.15, 0.18);
        smoke.color1 = new Color4(0.82, 0.8, 0.76, 0.42);
        smoke.color2 = new Color4(0.62, 0.6, 0.58, 0.3);
        smoke.colorDead = new Color4(0.5, 0.5, 0.5, 0);
        smoke.minSize = 0.5;
        smoke.maxSize = 1.1;
        smoke.minLifeTime = 2.6;
        smoke.maxLifeTime = 5.2;
        smoke.emitRate = 10;
        smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
        smoke.direction1 = new Vector3(-0.25, 0.4, -0.25);
        smoke.direction2 = new Vector3(0.25, 0.9, 0.25);
        smoke.minEmitPower = 0.15;
        smoke.maxEmitPower = 0.4;
        smoke.gravity = new Vector3(0.25, 0.08, 0.1);
        smoke.minAngularSpeed = -0.4;
        smoke.maxAngularSpeed = 0.4;
        smoke.updateSpeed = 0.012;
        smoke.start();
        return smoke;
    }

    private relight(): void {
        if (!this.inventory.hasQuantity("wood", 2)) {
            gameEvents.emit("ui:toast", { message: "Need 2 wood to relight the campfire." });
            return;
        }
        this.inventory.remove("wood", 2);
        this.fuel = 100;
        this.isLit = true;
        this.flames.start();
        this.embers.start();
        this.smoke.start();
        this.light.intensity = 1.6;
        this.glow.setEnabled(true);
    }

    public update(dt: number): void {
        if (!this.isLit) return;
        this.fuel -= dt;
        const t = performance.now() * 0.001;
        const flicker = Math.sin(t * 9.3 + this.flickerSeed) * 0.16 + Math.sin(t * 21.7) * 0.08;
        this.light.intensity = 1.55 + flicker;
        this.light.position.y = this.position.y + 0.9 + Math.sin(t * 6.1) * 0.03;
        this.glow.scaling.setAll(0.95 + flicker * 0.35);
        if (this.fuel <= 0) {
            this.isLit = false;
            this.flames.stop();
            this.embers.stop();
            this.smoke.stop();
            this.light.intensity = 0;
            this.glow.setEnabled(false);
        }
    }

    public isPlayerNear(playerPos: Vector3, radius = 6): boolean {
        return this.isLit && Vector3.Distance(playerPos, this.position) <= radius;
    }
}
