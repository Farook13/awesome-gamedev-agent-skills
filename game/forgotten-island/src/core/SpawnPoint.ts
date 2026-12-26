import { IslandHeightmap, Biome } from "@/world/IslandHeightmap";
import { Vector3 } from "@babylonjs/core";

/** Finds a sandy, roughly flat beach tile near the shoreline to spawn Alex on. */
export function findBeachSpawn(heightmap: IslandHeightmap): Vector3 {
    const radius = heightmap.islandRadius;
    for (let r = radius * 0.95; r > radius * 0.5; r -= 2) {
        const x = r; // due east coastline
        const z = 0;
        const sample = heightmap.sample(x, z);
        if (sample.biome === Biome.Beach && sample.slope < 0.3) {
            return new Vector3(x, sample.height + 0.2, z);
        }
    }
    // Fallback: scan a small spiral if the straight line didn't hit a beach.
    for (let angle = 0; angle < Math.PI * 2; angle += 0.1) {
        for (let r = radius * 0.9; r > radius * 0.4; r -= 4) {
            const x = Math.cos(angle) * r;
            const z = Math.sin(angle) * r;
            const sample = heightmap.sample(x, z);
            if (sample.biome === Biome.Beach && sample.slope < 0.3) {
                return new Vector3(x, sample.height + 0.2, z);
            }
        }
    }
    return new Vector3(0, 10, 0);
}
