import { SaveConfig } from "@/core/Config";
import type { InventorySlot } from "@/inventory/InventoryManager";
import type { SurvivalStats } from "@/survival/SurvivalManager";

export interface GameSaveData {
    version: number;
    savedAt: number;
    player: { x: number; y: number; z: number; rotationY: number };
    survival: SurvivalStats;
    inventory: (InventorySlot | null)[];
    craftedFlags: string[];
    buildingPlaced: boolean;
    campfireLit: boolean;
    mission: { currentIndex: number; completed: string[] };
    time: { hour: number; dayCount: number };
}

/**
 * Persists the full game state to localStorage (chosen over IndexedDB for
 * simplicity at this project stage; the serialized payload is small plain
 * JSON, not runtime objects, and swapping the storage backend later is a
 * one-file change). Versioned so future saves can migrate old data instead
 * of silently breaking.
 */
export class SaveManager {
    public hasSave(): boolean {
        return localStorage.getItem(SaveConfig.storageKey) !== null;
    }

    public save(data: Omit<GameSaveData, "version" | "savedAt">): void {
        const payload: GameSaveData = {
            version: SaveConfig.saveVersion,
            savedAt: Date.now(),
            ...data,
        };
        try {
            localStorage.setItem(SaveConfig.storageKey, JSON.stringify(payload));
        } catch (e) {
            console.error("Failed to save game:", e);
        }
    }

    public load(): GameSaveData | null {
        const raw = localStorage.getItem(SaveConfig.storageKey);
        if (!raw) return null;
        try {
            const data = JSON.parse(raw) as GameSaveData;
            if (data.version !== SaveConfig.saveVersion) {
                console.warn("Save version mismatch, ignoring old save.");
                return null;
            }
            return data;
        } catch (e) {
            console.error("Failed to parse save:", e);
            return null;
        }
    }

    public clear(): void {
        localStorage.removeItem(SaveConfig.storageKey);
    }
}
