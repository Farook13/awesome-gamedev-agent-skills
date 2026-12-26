import { BuildablePieces } from "@/building/BuildingManager";
import { InventoryManager } from "@/inventory/InventoryManager";

export class BuildingUI {
    private panel = document.getElementById("building-panel")!;
    private list = document.getElementById("building-list") as HTMLDivElement;

    constructor(private inventory: InventoryManager, private onSelectPiece: (pieceId: string) => void) {
        document.getElementById("btn-building-close")!.addEventListener("click", () => this.hide());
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
        for (const piece of BuildablePieces) {
            const have = this.inventory.getQuantity(piece.id);
            const entry = document.createElement("div");
            entry.className = "craft-entry" + (have > 0 ? "" : " disabled");
            entry.innerHTML = `
                <div class="craft-entry-info">
                    <div class="name">${piece.name}</div>
                    <div class="reqs">You have: ${have}</div>
                </div>
                <button class="craft-btn" ${have > 0 ? "" : "disabled"}>Place</button>
            `;
            entry.querySelector("button")!.addEventListener("click", () => {
                this.onSelectPiece(piece.id);
                this.hide();
            });
            this.list.appendChild(entry);
        }
    }
}
