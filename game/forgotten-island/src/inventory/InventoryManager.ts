import { gameEvents } from "@/core/EventBus";
import { getItem } from "./ItemDatabase";

export interface InventorySlot {
    itemId: string;
    quantity: number;
    durability?: number;
}

/**
 * Stack-based inventory grid shared by gathering, crafting, building and the
 * UI. All quantity changes funnel through add()/remove() so stacking rules
 * and events stay consistent everywhere.
 */
export class InventoryManager {
    private slots: (InventorySlot | null)[];
    public readonly size: number;
    public equippedSlot = 0;

    constructor(size = 24) {
        this.size = size;
        this.slots = new Array(size).fill(null);
    }

    public getSlots(): ReadonlyArray<InventorySlot | null> {
        return this.slots;
    }

    public getQuantity(itemId: string): number {
        return this.slots.reduce((sum, s) => (s && s.itemId === itemId ? sum + s.quantity : sum), 0);
    }

    public hasQuantity(itemId: string, qty: number): boolean {
        return this.getQuantity(itemId) >= qty;
    }

    public add(itemId: string, quantity: number): number {
        const def = getItem(itemId);
        let remaining = quantity;

        // Fill existing stacks first.
        for (const slot of this.slots) {
            if (remaining <= 0) break;
            if (slot && slot.itemId === itemId && slot.quantity < def.maxStack) {
                const space = def.maxStack - slot.quantity;
                const take = Math.min(space, remaining);
                slot.quantity += take;
                remaining -= take;
            }
        }
        // Then empty slots.
        for (let i = 0; i < this.slots.length && remaining > 0; i++) {
            if (this.slots[i] === null) {
                const take = Math.min(def.maxStack, remaining);
                this.slots[i] = { itemId, quantity: take, durability: def.durability };
                remaining -= take;
            }
        }

        const added = quantity - remaining;
        if (added > 0) {
            gameEvents.emit("inventory:itemAdded", { itemId, quantity: added });
            gameEvents.emit("inventory:changed", undefined);
        }
        return added; // leftover that didn't fit is quantity - added
    }

    public remove(itemId: string, quantity: number): boolean {
        if (!this.hasQuantity(itemId, quantity)) return false;
        let remaining = quantity;
        for (let i = 0; i < this.slots.length && remaining > 0; i++) {
            const slot = this.slots[i];
            if (slot && slot.itemId === itemId) {
                const take = Math.min(slot.quantity, remaining);
                slot.quantity -= take;
                remaining -= take;
                if (slot.quantity <= 0) this.slots[i] = null;
            }
        }
        gameEvents.emit("inventory:itemRemoved", { itemId, quantity });
        gameEvents.emit("inventory:changed", undefined);
        return true;
    }

    public removeFromSlot(index: number, quantity = 1): void {
        const slot = this.slots[index];
        if (!slot) return;
        slot.quantity -= quantity;
        if (slot.quantity <= 0) this.slots[index] = null;
        gameEvents.emit("inventory:changed", undefined);
    }

    public getSlot(index: number): InventorySlot | null {
        return this.slots[index];
    }

    public getEquippedItem(): InventorySlot | null {
        return this.slots[this.equippedSlot];
    }

    public damageEquippedTool(amount = 1): void {
        const slot = this.slots[this.equippedSlot];
        if (!slot || slot.durability === undefined) return;
        slot.durability -= amount;
        if (slot.durability <= 0) {
            this.slots[this.equippedSlot] = null;
            gameEvents.emit("ui:toast", { message: `Your ${getItem(slot.itemId).name} broke!` });
        }
        gameEvents.emit("inventory:changed", undefined);
    }

    public totalWeight(): number {
        return this.slots.reduce((sum, s) => (s ? sum + getItem(s.itemId).weight * s.quantity : sum), 0);
    }

    public serialize(): (InventorySlot | null)[] {
        return this.slots.map((s) => (s ? { ...s } : null));
    }

    public deserialize(data: (InventorySlot | null)[]): void {
        this.slots = new Array(this.size).fill(null);
        for (let i = 0; i < Math.min(this.size, data.length); i++) {
            this.slots[i] = data[i];
        }
        gameEvents.emit("inventory:changed", undefined);
    }
}
