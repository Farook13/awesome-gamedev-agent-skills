import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import { InventoryManager } from "@/inventory/InventoryManager";
import { InteractionSystem } from "@/world/InteractionSystem";
import { AudioManager } from "@/audio/AudioManager";
import { Campfire } from "@/world/Campfire";
import { createLeanTo } from "@/world/CampProps";
import { gameEvents } from "@/core/EventBus";

export interface BuildablePiece {
    id: string; // matches an inventory item id (the "kit")
    name: string;
    size: { w: number; h: number; d: number };
    color: Color3;
    isFlat?: boolean;
}

export const BuildablePieces: BuildablePiece[] = [
    { id: "campfireKit", name: "Campfire", size: { w: 1.1, h: 0.3, d: 1.1 }, color: new Color3(0.3, 0.2, 0.1), isFlat: true },
    { id: "foundationKit", name: "Foundation", size: { w: 2.4, h: 0.3, d: 2.4 }, color: new Color3(0.55, 0.42, 0.28), isFlat: true },
    { id: "wallKit", name: "Wall", size: { w: 2.4, h: 2.2, d: 0.2 }, color: new Color3(0.6, 0.47, 0.32) },
    { id: "leanToKit", name: "Lean-To Shelter", size: { w: 3.4, h: 2.4, d: 3.0 }, color: new Color3(0.62, 0.5, 0.33) },
];

/**
 * Modular placement system: pick a piece from inventory, see a live
 * green/red ghost preview snapped to terrain height, rotate with R, confirm
 * with left click. Placed foundations/walls are solid (checkCollisions) so
 * the player can stand on / be blocked by them; campfires spawn a real
 * Campfire instance.
 */
export class BuildingManager {
    private root: TransformNode;
    private ghost: Mesh | null = null;
    private activePiece: BuildablePiece | null = null;
    private ghostValid = false;
    private placedCount = 0;
    public onCampfirePlaced: (campfire: Campfire) => void = () => {};
    public onPieceCountChanged: () => void = () => {};
    private leanToCount = 0;

    constructor(
        private scene: Scene,
        private inventory: InventoryManager,
        private interaction: InteractionSystem,
        private audio: AudioManager,
        private getHeightAt: (x: number, z: number) => number
    ) {
        this.root = new TransformNode("buildingsRoot", scene);
    }

    public get sheltersBuilt(): number {
        return this.leanToCount;
    }

    public isPlacing(): boolean {
        return this.activePiece !== null;
    }

    public beginPlacement(pieceId: string): boolean {
        const piece = BuildablePieces.find((p) => p.id === pieceId);
        if (!piece) return false;
        if (!this.inventory.hasQuantity(pieceId, 1)) {
            gameEvents.emit("ui:toast", { message: "You don't have that building kit." });
            return false;
        }
        this.cancelPlacement();
        this.activePiece = piece;
        this.ghost = MeshBuilder.CreateBox("ghost", { width: piece.size.w, height: piece.size.h, depth: piece.size.d }, this.scene);
        const mat = new StandardMaterial("ghostMat", this.scene);
        mat.alpha = 0.5;
        mat.diffuseColor = new Color3(0.2, 1, 0.2);
        this.ghost.material = mat;
        this.ghost.isPickable = false;
        return true;
    }

    public cancelPlacement(): void {
        this.ghost?.dispose();
        this.ghost = null;
        this.activePiece = null;
    }

    /** Called every frame while placing with the point the camera is looking at on the ground. */
    public updateGhost(aimX: number, aimZ: number, rotationY: number): void {
        if (!this.ghost || !this.activePiece) return;
        const h = this.getHeightAt(aimX, aimZ);
        this.ghost.position.set(aimX, h + this.activePiece.size.h / 2, aimZ);
        this.ghost.rotation.y = rotationY;

        // Simple validity check: not underwater, not on overly steep terrain.
        const hL = this.getHeightAt(aimX - 1, aimZ);
        const hR = this.getHeightAt(aimX + 1, aimZ);
        const hF = this.getHeightAt(aimX, aimZ - 1);
        const hB = this.getHeightAt(aimX, aimZ + 1);
        const slope = Math.max(Math.abs(hL - hR), Math.abs(hF - hB));
        this.ghostValid = h > 0.2 && slope < 2.2;

        const mat = this.ghost.material as StandardMaterial;
        mat.diffuseColor = this.ghostValid ? new Color3(0.2, 1, 0.2) : new Color3(1, 0.2, 0.2);
    }

    public confirmPlacement(): boolean {
        if (!this.ghost || !this.activePiece || !this.ghostValid) {
            if (this.activePiece) gameEvents.emit("ui:toast", { message: "Can't place here." });
            return false;
        }
        if (!this.inventory.remove(this.activePiece.id, 1)) return false;

        const pos = this.ghost.position.clone();
        const rotY = this.ghost.rotation.y;

        if (this.activePiece.id === "campfireKit") {
            const groundY = this.getHeightAt(pos.x, pos.z);
            const campfire = new Campfire(
                this.scene,
                new Vector3(pos.x, groundY + 0.02, pos.z),
                this.interaction,
                this.inventory,
                this.audio,
                `campfire_${this.placedCount++}`
            );
            this.onCampfirePlaced(campfire);
        } else if (this.activePiece.id === "leanToKit") {
            // A real lean-to, not a box: the same builder the opening camp uses.
            const shelter = createLeanTo(this.scene, `leanTo_${this.placedCount++}`, 3.4, 3.0);
            shelter.position.set(pos.x, this.getHeightAt(pos.x, pos.z), pos.z);
            shelter.rotation.y = rotY;
            shelter.parent = this.root;
            shelter.getChildMeshes().forEach((m) => {
                m.checkCollisions = true;
                m.receiveShadows = true;
            });
            this.leanToCount++;
        } else {
            const piece = this.activePiece;
            const mesh = MeshBuilder.CreateBox(`${piece.id}_${this.placedCount++}`, { width: piece.size.w, height: piece.size.h, depth: piece.size.d }, this.scene);
            mesh.position = pos;
            mesh.rotation.y = rotY;
            const mat = new StandardMaterial(`${piece.id}_mat`, this.scene);
            mat.diffuseColor = piece.color;
            mesh.material = mat;
            mesh.checkCollisions = true;
            mesh.parent = this.root;
        }

        this.audio.playCraft();
        gameEvents.emit("ui:toast", { message: `${this.activePiece.name} placed.` });
        gameEvents.emit("building:placed", { pieceId: this.activePiece.id });
        this.onPieceCountChanged();
        this.cancelPlacement();
        return true;
    }
}
