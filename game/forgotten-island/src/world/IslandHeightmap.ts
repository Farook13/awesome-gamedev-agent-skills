import { ValueNoise2D } from "./Noise";
import { WorldConfig } from "@/core/Config";

export enum Biome {
    Ocean = "ocean",
    Beach = "beach",
    Grassland = "grassland",
    Forest = "forest",
    DarkForest = "darkForest",
    Mountain = "mountain",
    RiverValley = "riverValley",
    Peak = "peak",
}

export interface SurfaceSample {
    height: number;
    slope: number; // 0 = flat, 1 = vertical
    biome: Biome;
    moisture: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

/**
 * Pure CPU-side description of the island surface. Shared by terrain mesh
 * generation, vegetation placement, the minimap and spawn logic so every
 * system agrees on where land, water and biomes are without re-querying
 * the 3D mesh.
 */
export class IslandHeightmap {
    private continent: ValueNoise2D;
    private detail: ValueNoise2D;
    private ridge: ValueNoise2D;
    private moistureNoise: ValueNoise2D;
    private radius: number;

    constructor(seed = WorldConfig.noiseSeed, radius = WorldConfig.islandRadius) {
        this.continent = new ValueNoise2D(seed);
        this.detail = new ValueNoise2D(seed + 101);
        this.ridge = new ValueNoise2D(seed + 202);
        this.moistureNoise = new ValueNoise2D(seed + 303);
        this.radius = radius;
    }

    /** Overall island mask: ~1 deep inland, fading to 0 past the shoreline. */
    private islandMask(x: number, z: number): number {
        const d = Math.sqrt(x * x + z * z) / this.radius;
        // Irregular coastline: perturb the radial distance with low-frequency noise.
        const coastNoise = this.continent.fbm(x * 0.004, z * 0.004, 4) * 0.22;
        return 1 - smoothstep(0.62 + coastNoise, 1.02 + coastNoise, d);
    }

    /** Mountain concentration is biased to one side of the island (the "Mountain Region"). */
    private mountainBias(x: number, z: number): number {
        const angle = Math.atan2(z, x);
        const target = Math.PI * 0.65; // north-east sector hosts the mountains
        let diff = Math.abs(angle - target);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        return smoothstep(1.3, 0.25, diff);
    }

    /** Dark Forest sector bias, opposite side from the mountains. */
    public darkForestBias(x: number, z: number): number {
        const angle = Math.atan2(z, x);
        const target = -Math.PI * 0.55;
        let diff = Math.abs(angle - target);
        if (diff > Math.PI) diff = 2 * Math.PI - diff;
        return smoothstep(1.1, 0.2, diff);
    }

    public getHeight(x: number, z: number): number {
        const mask = this.islandMask(x, z);
        if (mask <= 0) return WorldConfig.seaLevel - 2;

        const base = (this.continent.fbm(x * 0.006, z * 0.006, 5) + 1) * 0.5; // 0..1 rolling hills
        const mountains = this.mountainBias(x, z);
        const ridged = 1 - Math.abs(this.ridge.fbm(x * 0.012, z * 0.012, 5));
        const detail = this.detail.fbm(x * 0.05, z * 0.05, 3) * 1.6;

        let h = base * 14 * mask;
        h += ridged * WorldConfig.mountainHeight * mountains * Math.pow(mask, 1.4);
        h += detail;

        // Flatten very low areas slightly to form believable beaches near the coast.
        const coastFlatten = smoothstep(0.0, 0.18, mask);
        h *= coastFlatten;

        // Carve a river valley cutting from the mountains toward the sea.
        const riverNoise = this.continent.fbm(x * 0.01 + 50, z * 0.01 + 50, 3);
        const riverLine = Math.abs(riverNoise);
        if (riverLine < 0.035 && mask > 0.05) {
            const carve = (0.035 - riverLine) / 0.035;
            h -= carve * 9;
        }

        return Math.max(h, WorldConfig.seaLevel - 2);
    }

    public getSlope(x: number, z: number, epsilon = 1.5): number {
        const hC = this.getHeight(x, z);
        const hX = this.getHeight(x + epsilon, z);
        const hZ = this.getHeight(x, z + epsilon);
        const dx = (hX - hC) / epsilon;
        const dz = (hZ - hC) / epsilon;
        const grad = Math.sqrt(dx * dx + dz * dz);
        return Math.min(1, grad / 2.2);
    }

    public getMoisture(x: number, z: number): number {
        return (this.moistureNoise.fbm(x * 0.008, z * 0.008, 3) + 1) * 0.5;
    }

    /** True near the carved river line (used both for height carving and for placing fresh-water points / the RiverValley biome tag). */
    public isNearRiver(x: number, z: number, tolerance = 0.035): boolean {
        const mask = this.islandMask(x, z);
        if (mask <= 0.05) return false;
        const riverNoise = this.continent.fbm(x * 0.01 + 50, z * 0.01 + 50, 3);
        return Math.abs(riverNoise) < tolerance;
    }

    public sample(x: number, z: number): SurfaceSample {
        const height = this.getHeight(x, z);
        const slope = this.getSlope(x, z);
        const moisture = this.getMoisture(x, z);
        const mask = this.islandMask(x, z);

        let biome: Biome;
        if (height <= WorldConfig.seaLevel + 0.15 || mask <= 0.02) {
            biome = Biome.Ocean;
        } else if (height < WorldConfig.seaLevel + WorldConfig.beachWidth * 0.3) {
            biome = Biome.Beach;
        } else if (height > 55 || slope > 0.75) {
            biome = Biome.Peak;
        } else if (this.isNearRiver(x, z, 0.03) && height < 40) {
            biome = Biome.RiverValley;
        } else if (this.mountainBias(x, z) > 0.5 && height > 25) {
            biome = Biome.Mountain;
        } else if (this.darkForestBias(x, z) > 0.55 && moisture > 0.4) {
            biome = Biome.DarkForest;
        } else if (moisture > 0.55) {
            biome = Biome.Forest;
        } else {
            biome = Biome.Grassland;
        }

        return { height, slope, biome, moisture };
    }

    public get islandRadius(): number {
        return this.radius;
    }
}
