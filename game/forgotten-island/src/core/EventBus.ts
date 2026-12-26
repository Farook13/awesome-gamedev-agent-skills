/**
 * Minimal typed publish/subscribe hub used to decouple game systems.
 * Every cross-system notification (damage taken, item collected, mission
 * advanced, weather changed, etc.) should flow through here instead of
 * systems holding direct references to each other.
 */
type Handler<T> = (payload: T) => void;

export class EventBus<TEvents extends object> {
    private listeners: Map<keyof TEvents, Set<Handler<any>>> = new Map();

    public on<K extends keyof TEvents>(event: K, handler: Handler<TEvents[K]>): () => void {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, new Set());
        }
        this.listeners.get(event)!.add(handler);
        return () => this.off(event, handler);
    }

    public off<K extends keyof TEvents>(event: K, handler: Handler<TEvents[K]>): void {
        this.listeners.get(event)?.delete(handler);
    }

    public emit<K extends keyof TEvents>(event: K, payload: TEvents[K]): void {
        const set = this.listeners.get(event);
        if (!set) return;
        // Copy to allow handlers to unsubscribe during iteration.
        for (const handler of Array.from(set)) {
            handler(payload);
        }
    }
}

/** Game-wide event map. Add new events here as systems are implemented. */
export interface GameEvents {
    "survival:changed": {
        health: number;
        hunger: number;
        thirst: number;
        energy: number;
        temperature: number;
        comfort: number;
        hygiene: number;
    };
    "survival:died": { cause: string };
    "inventory:changed": void;
    "inventory:itemAdded": { itemId: string; quantity: number };
    "inventory:itemRemoved": { itemId: string; quantity: number };
    "interaction:promptChanged": { text: string | null };
    "crafting:crafted": { itemId: string; quantity: number };
    "building:placed": { pieceId: string };
    "mission:updated": { id: string; title: string; description: string };
    "mission:objectives": { title: string; objectives: Array<{ id: string; label: string; progress: number; target: number; completed: boolean }> };
    "mission:completed": { id: string };
    "journal:unlocked": { id: string };
    "time:changed": { hour: number; dayCount: number };
    "weather:changed": { state: string };
    "ui:toast": { message: string };
    "player:stateChanged": { state: string };
    "game:stateChanged": { state: string };
    "settings:changed": void;
}

export const gameEvents = new EventBus<GameEvents>();
