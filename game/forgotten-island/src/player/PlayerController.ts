import { Mesh, MeshBuilder, Ray, Scene, Vector3 } from "@babylonjs/core";
import { PlayerConfig } from "@/core/Config";
import { InputManager } from "@/core/InputManager";
import { PlayerCamera } from "./PlayerCamera";
import { AnimState, PlayerAnimationRig } from "./PlayerAnimationRig";
import { gameEvents } from "@/core/EventBus";
import { OceanSystem } from "@/world/OceanSystem";

export type MovementState = AnimState;

/**
 * Drives Alex Carter: WASD/joystick locomotion relative to the camera,
 * gravity + jumping + landing via Babylon's built-in ellipsoid collision
 * system (moveWithCollisions) so the player never slides through or floats
 * above the terrain, sprint/crouch/swim states, fall damage, and feeds the
 * animation rig + footstep audio hooks.
 */
export class PlayerController {
    public readonly collider: Mesh;
    public readonly rig: PlayerAnimationRig;
    private velocityY = 0;
    private grounded = false;
    private isCrouching = false;
    private isSwimming = false;
    private fallStartY: number | null = null;
    private lockedByAction = false;
    private actionTimer = 0;
    private currentSpeed = 0;
    private distanceSinceStep = 0;
    public energyDrainMultiplier = 1;

    public onFootstep: (surface: "sand" | "grass" | "rock" | "water") => void = () => {};
    public onJump: () => void = () => {};
    public onLand: (fallDistance: number) => void = () => {};
    public canAct = true; // survival system can disable actions (e.g. exhaustion)

    constructor(
        private scene: Scene,
        private input: InputManager,
        private camera: PlayerCamera,
        private ocean: OceanSystem,
        spawn: Vector3,
        private getSurfaceAt: (x: number, z: number) => "sand" | "grass" | "rock" | "water" = () => "grass"
    ) {
        this.collider = MeshBuilder.CreateCapsule(
            "playerCollider",
            { radius: PlayerConfig.capsuleRadius, height: PlayerConfig.capsuleHeight, tessellation: 8 },
            scene
        );
        this.collider.isVisible = false;
        this.collider.checkCollisions = true;
        // CreateCapsule's pivot is at its vertical center, so the ellipsoid center
        // matches the mesh origin exactly: offset must stay zero. `spawn` is a
        // ground/feet position (as returned by findBeachSpawn), so we lift the
        // collider's own (center-pivoted) position up by half the capsule height.
        this.collider.ellipsoid = new Vector3(PlayerConfig.capsuleRadius, PlayerConfig.capsuleHeight / 2, PlayerConfig.capsuleRadius);
        this.collider.ellipsoidOffset = Vector3.Zero();
        this.collider.position = spawn.add(new Vector3(0, PlayerConfig.capsuleHeight / 2, 0));
        this.collider.isPickable = false;

        this.rig = new PlayerAnimationRig(scene);
        this.rig.root.parent = this.collider;
        this.rig.root.position.y = -PlayerConfig.capsuleHeight / 2;
    }

    /** Capsule center (used by the camera for a natural chest/head-height look target). */
    public get position(): Vector3 {
        return this.collider.position;
    }

    /** Ground-contact point, used for interaction range checks and anything that should measure from the feet. */
    public get feetPosition(): Vector3 {
        return this.collider.position.subtract(new Vector3(0, PlayerConfig.capsuleHeight / 2, 0));
    }

    public get isGrounded(): boolean {
        return this.grounded;
    }

    public get isMoving(): boolean {
        return this.currentSpeed > 0.05;
    }

    public get state(): MovementState {
        return this.rig.getState();
    }

    /** `pos` is a ground/feet position; internally converted to the capsule's center. */
    public teleport(pos: Vector3): void {
        this.collider.position.copyFrom(pos.add(new Vector3(0, PlayerConfig.capsuleHeight / 2, 0)));
        this.velocityY = 0;
    }

    public playAction(action: "chop" | "mine" | "attack"): boolean {
        if (this.lockedByAction || !this.canAct) return false;
        this.lockedByAction = true;
        this.actionTimer = 0.5;
        this.rig.playOneShot(action, 0.5);
        return true;
    }

    private checkGrounded(): void {
        // collider.position is the capsule's vertical CENTER (see constructor note), so
        // "feet" sit exactly halfHeight below it; allow a little extra slack below that
        // for walking down gentle slopes/steps without flickering into a fall state.
        const halfHeight = PlayerConfig.capsuleHeight / 2;
        const origin = this.collider.position.clone();
        const groundedThreshold = halfHeight + 0.3;
        const ray = new Ray(origin, new Vector3(0, -1, 0), halfHeight + 0.4);
        const hit = this.scene.pickWithRay(ray, (m) => m.checkCollisions && m !== this.collider && m.isEnabled());
        this.grounded = !!hit?.hit && (hit.distance ?? 99) <= groundedThreshold;
    }

    public update(dt: number): void {
        if (dt <= 0) return;
        this.checkGrounded();
        this.isSwimming = this.collider.position.y < this.ocean.seaLevel + 0.4;

        if (this.lockedByAction) {
            this.actionTimer -= dt;
            if (this.actionTimer <= 0) this.lockedByAction = false;
        }

        this.isCrouching = this.input.crouchToggled && this.grounded && !this.isSwimming;

        // --- Horizontal movement, camera relative ---
        const forward = this.camera.getForwardFlat();
        const right = this.camera.getRightFlat();
        const moveDir = forward.scale(this.input.moveY).add(right.scale(this.input.moveX));
        const len = moveDir.length();
        if (len > 1) moveDir.scaleInPlace(1 / len);

        let targetSpeed = 0;
        let state: MovementState = "idle";
        const hasInput = len > 0.05;

        if (this.isSwimming) {
            targetSpeed = hasInput ? PlayerConfig.swimSpeed : 0;
            state = hasInput ? "swim" : "idle";
        } else if (this.isCrouching) {
            targetSpeed = hasInput ? PlayerConfig.crouchSpeed : 0;
            state = hasInput ? "crouch" : "crouch";
        } else if (this.input.sprintHeld && hasInput && this.grounded) {
            targetSpeed = PlayerConfig.sprintSpeed;
            state = "sprint";
        } else if (hasInput) {
            targetSpeed = PlayerConfig.runSpeed;
            state = "run";
        }

        this.currentSpeed = targetSpeed;
        this.energyDrainMultiplier = state === "sprint" ? 3 : state === "run" ? 1.3 : 1;

        const horizontalMove = moveDir.scale(targetSpeed * dt);

        // --- Vertical: gravity + jump ---
        if (this.grounded && this.velocityY <= 0) {
            if (this.fallStartY !== null) {
                const fallDist = this.fallStartY - this.collider.position.y;
                if (fallDist > 0.3) this.onLand(fallDist);
                this.fallStartY = null;
            }
            // A small constant downward velocity (instead of exactly 0) keeps the
            // collision ellipsoid "glued" to sloped terrain as the player walks
            // across it, instead of momentarily floating on downhill sections.
            this.velocityY = -2;
            if (this.input.jumpPressed && !this.isSwimming && !this.isCrouching) {
                this.velocityY = PlayerConfig.jumpForce;
                this.onJump();
                state = "jump";
            }
        } else {
            if (this.fallStartY === null) this.fallStartY = this.collider.position.y;
            this.velocityY += PlayerConfig.gravity * dt;
            state = this.velocityY > 0 ? "jump" : "fall";
            if (this.isSwimming) this.velocityY = Math.max(this.velocityY, -1.5);
        }

        const verticalMove = new Vector3(0, this.velocityY * dt, 0);
        this.collider.moveWithCollisions(horizontalMove.add(verticalMove));

        // Rotate the visual rig to face movement direction (not raw camera yaw) for natural turning.
        if (hasInput && !this.lockedByAction) {
            const targetYaw = Math.atan2(moveDir.x, moveDir.z);
            const current = this.rig.root.rotation.y;
            let diff = targetYaw - current;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            const maxStep = ((PlayerConfig.turnSpeedDeg * Math.PI) / 180) * dt;
            this.rig.root.rotation.y = current + Math.max(-maxStep, Math.min(maxStep, diff));
        }

        if (!this.lockedByAction) {
            this.rig.setState(state, 0.15);
        }
        const speed01 = targetSpeed / PlayerConfig.sprintSpeed;
        this.rig.update(dt, speed01);

        // Footsteps
        if (this.grounded && hasInput && !this.isSwimming) {
            this.distanceSinceStep += targetSpeed * dt;
            const strideLength = this.isCrouching ? 0.9 : state === "sprint" ? 1.6 : 1.2;
            if (this.distanceSinceStep > strideLength) {
                this.distanceSinceStep = 0;
                this.onFootstep(this.getSurfaceAt(this.collider.position.x, this.collider.position.z));
            }
        }

        gameEvents.emit("player:stateChanged", { state: this.rig.getState() });
    }
}
