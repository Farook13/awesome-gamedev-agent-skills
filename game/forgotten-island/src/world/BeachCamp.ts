import { Color3, Mesh, MeshBuilder, Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { IslandHeightmap } from "./IslandHeightmap";
import { InteractionSystem } from "./InteractionSystem";
import { InventoryManager } from "@/inventory/InventoryManager";
import { AudioManager } from "@/audio/AudioManager";
import { Campfire } from "./Campfire";
import { gameEvents } from "@/core/EventBus";
import {
    createBarrel,
    createClayPot,
    createCrate,
    createDryingRack,
    createLeanTo,
    createLogSeat,
    createRopeCoil,
    getCampMaterials,
} from "./CampProps";

/**
 * The opening camp from the reference screenshot.
 *
 * Layout is authored in a beach frame anchored on the player's spawn:
 *
 *   forward  = along the shoreline, the direction the opening camera looks
 *   right    = inland (screen-right), because the sea sits to screen-left
 *
 * so the shot composes the way the reference does -- water and a rock
 * headland to the left, the survivor in the left third, and the lean-to, fire,
 * crates and drying rack filling the right side of frame.
 */
export class BeachCamp {
    /** Point on the camp side of the fire, used for proximity checks. */
    public readonly center: Vector3;
    public readonly shelterPosition: Vector3;
    public readonly campfire: Campfire;
    /** Unit vector looking along the beach (the opening camera direction). */
    public readonly forward: Vector3;
    /** Unit vector pointing inland / screen-right. */
    public readonly right: Vector3;
    /** Unit vector pointing out to sea. */
    public readonly outward: Vector3;

    private props: Array<Mesh | TransformNode> = [];

    constructor(
        private scene: Scene,
        private heightmap: IslandHeightmap,
        spawn: Vector3,
        interaction: InteractionSystem,
        private inventory: InventoryManager,
        private audio: AudioManager
    ) {
        this.outward = new Vector3(spawn.x, 0, spawn.z).normalize();
        this.forward = new Vector3(this.outward.z, 0, -this.outward.x);
        this.right = this.outward.scale(-1);

        const ground = (x: number, z: number) => this.heightmap.getHeight(x, z);
        /** Position authored as (forward metres, inland metres) from the player's spawn. */
        const at = (forwardMeters: number, inlandMeters: number): Vector3 => {
            const x = spawn.x + this.forward.x * forwardMeters + this.right.x * inlandMeters;
            const z = spawn.z + this.forward.z * forwardMeters + this.right.z * inlandMeters;
            return new Vector3(x, ground(x, z), z);
        };

        this.center = at(6, 4.2);

        // --- Campfire, just ahead and to the right of the survivor ---
        const firePos = at(4.2, 2.4);
        this.campfire = new Campfire(
            scene,
            new Vector3(firePos.x, firePos.y + 0.02, firePos.z),
            interaction,
            inventory,
            audio,
            "campfire_camp"
        );

        // --- Lean-to shelter, further along the beach on the right ---
        const shelterPos = at(11.5, 8.2);
        this.shelterPosition = shelterPos.clone();
        const leanTo = createLeanTo(scene, "campLeanTo", 3.6, 3.1);
        leanTo.position.copyFrom(shelterPos);
        // Open side faces the fire (and therefore the camera).
        leanTo.rotation.y = Math.atan2(firePos.x - shelterPos.x, firePos.z - shelterPos.z) + 0.18;
        this.props.push(leanTo);

        const mats = getCampMaterials(scene);

        // --- Driftwood seating around the fire ---
        const seatA = createLogSeat(scene, "campSeatA", 1.6, 0.21);
        const seatAPos = at(3.1, 3.9);
        seatA.position.set(seatAPos.x, seatAPos.y + 0.2, seatAPos.z);
        seatA.rotation.y = Math.atan2(firePos.x - seatAPos.x, firePos.z - seatAPos.z) + Math.PI / 2;
        this.props.push(seatA);

        const seatB = createLogSeat(scene, "campSeatB", 1.3, 0.19);
        const seatBPos = at(5.9, 3.0);
        seatB.position.set(seatBPos.x, seatBPos.y + 0.19, seatBPos.z);
        seatB.rotation.y = Math.atan2(firePos.x - seatBPos.x, firePos.z - seatBPos.z) - Math.PI / 2;
        this.props.push(seatB);

        // --- Crate stack, barrel, pots: the lived-in clutter on the right ---
        const cratePos = at(8.6, 8.6);
        const crate = createCrate(scene, "campCrate", 0.82);
        crate.position.set(cratePos.x, cratePos.y + 0.34, cratePos.z);
        crate.rotation.y = leanTo.rotation.y + 0.5;
        this.props.push(crate);

        const crate2 = createCrate(scene, "campCrate2", 0.6);
        const crate2Pos = at(9.3, 9.2);
        crate2.position.set(crate2Pos.x, crate2Pos.y + 0.25, crate2Pos.z);
        crate2.rotation.y = leanTo.rotation.y - 0.4;
        this.props.push(crate2);

        const crate3 = createCrate(scene, "campCrate3", 0.52);
        crate3.position.set(cratePos.x + 0.06, cratePos.y + 1.0, cratePos.z + 0.04);
        crate3.rotation.y = leanTo.rotation.y + 0.18;
        this.props.push(crate3);

        const barrelPos = at(10.0, 7.0);
        const barrel = createBarrel(scene, "campBarrel", 1.0);
        barrel.position.copyFrom(barrelPos);
        this.props.push(barrel);

        for (let i = 0; i < 3; i++) {
            const potPos = at(12.4 + i * 0.35, 8.6 - i * 0.5);
            const pot = createClayPot(scene, `campPot${i}`, 0.85 + i * 0.14);
            pot.position.copyFrom(potPos);
            this.props.push(pot);
        }

        // --- Drying rack with a hanging cloth sheet ---
        const rackPos = at(13.8, 6.2);
        const rack = createDryingRack(scene, "campRack");
        rack.position.copyFrom(rackPos);
        rack.rotation.y = leanTo.rotation.y - 0.35;
        this.props.push(rack);

        // --- Rope coil and loose planks ---
        const ropePos = at(7.6, 7.4);
        const rope = createRopeCoil(scene, "campRope");
        rope.position.set(ropePos.x, ropePos.y + 0.1, ropePos.z);
        this.props.push(rope);

        for (let i = 0; i < 3; i++) {
            const plankPos = at(6.2 + i * 0.5, 4.9 - i * 0.2);
            const plank = MeshBuilder.CreateBox(`campPlank${i}`, { width: 1.5, height: 0.05, depth: 0.32 }, scene);
            plank.position.set(plankPos.x, plankPos.y + 0.04 + i * 0.05, plankPos.z);
            plank.rotation.y = leanTo.rotation.y + 0.9 + i * 0.1;
            plank.rotation.z = 0.02;
            plank.material = mats.wood;
            this.props.push(plank);
        }

        // --- Driftwood strewn along the tideline (foreground dressing) ---
        for (let i = 0; i < 4; i++) {
            const logPos = at(2.4 + i * 2.6, 0.15 + (i % 2) * 0.5);
            const log = MeshBuilder.CreateCylinder(
                `campDrift${i}`,
                { height: 2.2 + i * 0.45, diameter: 0.3 + i * 0.05, tessellation: 8 },
                scene
            );
            log.position.set(logPos.x, logPos.y + 0.14, logPos.z);
            log.rotation.set(0, leanTo.rotation.y + 0.9 + i * 0.55, Math.PI / 2);
            log.material = mats.driftwood;
            this.props.push(log);
        }

        // --- Half-buried hull planks from the wreck ---
        for (let i = 0; i < 2; i++) {
            const wreckPos = at(13.5 + i * 1.1, 1.6 - i * 0.8);
            const plank = MeshBuilder.CreateBox(`campWreck${i}`, { width: 2.6, height: 0.16, depth: 1.15 }, scene);
            plank.position.set(wreckPos.x, wreckPos.y - 0.02, wreckPos.z);
            plank.rotation.set(0.12, leanTo.rotation.y + 1.1 + i * 0.25, 0.06);
            plank.material = mats.wood;
            this.props.push(plank);
        }

        this.props.forEach((prop) => {
            prop.getChildMeshes().forEach((mesh) => (mesh.receiveShadows = true));
            if (prop instanceof Mesh) prop.receiveShadows = true;
        });

        this.spawnClothPickups(interaction, at);
    }

    /** Two cloth shards on the sand; the other two are already in the player's pack. */
    private spawnClothPickups(
        interaction: InteractionSystem,
        at: (forwardMeters: number, inlandMeters: number) => Vector3
    ): void {
        const mats = getCampMaterials(this.scene);
        const spots = [
            { f: 12.2, r: 0.9 },
            { f: 7.2, r: 0.4 },
        ];

        spots.forEach((spot, index) => {
            const pos = at(spot.f, spot.r);
            const cloth = MeshBuilder.CreateBox(
                `clothShard${index}`,
                { width: 0.55, height: 0.035, depth: 0.42 },
                this.scene
            );
            cloth.position.set(pos.x, pos.y + 0.03, pos.z);
            cloth.rotation.y = index * 1.7;
            cloth.rotation.z = 0.04;
            cloth.material = mats.cloth;
            this.props.push(cloth);

            let collected = false;
            interaction.register({
                id: `cloth_shard_${index}`,
                position: cloth.position,
                range: 2.4,
                getPrompt: () => (collected ? null : "Press E to pick up the cloth shard"),
                onInteract: () => {
                    collected = true;
                    cloth.setEnabled(false);
                    this.inventory.add("clothShard", 1);
                    this.audio.playPickup();
                    gameEvents.emit("ui:toast", { message: "Picked up a cloth shard." });
                },
            });
        });
    }

    /** Shelter proximity drives the comfort stat (and the lean-to counts as a built shelter). */
    public isNearShelter(position: Vector3, radius = 6.5): boolean {
        return Vector3.Distance(position, this.shelterPosition) <= radius;
    }

    public get shelterCount(): number {
        return 1;
    }

    public get propMeshes(): Array<Mesh | TransformNode> {
        return this.props;
    }

    public getShadowCasters(): Mesh[] {
        const meshes: Mesh[] = [];
        for (const prop of this.props) {
            if (prop instanceof Mesh) meshes.push(prop);
            for (const child of prop.getChildMeshes()) meshes.push(child as Mesh);
        }
        return meshes;
    }

    /** Barely-visible warm pool of firelight on the sand. */
    public groundGlowColor(): Color3 {
        return new Color3(1, 0.55, 0.24);
    }
}
