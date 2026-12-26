import { MissionManager } from "@/story/MissionManager";
import { gameEvents } from "@/core/EventBus";

export class JournalUI {
    private panel = document.getElementById("journal-panel")!;
    private list = document.getElementById("journal-list") as HTMLDivElement;
    private documents: string[] = [];

    constructor(private missions: MissionManager) {
        document.getElementById("btn-journal-close")!.addEventListener("click", () => this.hide());
        gameEvents.on("mission:completed", () => {
            if (this.isOpen()) this.render();
        });
        gameEvents.on("journal:unlocked", ({ id }) => {
            this.documents.push(id);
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
        this.list.innerHTML = "<h3>Missions</h3>";
        for (const m of this.missions.getAllMissions()) {
            const div = document.createElement("div");
            div.className = "journal-entry" + (m.completed ? " complete" : "");
            div.innerHTML = `<div class="title">${m.title}</div><div class="desc">${m.description}</div>`;
            this.list.appendChild(div);
        }
    }
}
