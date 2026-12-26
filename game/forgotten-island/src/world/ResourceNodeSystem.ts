import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import { IslandHeightmap, Biome } from "./IslandHeightmap";
import { SeededRandom } from "./Noise";
import { InteractionSystem } from "./InteractionSystem";
import { InventoryManager } from "@/inventory/InventoryManager";
import { AudioManager } from "@/audio/AudioManager";
import { gameEvents } from "@/core/EventBus";
import { getItem } from "@/inventory/ItemDatabase";

type ToolCategory = "axe" | "pickaxe" | "any";

interface ResourceNode {
    id: string;
    type: "tree" | "rock" | "bush";
    mesh: Mesh;
    health: number;
    maxHealth: number;
    toolCategory: ToolCategory;
    yieldItem: string;
    yieldAmount: number;
    respawnSeconds: number;
    depletedUntil: number;
    baseScale: number;
}

/**
 * Spawns a moderate number of individually interactive resource nodes
 * (trees you can chop, rocks you can mine, bushes you can forage) across the
 * island, separate from the dense purely-decorative thin-instanced
 * background vegetation in VegetationSystem. Handles damage-per-hit,
 * yielding items into the inventory, respawn timers, and visual depletion.
 */
export class ResourceNodeSystem {
    private nodes: ResourceNode[] = [];
    private root: TransformNode;
    private elapsed = 0;

    constructor(
        private scene: Scene,
        private heightmap: IslandHeightmap,
        private interaction: InteractionSystem,
        private inventory: InventoryManager,
        private audio: AudioManager,
        private getEquippedToolCategory: () => ToolCategory | null,
        private damageEquippedTool: () => void
    ) {
        this.root = new TransformNode("resourceNodeRoot", scene);
        this.spawnTrees();
        this.spawnRocks();
        this.spawnBushes();
    }

    private spawnTrees(): void {
        const barkMat = new StandardMaterial("resTreeMat", this.scene);
        barkMat.diffuseColor = new Color3(0.3, 0.45, 0.22);

        const rand = new SeededRandom(9001);
        const radius = this.heightmap.islandRadius;
        let placed = 0;
        let attempts = 0;
        while (placed < 70 && attempts < 4000) {
            attempts++;
            const x = (rand.next() * 2 - 1) * radius;
            const z = (rand.next() * 2 - 1) * radius;
            const sample = this.heightmap.sample(x, z);
            if (sample.biome !== Biome.Forest && sample.biome !== Biome.DarkForest && sample.biome !== Biome.Grassland) continue;
            if (sample.slope > 0.5) continue;

            const trunk = MeshBuilder.CreateCylinder(`resTreeTrunk_${placed}`, { height: 5, diameterTop: 0.4, diameterBottom: 0.7, tessellation: 7 }, this.scene);
            trunk.position.set(x, sample.height + 2.5, z);
            const canopy = MeshBuilder.CreateSphere(`resTreeCanopy_${placed}`, { diameterX: 3.6, diameterY: 2.8, diameterZ: 3.6, segments: 6 }, this.scene);
            canopy.position.set(x, sample.height + 5.6, z);
            const merged = Mesh.MergeMeshes([trunk, canopy], true, true, undefined, false, true)!;
            merged.material = barkMat;
            merged.parent = this.root;
            merged.isPickable = true;

            const node: ResourceNode = {
                id: `tree_${placed}`,
                type: "tree",
                mesh: merged,
                health: 3,
                maxHealth: 3,
                toolCategory: "axe",
                yieldItem: "wood",
                yieldAmount: 4,
                respawnSeconds: 120,
                depletedUntil: 0,
                baseScale: 1,
            };
            this.nodes.push(node);
            this.registerNode(node);
            placed++;
        }
    }

    private spawnRocks(): void {
        const rockMat = new StandardMaterial("resRockMat", this.scene);
        rockMat.diffuseColor = new Color3(0.5, 0.49, 0.46);

        // Flint nodules: a third of the outcrops knap into flint, which the
        // stone knife and spear recipes need. Without these the crafting chain
        // dead-ended -- there was no flint on the island at all.
        const flintMat = new StandardMaterial("resFlintMat", this.scene);
        flintMat.diffuseColor = new Color3(0.29, 0.3, 0.33);
        flintMat.specularColor = new Color3(0.45, 0.45, 0.5);

        const rand = new SeededRandom(9002);
        const radius = this.heightmap.islandRadius;
        let placed = 0;
        let attempts = 0;
        while (placed < 45 && attempts < 4000) {
            attempts++;
            const x = (rand.next() * 2 - 1) * radius;
            const z = (rand.next() * 2 - 1) * radius;
            const sample = this.heightmap.sample(x, z);
            if (sample.biome === Biome.Ocean || sample.biome === Biome.Beach) continue;

            const scale = 0.6 + rand.next() * 0.9;
            const isFlint = placed % 3 === 1;
            const rock = MeshBuilder.CreatePolyhedron(`resRock_${placed}`, { type: 1, size: 0.8 * scale }, this.scene);
            rock.position.set(x, sample.height + 0.4 * scale, z);
            rock.rotation.set(rand.next() * Math.PI, rand.next() * Math.PI, rand.next() * Math.PI);
            rock.material = isFlint ? flintMat : rockMat;
            rock.parent = this.root;
            rock.isPickable = true;

            const node: ResourceNode = {
                id: `rock_${placed}`,
                type: "rock",
                mesh: rock,
                health: 3,
                maxHealth: 3,
                toolCategory: "pickaxe",
                yieldItem: isFlint ? "flint" : "stone",
                yieldAmount: isFlint ? 2 : 3,
                respawnSeconds: 100,
                depletedUntil: 0,
                baseScale: scale,
            };
            this.nodes.push(node);
            this.registerNode(node);
            placed++;
        }
    }

    private spawnBushes(): void {
        const bushMat = new StandardMaterial("resBushMat", this.scene);
        bushMat.diffuseColor = new Color3(0.26, 0.5, 0.2);
        const berryMat = new StandardMaterial("berryMat", this.scene);
        berryMat.diffuseColor = new Color3(0.75, 0.1, 0.25);
        // Fibre plants: drier, paler foliage so they read differently from the
        // berry bushes. Cordage (fibre) is an ingredient in almost every early
        // recipe and previously had no source.
        const fibreMat = new StandardMaterial("resFibreMat", this.scene);
        fibreMat.diffuseColor = new Color3(0.52, 0.52, 0.24);

        const rand = new SeededRandom(9003);
        const radius = this.heightmap.islandRadius;
        let placed = 0;
        let attempts = 0;
        while (placed < 35 && attempts < 4000) {
            attempts++;
            const x = (rand.next() * 2 - 1) * radius;
            const z = (rand.next() * 2 - 1) * radius;
            const sample = this.heightmap.sample(x, z);
            if (sample.biome !== Biome.Grassland && sample.biome !== Biome.Forest) continue;

            const isFibre = placed % 2 === 1;
            const bush = MeshBuilder.CreateSphere(`resBush_${placed}`, { diameter: 1.1, segments: 5 }, this.scene);
            bush.position.set(x, sample.height + 0.5, z);
            bush.scaling.y = 0.75;
            bush.material = isFibre ? fibreMat : bushMat;
            bush.parent = this.root;
            bush.isPickable = true;

            for (let i = 0; i < (isFibre ? 0 : 5); i++) {
                const berry = MeshBuilder.CreateSphere(`berry_${placed}_${i}`, { diameter: 0.14 }, this.scene);
                const a = (i / 5) * Math.PI * 2;
                berry.position.set(x + Math.cos(a) * 0.4, sample.height + 0.65, z + Math.sin(a) * 0.4);
                berry.material = berryMat;
                berry.parent = this.root;
                berry.metadata = { bushId: `bush_${placed}` };
            }

            const node: ResourceNode = {
                id: `bush_${placed}`,
                type: "bush",
                mesh: bush,
                health: 1,
                maxHealth: 1,
                toolCategory: "any",
                yieldItem: isFibre ? "fiber" : "berries",
                yieldAmount: isFibre ? 3 : 2,
                respawnSeconds: 75,
                depletedUntil: 0,
                baseScale: 1,
            };
            this.nodes.push(node);
            this.registerNode(node);
            placed++;
        }
    }

    private registerNode(node: ResourceNode): void {
        this.interaction.register({
            id: node.id,
            position: node.mesh.position,
            range: 3.4,
            toolCategory: node.toolCategory,
            getPrompt: () => {
                if (node.depletedUntil > this.elapsed) return null;
                if (node.type === "bush") return `Press E to gather ${getItem(node.yieldItem).name}`;
                const toolName = node.toolCategory === "axe" ? "Axe" : "Pickaxe";
                const equipped = this.getEquippedToolCategory();
                const verb = node.type === "tree" ? "Chop" : "Mine";
                const what = getItem(node.yieldItem).name;
                return equipped === node.toolCategory
                    ? `Press F to ${verb} ${what.toLowerCase()} (${toolName} equipped)`
                    : `Requires a ${toolName} — Press F to chip at the ${what.toLowerCase()} anyway`;
            },
            onInteract: () => {
                if (node.type === "bush") this.harvestBush(node);
            },
            onToolUse: () => {
                if (node.type !== "bush") this.hitNode(node);
            },
        });
    }

    private hitNode(node: ResourceNode): void {
        if (node.depletedUntil > this.elapsed) return;
        const equipped = this.getEquippedToolCategory();
        const damage = equipped === node.toolCategory ? 1 : 0.4;
        node.health -= damage;
        if (equipped === node.toolCategory) this.damageEquippedTool();

        if (node.type === "tree") this.audio.playChop();
        else this.audio.playMine();

        // Visual feedback: little shrink pulse per hit.
        const s = node.mesh.scaling;
        node.mesh.scaling.set(s.x * 0.97, s.y * 0.97, s.z * 0.97);

        if (node.health <= 0) {
            this.depleteNode(node);
        }
    }

    private depleteNode(node: ResourceNode): void {
        const added = this.inventory.add(node.yieldItem, node.yieldAmount);
        if (added > 0) {
            gameEvents.emit("ui:toast", { message: `+${added} ${getItem(node.yieldItem).name}` });
        }
        this.audio.playBreak();
        node.mesh.setEnabled(false);
        node.depletedUntil = this.elapsed + node.respawnSeconds;
    }

    private harvestBush(node: ResourceNode): void {
        if (node.depletedUntil > this.elapsed) return;
        const added = this.inventory.add(node.yieldItem, node.yieldAmount);
        if (added > 0) gameEvents.emit("ui:toast", { message: `+${added} ${getItem(node.yieldItem).name}` });
        this.audio.playPickup();
        node.mesh.setEnabled(false);
        for (const child of this.root.getChildMeshes()) {
            if (child.metadata?.bushId === node.id) child.setEnabled(false);
        }
        node.depletedUntil = this.elapsed + node.respawnSeconds;
    }

    /** All resource meshes, exposed so the day/night shadow generator can cast shadows from them. */
    public getShadowCasterMeshes(): Mesh[] {
        return this.root.getChildMeshes() as Mesh[];
    }

    public update(dt: number): void {
        this.elapsed += dt;
        for (const node of this.nodes) {
            if (!node.mesh.isEnabled() && node.depletedUntil <= this.elapsed) {
                node.mesh.setEnabled(true);
                node.mesh.scaling.set(node.baseScale || 1, node.baseScale || 1, node.baseScale || 1);
                node.health = node.maxHealth;
                if (node.type === "bush") {
                    for (const child of this.root.getChildMeshes()) {
                        if (child.metadata?.bushId === node.id) child.setEnabled(true);
                    }
                }
            }
        }
    }
}
