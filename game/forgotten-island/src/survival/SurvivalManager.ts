import { SurvivalConfig } from "@/core/Config";
import { gameEvents } from "@/core/EventBus";

export interface SurvivalStats {
    health: number;
    hunger: number;
    thirst: number;
    energy: number;
    /** Body temperature (0 = hypothermic, 100 = heatstroke). Kept for simulation, surfaced as Comfort on the HUD. */
    temperature: number;
    /** How settled the survivor feels: shelter, fire, dry clothes, cleanliness. */
    comfort: number;
    /** Cleanliness. Decays over time, faster when sweating; swimming in the sea washes some off. */
    hygiene: number;
}

/**
 * Owns the six survival stats the HUD displays (health, hunger, thirst,
 * energy, comfort, hygiene) plus body temperature, applying gradual
 * depletion, starvation/dehydration/cold damage, energy drain from exertion,
 * and regen. Every other system (player controller, weather, campfires,
 * shelters, UI) reads from or nudges this single source of truth.
 */
export class SurvivalManager {
    // Starting values mirror the reference screenshot's partially-drained
    // meters rather than a fresh, full set of bars.
    private stats: SurvivalStats = {
        health: SurvivalConfig.maxValue,
        hunger: 58,
        thirst: 52,
        energy: 46,
        temperature: SurvivalConfig.temperatureNeutral,
        comfort: 62,
        hygiene: 68,
    };

    private isDead = false;
    private nearHeatSource = false;
    private nearShelter = false;
    private isWet = false;
    private isNight = false;

    public get isAlive(): boolean {
        return !this.isDead;
    }

    public getStats(): Readonly<SurvivalStats> {
        return this.stats;
    }

    public setEnvironment(opts: { nearHeatSource?: boolean; nearShelter?: boolean; isWet?: boolean; isNight?: boolean }): void {
        if (opts.nearHeatSource !== undefined) this.nearHeatSource = opts.nearHeatSource;
        if (opts.nearShelter !== undefined) this.nearShelter = opts.nearShelter;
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
            comfort: 45,
            hygiene: 62,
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

        // Hygiene: sweat, salt and sand build up; swimming rinses some off.
        if (this.isWet) {
            this.stats.hygiene = Math.min(SurvivalConfig.maxValue, this.stats.hygiene + SurvivalConfig.hygieneSwimGainPerSecond * dt);
        } else {
            const mult = isSprinting ? SurvivalConfig.hygieneSprintDrainMultiplier : 1;
            this.stats.hygiene = Math.max(0, this.stats.hygiene - SurvivalConfig.hygieneDepletionPerSecond * mult * dt);
        }

        // Comfort: a fire, a roof and dry clothes raise it; night, wet clothes,
        // filth and exhaustion drag it down. It drifts rather than jumps so the
        // HUD bar reads as a living gauge instead of a binary indicator.
        let comfortTarget = SurvivalConfig.comfortNeutral;
        if (this.nearHeatSource) comfortTarget += 22;
        if (this.nearShelter) comfortTarget += 16;
        if (this.isWet) comfortTarget -= 22;
        if (this.isNight && !this.nearHeatSource) comfortTarget -= 14;
        if (this.stats.hygiene < 30) comfortTarget -= 18;
        if (this.stats.energy < 25) comfortTarget -= 10;
        comfortTarget = Math.min(100, Math.max(0, comfortTarget));
        const drift = SurvivalConfig.comfortDriftPerSecond * dt;
        if (this.stats.comfort < comfortTarget) this.stats.comfort = Math.min(comfortTarget, this.stats.comfort + drift);
        else if (this.stats.comfort > comfortTarget) this.stats.comfort = Math.max(comfortTarget, this.stats.comfort - drift);

        if (this.stats.hunger <= 0) this.damage(SurvivalConfig.starvationDamagePerSecond * dt, "starvation");
        if (this.stats.thirst <= 0) this.damage(SurvivalConfig.dehydrationDamagePerSecond * dt, "dehydration");
        if (this.stats.temperature <= 15) this.damage(SurvivalConfig.coldDamagePerSecond * dt, "hypothermia");
        if (this.stats.energy <= 0 && !isResting) {
            this.stats.health = Math.max(0, this.stats.health - 1.5 * dt);
        }

        // Well fed, watered, clean and comfortable: the body mends itself.
        const comfortable = this.stats.comfort > 55 && this.stats.hygiene > 35;
        if (this.stats.hunger > 60 && this.stats.thirst > 60 && comfortable && this.stats.health < SurvivalConfig.maxValue) {
            this.heal(SurvivalConfig.healthRegenPerSecondWhenFed * dt * 0.4);
        }

        this.emit();
    }

    private emit(): void {
        gameEvents.emit("survival:changed", { ...this.stats });
    }
}
