import { SurvivalConfig } from "@/core/Config";
import { gameEvents } from "@/core/EventBus";

export interface SurvivalStats {
    health: number;
    hunger: number;
    thirst: number;
    energy: number;
    temperature: number;
}

/**
 * Owns the four primary survival stats plus body temperature, applying
 * gradual depletion, starvation/dehydration/cold damage, energy drain from
 * exertion, and regen. Every other system (player controller, weather,
 * campfires, UI) reads from or nudges this single source of truth.
 */
export class SurvivalManager {
    private stats: SurvivalStats = {
        health: SurvivalConfig.maxValue,
        hunger: SurvivalConfig.maxValue,
        thirst: SurvivalConfig.maxValue,
        energy: SurvivalConfig.maxValue,
        temperature: SurvivalConfig.temperatureNeutral,
    };

    private isDead = false;
    private nearHeatSource = false;
    private isWet = false;
    private isNight = false;

    public get isAlive(): boolean {
        return !this.isDead;
    }

    public getStats(): Readonly<SurvivalStats> {
        return this.stats;
    }

    public setEnvironment(opts: { nearHeatSource?: boolean; isWet?: boolean; isNight?: boolean }): void {
        if (opts.nearHeatSource !== undefined) this.nearHeatSource = opts.nearHeatSource;
        if (opts.isWet !== undefined) this.isWet = opts.isWet;
        if (opts.isNight !== undefined) this.isNight = opts.isNight;
    }

    public consumeEnergy(amountPerSecond: number, dt: number): void {
        this.stats.energy = Math.max(0, this.stats.energy - amountPerSecond * dt);
    }

    public eat(hungerRestore: number, healthRestore = 0): void {
        this.stats.hunger = Math.min(SurvivalConfig.maxValue, this.stats.hunger + hungerRestore);
        if (healthRestore > 0) this.heal(healthRestore);
        this.emit();
    }

    public drink(thirstRestore: number, makesIll = false): void {
        this.stats.thirst = Math.min(SurvivalConfig.maxValue, this.stats.thirst + thirstRestore);
        if (makesIll) this.damage(6, "contaminated water");
        this.emit();
    }

    public heal(amount: number): void {
        this.stats.health = Math.min(SurvivalConfig.maxValue, this.stats.health + amount);
        this.emit();
    }

    public damage(amount: number, cause: string): void {
        if (this.isDead) return;
        this.stats.health = Math.max(0, this.stats.health - amount);
        this.emit();
        if (this.stats.health <= 0) {
            this.isDead = true;
            gameEvents.emit("survival:died", { cause });
        }
    }

    public applyFallDamage(fallDistance: number): void {
        if (fallDistance <= SurvivalConfig.fallDamageThreshold) return;
        const dmg = (fallDistance - SurvivalConfig.fallDamageThreshold) * SurvivalConfig.fallDamagePerMeter;
        this.damage(dmg, "a hard fall");
    }

    public respawn(): void {
        this.isDead = false;
        this.stats = {
            health: SurvivalConfig.maxValue,
            hunger: 70,
            thirst: 70,
            energy: 80,
            temperature: SurvivalConfig.temperatureNeutral,
        };
        this.emit();
    }

    public update(dt: number, isSprinting: boolean, isResting: boolean): void {
        if (this.isDead) return;

        this.stats.hunger = Math.max(0, this.stats.hunger - SurvivalConfig.hungerDepletionPerSecond * dt);
        this.stats.thirst = Math.max(0, this.stats.thirst - SurvivalConfig.thirstDepletionPerSecond * dt);

        if (isResting) {
            this.stats.energy = Math.min(SurvivalConfig.maxValue, this.stats.energy + SurvivalConfig.energyRegenPerSecondResting * dt);
        } else {
            const mult = isSprinting ? SurvivalConfig.energyDepletionSprintMultiplier : 1;
            this.stats.energy = Math.max(0, this.stats.energy - SurvivalConfig.energyDepletionPerSecondBase * mult * dt);
        }

        // Temperature drifts toward an environmental target.
        let target = SurvivalConfig.temperatureNeutral;
        if (this.isNight) target -= 18;
        if (this.isWet) target -= 14;
        if (this.nearHeatSource) target += 30;
        if (this.stats.temperature < target) {
            this.stats.temperature = Math.min(target, this.stats.temperature + SurvivalConfig.temperatureGainWarmPerSecond * dt);
        } else if (this.stats.temperature > target) {
            this.stats.temperature = Math.max(target, this.stats.temperature - SurvivalConfig.temperatureDrainColdPerSecond * dt);
        }

        if (this.stats.hunger <= 0) this.damage(SurvivalConfig.starvationDamagePerSecond * dt, "starvation");
        if (this.stats.thirst <= 0) this.damage(SurvivalConfig.dehydrationDamagePerSecond * dt, "dehydration");
        if (this.stats.temperature <= 15) this.damage(SurvivalConfig.coldDamagePerSecond * dt, "hypothermia");
        if (this.stats.energy <= 0 && !isResting) {
            this.stats.health = Math.max(0, this.stats.health - 1.5 * dt);
        }

        if (this.stats.hunger > 60 && this.stats.thirst > 60 && this.stats.health < SurvivalConfig.maxValue) {
            this.heal(SurvivalConfig.healthRegenPerSecondWhenFed * dt * 0.4);
        }

        this.emit();
    }

    private emit(): void {
        gameEvents.emit("survival:changed", { ...this.stats });
    }
}
