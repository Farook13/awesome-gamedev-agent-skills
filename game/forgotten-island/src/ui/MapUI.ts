import { IslandHeightmap, Biome } from "@/world/IslandHeightmap";
import { Vector3 } from "@babylonjs/core";

const biomeColors: Record<Biome, string> = {
    [Biome.Ocean]: "#0a2a3c",
    [Biome.Beach]: "#d8c27e",
    [Biome.Grassland]: "#5a8a3f",
    [Biome.Forest]: "#2f5c28",
    [Biome.DarkForest]: "#1b3318",
    [Biome.Mountain]: "#7c7872",
    [Biome.RiverValley]: "#3f6e86",
    [Biome.Peak]: "#e8e6e0",
};

/** Simple top-down biome-colored minimap with a player position marker. */
export class MapUI {
    private panel = document.getElementById("map-panel")!;
    private canvas = document.getElementById("map-canvas") as HTMLCanvasElement;
    private ctx = this.canvas.getContext("2d")!;
    private baked = false;
    private bakedImage: ImageData | null = null;

    constructor(private heightmap: IslandHeightmap, private getPlayerPos: () => Vector3, private getPlayerHeading: () => number) {
        document.getElementById("btn-map-close")!.addEventListener("click", () => this.hide());
    }

    public toggle(): void {
        this.panel.classList.contains("hidden") ? this.show() : this.hide();
    }
    public show(): void {
        this.panel.classList.remove("hidden");
        if (!this.baked) this.bake();
        this.drawPlayer();
    }
    public hide(): void {
        this.panel.classList.add("hidden");
    }
    public isOpen(): boolean {
        return !this.panel.classList.contains("hidden");
    }

    private bake(): void {
        const size = this.canvas.width;
        const radius = this.heightmap.islandRadius;
        const img = this.ctx.createImageData(size, size);
        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const x = ((px / size) * 2 - 1) * radius * 1.15;
                const z = ((py / size) * 2 - 1) * radius * 1.15;
                const biome = this.heightmap.sample(x, z).biome;
                const hex = biomeColors[biome];
                const r = parseInt(hex.slice(1, 3), 16);
                const g = parseInt(hex.slice(3, 5), 16);
                const b = parseInt(hex.slice(5, 7), 16);
                const idx = (py * size + px) * 4;
                img.data[idx] = r;
                img.data[idx + 1] = g;
                img.data[idx + 2] = b;
                img.data[idx + 3] = 255;
            }
        }
        this.ctx.putImageData(img, 0, 0);
        this.bakedImage = img;
        this.baked = true;
    }

    private drawPlayer(): void {
        if (!this.baked || !this.bakedImage) return;
        // Restore the cached biome texture (cheap: no noise re-sampling) then draw
        // the marker on top so there's no accumulating trail and no per-frame cost.
        this.ctx.putImageData(this.bakedImage, 0, 0);
        const size = this.canvas.width;
        const radius = this.heightmap.islandRadius * 1.15;
        const pos = this.getPlayerPos();
        const px = ((pos.x / radius) * 0.5 + 0.5) * size;
        const py = ((pos.z / radius) * 0.5 + 0.5) * size;
        const heading = this.getPlayerHeading();

        this.ctx.save();
        this.ctx.translate(px, py);
        this.ctx.rotate(heading);
        this.ctx.fillStyle = "#ffcf4a";
        this.ctx.beginPath();
        this.ctx.moveTo(0, -8);
        this.ctx.lineTo(5, 7);
        this.ctx.lineTo(-5, 7);
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.restore();
    }
}
