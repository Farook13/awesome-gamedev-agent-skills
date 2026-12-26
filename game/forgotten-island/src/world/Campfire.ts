import { Color4, MeshBuilder, ParticleSystem, PointLight, Scene, StandardMaterial, Color3, Vector3, Texture, DynamicTexture } from "@babylonjs/core";
import { InteractionSystem } from "./InteractionSystem";
import { InventoryManager } from "@/inventory/InventoryManager";
import { AudioManager } from "@/audio/AudioManager";
import { gameEvents } from "@/core/EventBus";

let fireParticleTexture: Texture | null = null;
function getFireTexture(scene: Scene): Texture {
    if (fireParticleTexture) return fireParticleTexture;
    const dt = new DynamicTexture("fireParticleTex", 64, scene, false);
    const ctx = dt.getContext() as CanvasRenderingContext2D;
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,230,160,1)");
    grad.addColorStop(0.5, "rgba(255,140,40,0.8)");
    grad.addColorStop(1, "rgba(255,60,20,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    dt.hasAlpha = true;
    dt.update(false);
    fireParticleTexture = dt;
    return dt;
}

/**
 * A placeable campfire: provides light + warmth, lets the player cook raw
 * fish, and consumes wood as fuel over time. Uses Babylon's built-in
 * ParticleSystem for the flame.
 */
export class Campfire {
    public position: Vector3;
    public isLit = true;
    public fuel = 100; // seconds of burn time remaining
    private light: PointLight;
    private particles: ParticleSystem;
    public readonly id: string;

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

        const base = MeshBuilder.CreateCylinder(`${id}_base`, { height: 0.3, diameter: 1.1, tessellation: 8 }, scene);
        base.position = this.position.clone();
        base.position.y += 0.15;
        const mat = new StandardMaterial(`${id}_mat`, scene);
        mat.diffuseColor = new Color3(0.2, 0.14, 0.08);
        base.material = mat;

        this.light = new PointLight(`${id}_light`, this.position.add(new Vector3(0, 0.8, 0)), scene);
        this.light.diffuse = new Color3(1, 0.55, 0.2);
        this.light.intensity = 0.9;
        this.light.range = 12;

        this.particles = new ParticleSystem(`${id}_fire`, 150, scene);
        this.particles.particleTexture = getFireTexture(scene);
        this.particles.emitter = this.position.add(new Vector3(0, 0.25, 0));
        this.particles.minEmitBox = new Vector3(-0.15, 0, -0.15);
        this.particles.maxEmitBox = new Vector3(0.15, 0, 0.15);
        this.particles.color1 = new Color4(1, 0.8, 0.3, 1);
        this.particles.color2 = new Color4(1, 0.3, 0.1, 1);
        this.particles.colorDead = new Color4(0.2, 0.05, 0, 0);
        this.particles.minSize = 0.2;
        this.particles.maxSize = 0.55;
        this.particles.minLifeTime = 0.3;
        this.particles.maxLifeTime = 0.7;
        this.particles.emitRate = 60;
        this.particles.blendMode = ParticleSystem.BLENDMODE_ADD;
        this.particles.direction1 = new Vector3(-0.3, 1, -0.3);
        this.particles.direction2 = new Vector3(0.3, 1.6, 0.3);
        this.particles.minEmitPower = 0.6;
        this.particles.maxEmitPower = 1.2;
        this.particles.updateSpeed = 0.02;
        this.particles.start();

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

    private relight(): void {
        if (!this.inventory.hasQuantity("wood", 2)) {
            gameEvents.emit("ui:toast", { message: "Need 2 wood to relight the campfire." });
            return;
        }
        this.inventory.remove("wood", 2);
        this.fuel = 100;
        this.isLit = true;
        this.particles.start();
        this.light.intensity = 0.9;
    }

    public update(dt: number): void {
        if (!this.isLit) return;
        this.fuel -= dt;
        this.light.intensity = 0.8 + Math.sin(performance.now() * 0.01) * 0.1;
        if (this.fuel <= 0) {
            this.isLit = false;
            this.particles.stop();
            this.light.intensity = 0;
        }
    }

    public isPlayerNear(playerPos: Vector3, radius = 6): boolean {
        return this.isLit && Vector3.Distance(playerPos, this.position) <= radius;
    }
}
