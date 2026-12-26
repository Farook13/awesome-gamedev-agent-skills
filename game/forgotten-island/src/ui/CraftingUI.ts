import { CraftingManager } from "@/crafting/CraftingManager";
import { getItem } from "@/inventory/ItemDatabase";
import { gameEvents } from "@/core/EventBus";
import { itemIconSvg } from "./ItemIcons";

export class CraftingUI {
    private panel = document.getElementById("crafting-panel")!;
    private list = document.getElementById("crafting-list") as HTMLDivElement;

    constructor(private crafting: CraftingManager) {
        document.getElementById("btn-crafting-close")!.addEventListener("click", () => this.hide());
        gameEvents.on("inventory:changed", () => {
            if (this.isOpen()) this.render();
        });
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
        this.list.innerHTML = "";
        for (const recipe of this.crafting.getRecipes()) {
            const can = this.crafting.canCraft(recipe);
            const entry = document.createElement("div");
            entry.className = "craft-entry" + (can ? "" : " disabled");
            const reqs = recipe.ingredients.map((i) => `${i.quantity} ${getItem(i.itemId).name}`).join(", ");
            entry.innerHTML = `
                <div class="craft-entry-info">
                    <div class="name"><span class="craft-icon">${itemIconSvg(recipe.outputItemId)}</span>${recipe.name}</div>
                    <div class="reqs">${reqs}</div>
                </div>
                <button class="craft-btn" ${can ? "" : "disabled"}>Craft</button>
            `;
            entry.querySelector("button")!.addEventListener("click", () => {
                this.crafting.craft(recipe.id);
                this.render();
            });
            this.list.appendChild(entry);
        }
    }
}
