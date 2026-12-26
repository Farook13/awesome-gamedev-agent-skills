import { gameEvents } from "@/core/EventBus";
import { InventoryManager } from "@/inventory/InventoryManager";

export interface Mission {
    id: string;
    title: string;
    description: string;
    completed: boolean;
    check: () => boolean;
}

export interface ObjectiveProgress {
    id: string;
    label: string;
    progress: number;
    target: number;
    completed: boolean;
}

export interface ObjectiveDefinition {
    id: string;
    label: string;
    target: number;
    description: string;
    read: () => number;
}

/**
 * Drives the opening "Getting Settled" objective board shown in the HUD's
 * top-left tracker. Every entry is evaluated against real game state
 * (inventory contents, crafted flags, placed shelters, distance explored) --
 * nothing here is cosmetic text, ticking an objective requires actually
 * doing the thing in the world.
 *
 * This is intentionally scoped to the opening arc; the later chapters are
 * documented in DEVELOPMENT_LOG.md as future content milestones.
 */
export class MissionManager {
    public readonly title = "Getting Settled";
    private objectives: ObjectiveDefinition[] = [];
    private completed = new Set<string>();
    private legendSeen = false;
    private emitTimer = 0;

    constructor(
        private inventory: InventoryManager,
        private getCraftedFlag: (id: string) => boolean,
        private getBuildingPlacedFlag: () => boolean,
        private getCampfireLitFlag: () => boolean,
        private getShelterCount: () => number = () => 0,
        private getExploreMeters: () => number = () => 0
    ) {
        this.objectives = [
            {
                id: "shelter",
                label: "Build a Lean-To shelter",
                target: 1,
                description: "Craft a Lean-To Kit, then place it on the beach. A roof is the difference between surviving a storm and not.",
                read: () => Math.min(1, this.getShelterCount()),
            },
            {
                id: "clothShards",
                label: "Collect 4 Cloth Shards",
                target: 4,
                description: "Torn sailcloth from the wreck is scattered along the tideline. Gather enough to thatch a shelter.",
                read: () => this.inventory.getQuantity("clothShard"),
            },
            {
                id: "stoneKnife",
                label: "Craft a Stone Knife",
                target: 1,
                description: "Knap flint and lash it to driftwood. Everything on this island gets easier with an edge.",
                read: () => (this.getCraftedFlag("stoneKnife") ? 1 : 0),
            },
            {
                id: "explore",
                label: "Explore the island",
                target: 150,
                description: "Walk 150 m from the camp. The cliffs to the north hide something the notebook mentions.",
                read: () => Math.floor(this.getExploreMeters()),
            },
        ];
    }

    public getObjectives(): ObjectiveProgress[] {
        return this.objectives.map((o) => {
            const progress = Math.max(0, Math.min(o.target, o.read()));
            return { id: o.id, label: o.label, progress, target: o.target, completed: this.completed.has(o.id) || progress >= o.target };
        });
    }

    public getAllMissions(): Mission[] {
        return this.objectives.map((o) => ({
            id: o.id,
            title: o.label,
            description: o.description,
            completed: this.completed.has(o.id),
            check: () => o.read() >= o.target,
        }));
    }

    public getCurrentMission(): Mission | null {
        return this.getAllMissions().find((m) => !m.completed) ?? null;
    }

    public hasShownIntro(): boolean {
        return this.legendSeen;
    }

    public markIntroShown(): void {
        this.legendSeen = true;
    }

    public get campfireLit(): boolean {
        return this.getCampfireLitFlag();
    }

    public get buildingPlaced(): boolean {
        return this.getBuildingPlacedFlag();
    }

    public update(dt = 0): void {
        let changed = false;
        for (const objective of this.objectives) {
            if (this.completed.has(objective.id)) continue;
            if (objective.read() >= objective.target) {
                this.completed.add(objective.id);
                changed = true;
                gameEvents.emit("mission:completed", { id: objective.id });
                gameEvents.emit("ui:toast", { message: `Objective complete: ${objective.label}` });
            }
        }

        this.emitTimer += dt;
        if (changed) this.emitTimer = 999;
        if (this.emitTimer >= 0.25) {
            this.emitTimer = 0;
            this.emitObjectives();
        }
    }

    public emitObjectives(): void {
        gameEvents.emit("mission:objectives", { title: this.title, objectives: this.getObjectives() });
    }

    public serialize(): { currentIndex: number; completed: string[] } {
        const objectives = this.getObjectives();
        return {
            currentIndex: objectives.findIndex((o) => !o.completed),
            completed: objectives.filter((o) => o.completed).map((o) => o.id),
        };
    }

    public deserialize(data: { currentIndex: number; completed: string[] }): void {
        this.completed = new Set(data?.completed ?? []);
    }
}
