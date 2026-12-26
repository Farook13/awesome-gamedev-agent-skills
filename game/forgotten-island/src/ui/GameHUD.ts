import { gameEvents } from "@/core/EventBus";
import { InventoryManager } from "@/inventory/InventoryManager";
import { getItem } from "@/inventory/ItemDatabase";

/**
 * Binds the always-on gameplay HUD (vital bars, compass, clock, mission
 * banner, interaction prompt, hotbar) to live game events. Pure
 * presentation: it never mutates game state itself.
 */
export class GameHUD {
    private root = document.getElementById("game-hud")!;
    private bars = {
        health: document.getElementById("bar-health") as HTMLDivElement,
        hunger: document.getElementById("bar-hunger") as HTMLDivElement,
        thirst: document.getElementById("bar-thirst") as HTMLDivElement,
        energy: document.getElementById("bar-energy") as HTMLDivElement,
        temperature: document.getElementById("bar-temperature") as HTMLDivElement,
    };
    private missionBanner = document.getElementById("mission-banner") as HTMLDivElement;
    private clockDisplay = document.getElementById("clock-display") as HTMLDivElement;
    private compassStrip = document.getElementById("compass-strip") as HTMLDivElement;
    private interactionPrompt = document.getElementById("interaction-prompt") as HTMLDivElement;
    private pickupToast = document.getElementById("pickup-toast") as HTMLDivElement;
    private hotbarEl = document.getElementById("hotbar") as HTMLDivElement;

    constructor(private inventory: InventoryManager, private hotbarSlots: number[]) {
        gameEvents.on("survival:changed", (s) => {
            this.bars.health.style.width = `${s.health}%`;
            this.bars.hunger.style.width = `${s.hunger}%`;
            this.bars.thirst.style.width = `${s.thirst}%`;
            this.bars.energy.style.width = `${s.energy}%`;
            this.bars.temperature.style.width = `${Math.min(100, Math.max(0, s.temperature))}%`;
        });

        gameEvents.on("mission:updated", (m) => {
            this.missionBanner.textContent = `${m.title} — ${m.description}`;
            this.missionBanner.classList.remove("hidden");
        });

        gameEvents.on("time:changed", () => {});

        gameEvents.on("interaction:promptChanged", ({ text }) => {
            if (text) {
                this.interactionPrompt.textContent = text;
                this.interactionPrompt.classList.remove("hidden");
            } else {
                this.interactionPrompt.classList.add("hidden");
            }
        });

        gameEvents.on("inventory:changed", () => this.renderHotbar());
        this.renderHotbar();
        this.buildCompass();
    }

    public show(): void {
        this.root.classList.remove("hidden");
    }
    public hide(): void {
        this.root.classList.add("hidden");
    }

    public setClock(text: string): void {
        this.clockDisplay.textContent = text;
    }

    public setCompassHeading(degrees: number): void {
        // 360 degrees mapped across a long strip; offset so current heading is centered.
        const pxPerDeg = 3;
        this.compassStrip.style.transform = `translateX(${-degrees * pxPerDeg + 100}px)`;
    }

    private buildCompass(): void {
        const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW", "N"];
        this.compassStrip.innerHTML = dirs.map((d) => `<span style="display:inline-block;width:90px;text-align:center;">${d}</span>`).join("");
    }

    private renderHotbar(): void {
        this.hotbarEl.innerHTML = "";
        this.hotbarSlots.forEach((slotIndex, i) => {
            const slot = this.inventory.getSlot(slotIndex);
            const div = document.createElement("div");
            div.className = "hotbar-slot" + (this.inventory.equippedSlot === slotIndex ? " active" : "");
            if (slot) {
                const def = getItem(slot.itemId);
                div.innerHTML = `${def.icon}<span class="count">${slot.quantity > 1 ? slot.quantity : ""}</span>`;
            } else {
                div.textContent = "";
            }
            div.addEventListener("click", () => {
                this.inventory.equippedSlot = slotIndex;
                this.renderHotbar();
            });
            this.hotbarEl.appendChild(div);
        });
    }
}
