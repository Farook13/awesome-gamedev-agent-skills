import { gameEvents } from "@/core/EventBus";

/** Small floating toast notifications for pickups, crafting, missions, etc. */
export class ToastUI {
    private container = document.getElementById("toast-container")!;

    constructor() {
        gameEvents.on("ui:toast", ({ message }) => this.show(message));
    }

    public show(message: string): void {
        const el = document.createElement("div");
        el.className = "toast";
        el.textContent = message;
        this.container.appendChild(el);
        setTimeout(() => el.remove(), 3300);
    }
}
