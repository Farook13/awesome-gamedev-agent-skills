import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial } from "@babylonjs/core";
import { IslandHeightmap, Biome } from "./IslandHeightmap";
import { SeededRandom } from "./Noise";
import { InteractionSystem } from "./InteractionSystem";
import { InventoryManager } from "@/inventory/InventoryManager";
import { AudioManager } from "@/audio/AudioManager";
import { gameEvents } from "@/core/EventBus";

/**
 * Places a handful of interactive water-collection points: clean river
 * springs inland (safe to drink) and ocean shoreline points (drinkable in an
 * emergency but risks illness), satisfying the "find fresh water" survival
 * loop without requiring a full flowing-river render pass yet.
 */
export class WaterCollectionSystem {
    constructor(private scene: Scene, heightmap: IslandHeightmap, interaction: InteractionSystem, inventory: InventoryManager, audio: AudioManager) {
        this.spawnSprings(heightmap, interaction, inventory, audio);
        this.spawnShorePoints(heightmap, interaction, inventory, audio);
    }

    private makeMarker(name: string, color: Color3): Mesh {
        const mesh = MeshBuilder.CreateSphere(name, { diameter: 0.4 }, this.scene);
        const mat = new StandardMaterial(`${name}_mat`, this.scene);
        mat.diffuseColor = color;
        mat.emissiveColor = color.scale(0.4);
        mesh.material = mat;
        mesh.isPickable = false;
        return mesh;
    }

    private spawnSprings(heightmap: IslandHeightmap, interaction: InteractionSystem, inventory: InventoryManager, audio: AudioManager): void {
        const rand = new SeededRandom(7001);
        const radius = heightmap.islandRadius;
        let placed = 0;
        let attempts = 0;
        while (placed < 8 && attempts < 3000) {
            attempts++;
            const x = (rand.next() * 2 - 1) * radius;
            const z = (rand.next() * 2 - 1) * radius;
            const sample = heightmap.sample(x, z);
            if (sample.biome !== Biome.RiverValley) continue;

            const marker = this.makeMarker(`spring_${placed}`, new Color3(0.3, 0.8, 1));
            marker.position.set(x, sample.height + 0.3, z);
            interaction.register({
                id: `spring_${placed}`,
                position: marker.position,
                range: 3,
                getPrompt: () => "Press E to collect fresh water",
                onInteract: () => {
                    inventory.add("freshWater", 1);
                    audio.playSplash();
                    gameEvents.emit("ui:toast", { message: "+1 Fresh Water" });
                },
            });
            placed++;
        }
    }

    private spawnShorePoints(heightmap: IslandHeightmap, interaction: InteractionSystem, inventory: InventoryManager, audio: AudioManager): void {
        const rand = new SeededRandom(7002);
        const radius = heightmap.islandRadius;
        let placed = 0;
        let attempts = 0;
        while (placed < 10 && attempts < 3000) {
            attempts++;
            const x = (rand.next() * 2 - 1) * radius;
            const z = (rand.next() * 2 - 1) * radius;
            const sample = heightmap.sample(x, z);
            if (sample.biome !== Biome.Beach) continue;

            const marker = this.makeMarker(`shore_${placed}`, new Color3(0.2, 0.5, 0.6));
            marker.position.set(x, sample.height + 0.1, z);
            interaction.register({
                id: `shore_${placed}`,
                position: marker.position,
                range: 3.5,
                getPrompt: () => "Press E to scoop ocean water (risky to drink)",
                onInteract: () => {
                    inventory.add("dirtyWater", 1);
                    audio.playSplash();
                    gameEvents.emit("ui:toast", { message: "+1 Murky Water" });
                },
            });
            placed++;
        }
    }
}
