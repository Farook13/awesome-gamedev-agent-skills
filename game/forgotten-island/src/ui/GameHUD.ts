import { gameEvents } from "@/core/EventBus";
import { InventoryManager } from "@/inventory/InventoryManager";
import { getItem } from "@/inventory/ItemDatabase";
import { itemIconSvg } from "./ItemIcons";

const CHECK_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.4 L6.3 11.6 L13 4.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/**
 * Binds the always-on gameplay HUD to live game events.
 *
 * Layout mirrors the reference survival screenshot: an objective checklist
 * (top-left), clock + day (top-right), six survival meters (bottom-left), a
 * ten-slot hotbar (bottom-centre) and key hints (bottom-right). Pure
 * presentation: it never mutates game state.
 */
export class GameHUD {
    private root = document.getElementById("game-hud")!;
    private bars = {
        health: document.getElementById("bar-health") as HTMLDivElement,
        hunger: document.getElementById("bar-hunger") as HTMLDivElement,
        thirst: document.getElementById("bar-thirst") as HTMLDivElement,
        energy: document.getElementById("bar-energy") as HTMLDivElement,
        comfort: document.getElementById("bar-comfort") as HTMLDivElement,
        hygiene: document.getElementById("bar-hygiene") as HTMLDivElement,
    };
    private objectiveTitle = document.getElementById("objective-title") as HTMLHeadingElement;
    private objectiveList = document.getElementById("objective-list") as HTMLUListElement;
    private clockDisplay = document.getElementById("clock-display") as HTMLDivElement;
    private dayDisplay = document.getElementById("day-count") as HTMLDivElement;
    private interactionPrompt = document.getElementById("interaction-prompt") as HTMLDivElement;
    private pickupToast = document.getElementById("pickup-toast") as HTMLDivElement;
    private hotbarEl = document.getElementById("hotbar") as HTMLDivElement;

    private lastObjectivesSignature = "";
    private lastDay = 1;

    constructor(private inventory: InventoryManager, private hotbarSlots: number[]) {
        gameEvents.on("survival:changed", (s) => this.setMeters(s));
        gameEvents.on("mission:objectives", ({ title, objectives }) => this.setObjectives(title, objectives));
        gameEvents.on("time:changed", ({ dayCount }) => this.setDay(dayCount));
        gameEvents.on("inventory:changed", () => this.renderHotbar());

        gameEvents.on("interaction:promptChanged", ({ text }) => {
            if (text) {
                this.interactionPrompt.textContent = text;
                this.interactionPrompt.classList.remove("hidden");
            } else {
                this.interactionPrompt.classList.add("hidden");
            }
        });

        this.renderHotbar();
    }

    public show(): void {
        this.root.classList.remove("hidden");
    }
    public hide(): void {
        this.root.classList.add("hidden");
    }

    /** Converts the simulation's 24h clock into the 12h form the reference HUD uses. */
    public setClock(text: string): void {
        const [hourText, minuteText] = text.split(":");
        let hour = Number(hourText);
        const minute = Number(minuteText);
        if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
            this.clockDisplay.textContent = text;
            return;
        }
        const suffix = hour >= 12 ? "PM" : "AM";
        hour = hour % 12;
        if (hour === 0) hour = 12;
        const value = `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")} ${suffix}`;
        if (this.clockDisplay.textContent !== value) this.clockDisplay.textContent = value;
    }

    public setDay(dayCount: number): void {
        if (this.lastDay === dayCount) return;
        this.lastDay = dayCount;
        this.dayDisplay.textContent = `DAY ${dayCount}`;
    }

    public setCompassHeading(_degrees: number): void {
        /* the reference layout has no compass strip; kept for API compatibility */
    }

    public setMeters(s: { health: number; hunger: number; thirst: number; energy: number; comfort: number; hygiene: number }): void {
        this.bars.health.style.width = `${clamp(s.health)}%`;
        this.bars.hunger.style.width = `${clamp(s.hunger)}%`;
        this.bars.thirst.style.width = `${clamp(s.thirst)}%`;
        this.bars.energy.style.width = `${clamp(s.energy)}%`;
        this.bars.comfort.style.width = `${clamp(s.comfort)}%`;
        this.bars.hygiene.style.width = `${clamp(s.hygiene)}%`;
    }

    public setObjectives(title: string, objectives: Array<{ id: string; label: string; progress: number; target: number; completed: boolean }>): void {
        const signature = `${title}|${objectives.map((o) => `${o.id}:${o.progress}:${o.completed}`).join(",")}`;
        if (signature === this.lastObjectivesSignature) return;
        this.lastObjectivesSignature = signature;

        this.objectiveTitle.textContent = title;
        this.objectiveList.innerHTML = objectives
            .map((o) => {
                const done = o.completed || o.progress >= o.target;
                // Counters are only shown for short "collect N" objectives, like
                // the 2/4 in the reference tracker; distance goals stay clean.
                const showCount = o.target > 1 && o.target <= 20;
                const counter = showCount ? `<span class="obj-count">${Math.min(o.progress, o.target)}/${o.target}</span>` : "";
                return `<li class="obj-item ${done ? "done" : ""}">
                    <span class="obj-check">${done ? CHECK_SVG : ""}</span>
                    <span class="obj-label">${escapeHtml(o.label)}</span>
                    ${counter}
                </li>`;
            })
            .join("");
    }

    private renderHotbar(): void {
        this.hotbarEl.innerHTML = "";
        this.hotbarSlots.forEach((slotIndex, i) => {
            const slot = this.inventory.getSlot(slotIndex);
            const keyLabel = slotIndex === 9 ? "0" : String(slotIndex + 1);
            const div = document.createElement("div");
            div.className = "hotbar-slot" + (this.inventory.equippedSlot === slotIndex ? " active" : "");
            const icon = slot ? `<span class="slot-icon">${itemIconSvg(slot.itemId)}</span>` : "";
            const count = slot && slot.quantity > 1 ? `<span class="count">${slot.quantity}</span>` : "";
            const name = slot ? escapeHtml(getItem(slot.itemId).name) : "";
            div.innerHTML = `<span class="slot-key">${keyLabel}</span>${icon}${count}`;
            div.title = name;
            div.addEventListener("click", () => {
                this.inventory.equippedSlot = slotIndex;
                this.renderHotbar();
                gameEvents.emit("inventory:changed", undefined);
            });
            this.hotbarEl.appendChild(div);
        });
    }

    /** Short-lived pickup line under the crosshair, separate from the toast stack. */
    public flashPickup(text: string): void {
        this.pickupToast.textContent = text;
        this.pickupToast.classList.remove("hidden");
        window.setTimeout(() => this.pickupToast.classList.add("hidden"), 1600);
    }

    public get currentDay(): number {
        return this.lastDay;
    }
}

function clamp(value: number): number {
    return Math.max(0, Math.min(100, value));
}

function escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
