import { InventoryManager } from "@/inventory/InventoryManager";
import { getItem } from "@/inventory/ItemDatabase";
import { gameEvents } from "@/core/EventBus";
import { itemIconSvg } from "./ItemIcons";

export class InventoryUI {
    private panel = document.getElementById("inventory-panel")!;
    private grid = document.getElementById("inventory-grid") as HTMLDivElement;
    private detail = document.getElementById("inventory-detail") as HTMLDivElement;
    private selectedIndex: number | null = null;

    constructor(
        private inventory: InventoryManager,
        private onUse: (index: number) => void,
        private onEquip: (index: number) => void
    ) {
        document.getElementById("btn-inventory-close")!.addEventListener("click", () => this.hide());
        gameEvents.on("inventory:changed", () => this.render());
    }

    public toggle(): void {
        this.panel.classList.contains("hidden") ? this.show() : this.hide();
    }
    public show(): void {
        this.panel.classList.remove("hidden");
        this.render();
    }
    public hide(): void {
        this.panel.classList.add("hidden");
    }
    public isOpen(): boolean {
        return !this.panel.classList.contains("hidden");
    }

    private render(): void {
        this.grid.innerHTML = "";
        const slots = this.inventory.getSlots();
        slots.forEach((slot, i) => {
            const div = document.createElement("div");
            div.className = "inv-slot" + (this.selectedIndex === i ? " selected" : "");
            if (slot) {
                const def = getItem(slot.itemId);
                div.innerHTML = `<span class="inv-slot-icon">${itemIconSvg(slot.itemId)}</span>${slot.quantity > 1 ? `<span class="qty">${slot.quantity}</span>` : ""}`;
                div.title = def.name;
            }
            div.addEventListener("click", () => {
                this.selectedIndex = i;
                this.render();
                this.renderDetail(i);
            });
            this.grid.appendChild(div);
        });
    }

    private renderDetail(index: number): void {
        const slot = this.inventory.getSlot(index);
        if (!slot) {
            this.detail.textContent = "Empty slot.";
            return;
        }
        const def = getItem(slot.itemId);
        const actions: string[] = [];
        if (def.consumable) actions.push(`<button class="craft-btn" id="inv-use-btn">Use</button>`);
        if (def.category === "tool" || def.category === "weapon") actions.push(`<button class="craft-btn" id="inv-equip-btn">Equip to Hotbar</button>`);

        this.detail.innerHTML = `<strong>${def.name}</strong> (${slot.quantity})<br/>${def.description}${slot.durability !== undefined ? `<br/>Durability: ${Math.max(0, Math.round(slot.durability))}` : ""}<br/><div style="margin-top:8px; display:flex; gap:8px;">${actions.join("")}</div>`;

        document.getElementById("inv-use-btn")?.addEventListener("click", () => this.onUse(index));
        document.getElementById("inv-equip-btn")?.addEventListener("click", () => {
            this.onEquip(index);
            this.render();
        });
    }
}
