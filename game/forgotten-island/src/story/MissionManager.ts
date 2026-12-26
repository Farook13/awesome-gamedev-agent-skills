import { gameEvents } from "@/core/EventBus";
import { InventoryManager } from "@/inventory/InventoryManager";

export interface Mission {
    id: string;
    title: string;
    description: string;
    completed: boolean;
    check: () => boolean;
}

/**
 * Drives the opening "Learning to Survive" mission chain from the story
 * design (Part 17, Prologue). Missions are evaluated every frame against
 * real game state (inventory contents, crafted items, buildings placed) —
 * nothing here is cosmetic text, completing a mission requires actually
 * doing the thing in the world.
 *
 * This is intentionally scoped to the Prologue for this build; Chapters 1-8
 * (Sarah, the bunker, the Guardian, the three endings, etc.) are documented
 * in DEVELOPMENT_LOG.md as the next content milestones and are not yet
 * implemented — flagging that explicitly rather than faking them.
 */
export class MissionManager {
    private missions: Mission[] = [];
    private currentIndex = 0;
    private introShown = false;

    constructor(private inventory: InventoryManager, private getCraftedFlag: (id: string) => boolean, private getBuildingPlacedFlag: () => boolean, private getCampfireLitFlag: () => boolean) {
        this.missions = [
            { id: "collectWood", title: "Collect Wood", description: "Gather 8 wood from trees.", completed: false, check: () => this.inventory.getQuantity("wood") >= 8 },
            { id: "collectStone", title: "Collect Stone", description: "Gather 6 stone from rocks.", completed: false, check: () => this.inventory.getQuantity("stone") >= 6 },
            {
                id: "findFood",
                title: "Find Food",
                description: "Forage berries, coconuts, or catch a fish.",
                completed: false,
                check: () => this.inventory.getQuantity("berries") > 0 || this.inventory.getQuantity("coconut") > 0 || this.inventory.getQuantity("rawFish") > 0,
            },
            {
                id: "findWater",
                title: "Find Fresh Water",
                description: "Collect water from the ocean or a river.",
                completed: false,
                check: () => this.inventory.getQuantity("freshWater") > 0 || this.inventory.getQuantity("dirtyWater") > 0,
            },
            { id: "craftAxe", title: "Craft a Basic Axe", description: "Open the crafting menu and craft a Stone Axe.", completed: false, check: () => this.getCraftedFlag("stoneAxe") },
            { id: "buildShelter", title: "Build a Shelter", description: "Place at least one foundation or wall piece.", completed: false, check: () => this.getBuildingPlacedFlag() },
            { id: "startCampfire", title: "Start a Campfire", description: "Craft and place a campfire, then light it.", completed: false, check: () => this.getCampfireLitFlag() },
        ];
    }

    public getAllMissions(): Mission[] {
        return this.missions;
    }

    public getCurrentMission(): Mission | null {
        return this.missions[this.currentIndex] ?? null;
    }

    public hasShownIntro(): boolean {
        return this.introShown;
    }

    public markIntroShown(): void {
        this.introShown = true;
    }

    public update(): void {
        const mission = this.getCurrentMission();
        if (!mission) return;
        if (!mission.completed && mission.check()) {
            mission.completed = true;
            gameEvents.emit("mission:completed", { id: mission.id });
            gameEvents.emit("ui:toast", { message: `Objective complete: ${mission.title}` });
            this.currentIndex++;
            const next = this.getCurrentMission();
            if (next) {
                gameEvents.emit("mission:updated", { id: next.id, title: next.title, description: next.description });
            } else {
                gameEvents.emit("ui:toast", { message: "You have learned to survive. Keep exploring the island..." });
            }
        } else {
            gameEvents.emit("mission:updated", { id: mission.id, title: mission.title, description: mission.description });
        }
    }

    public serialize(): { currentIndex: number; completed: string[] } {
        return { currentIndex: this.currentIndex, completed: this.missions.filter((m) => m.completed).map((m) => m.id) };
    }

    public deserialize(data: { currentIndex: number; completed: string[] }): void {
        this.currentIndex = data.currentIndex ?? 0;
        for (const m of this.missions) {
            m.completed = data.completed?.includes(m.id) ?? false;
        }
    }
}
