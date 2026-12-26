import { Vector3 } from "@babylonjs/core";
import { gameEvents } from "@/core/EventBus";

export interface Interactable {
    id: string;
    position: Vector3;
    range: number;
    /** Returns null when temporarily unavailable (already looted, on cooldown, etc). */
    getPrompt(): string | null;
    onInteract?: () => void;
    onToolUse?: () => void;
    toolCategory?: "axe" | "pickaxe" | "any";
}

/**
 * Proximity-based world interaction registry. Every choppable tree, mineable
 * rock, berry bush, campfire, door, radio, and story object registers itself
 * here; the HUD prompt and the E/F key handlers both go through this single
 * system instead of ad-hoc raycasts scattered across the codebase.
 */
export class InteractionSystem {
    private interactables: Map<string, Interactable> = new Map();
    private current: Interactable | null = null;

    public register(item: Interactable): void {
        this.interactables.set(item.id, item);
    }

    public unregister(id: string): void {
        this.interactables.delete(id);
        if (this.current?.id === id) this.current = null;
    }

    public update(playerPosition: Vector3): void {
        let best: Interactable | null = null;
        let bestDist = Infinity;
        for (const item of this.interactables.values()) {
            const d = Vector3.Distance(playerPosition, item.position);
            if (d <= item.range && d < bestDist && item.getPrompt() !== null) {
                best = item;
                bestDist = d;
            }
        }
        if (best?.id !== this.current?.id) {
            this.current = best;
            gameEvents.emit("interaction:promptChanged", { text: best ? best.getPrompt() : null });
        } else if (best) {
            // Prompt text can change even while targeting the same object (e.g. durability).
            gameEvents.emit("interaction:promptChanged", { text: best.getPrompt() });
        }
    }

    public triggerInteract(): void {
        this.current?.onInteract?.();
    }

    public triggerToolUse(): void {
        this.current?.onToolUse?.();
    }

    public getCurrent(): Interactable | null {
        return this.current;
    }
}
