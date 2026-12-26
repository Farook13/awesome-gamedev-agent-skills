import { ArcRotateCamera, Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { CameraConfig } from "@/core/Config";

/**
 * Third-person over-the-shoulder camera.
 *
 * Framed like the reference screenshot: the survivor sits slightly left of
 * centre (target screen offset), the camera rides a touch above head height
 * at a narrow-ish field of view, and the orbit collides with the world so
 * palms and cliffs push it in instead of clipping through.
 */
export class PlayerCamera {
    public readonly camera: ArcRotateCamera;
    private target: TransformNode;

    constructor(scene: Scene, canvas: HTMLCanvasElement, target: TransformNode, collidables: () => any[]) {
        this.target = target;
        this.camera = new ArcRotateCamera(
            "playerCamera",
            -Math.PI / 2,
            CameraConfig.startBeta,
            CameraConfig.defaultRadius,
            target.position.clone(),
            scene
        );
        this.camera.lowerRadiusLimit = CameraConfig.minRadius;
        this.camera.upperRadiusLimit = CameraConfig.maxRadius;
        this.camera.lowerBetaLimit = (CameraConfig.lowerBetaLimitDeg * Math.PI) / 180;
        this.camera.upperBetaLimit = (CameraConfig.upperBetaLimitDeg * Math.PI) / 180;
        this.camera.wheelPrecision = CameraConfig.wheelPrecision;
        this.camera.panningSensibility = 0;
        this.camera.angularSensibilityX = CameraConfig.rotationSensitivity;
        this.camera.angularSensibilityY = CameraConfig.rotationSensitivity;
        this.camera.inertia = 0.82;
        this.camera.checkCollisions = true;
        this.camera.collisionRadius = new Vector3(0.35, 0.35, 0.35);
        this.camera.minZ = 0.15;
        this.camera.maxZ = 2600;
        this.camera.fov = CameraConfig.fov;
        this.camera.attachControl(canvas, true);
        // Rotation is driven manually from InputManager so Babylon's own pointer
        // inputs do not fight the pointer-lock deltas.
        this.camera.inputs.removeByType("ArcRotateCameraPointersInput");
        this.camera.inputs.removeByType("ArcRotateCameraKeyboardMoveInput");

        void collidables;
    }

    public applyLook(deltaX: number, deltaY: number): void {
        this.camera.alpha -= deltaX;
        this.camera.beta -= deltaY;
        this.camera.beta = Math.max(this.camera.lowerBetaLimit!, Math.min(this.camera.upperBetaLimit!, this.camera.beta));
    }

    /** Points the orbit at a compass yaw (radians), used for the opening shot. */
    public setAlpha(alpha: number): void {
        this.camera.alpha = alpha;
    }

    public update(): void {
        // Orbit focus rides slightly to the right of the survivor so she sits
        // in the left third of frame with the world opening up to her right.
        const right = this.getRightFlat();
        const desired = this.target.position
            .add(new Vector3(0, CameraConfig.targetHeight, 0))
            .add(right.scale(CameraConfig.shoulderOffset));
        // Mutate the focus vector in place. Assigning `camera.target = ...`
        // calls ArcRotateCamera.setTarget(), which calls rebuildAnglesAndRadius()
        // -- so doing it every frame recomputed alpha/beta/radius from wherever
        // the camera currently sat. The orbit collapsed to a random pitch
        // (usually staring down at the sand) and the world appeared to be
        // missing. Mutating _target leaves the user's angles untouched.
        Vector3.LerpToRef(desired, this.camera.target, 0.65, this.camera.target);
    }

    /**
     * Instantly poses the orbit (used for the opening shot). Order matters:
     * the focus first, then the angles, so nothing rebuilds them afterwards.
     */
    public snapTo(focus: Vector3, alpha: number, beta = CameraConfig.startBeta, radius = CameraConfig.defaultRadius): void {
        this.camera.target.copyFrom(focus);
        this.camera.alpha = alpha;
        this.camera.beta = beta;
        this.camera.radius = radius;
        this.camera.getViewMatrix(true);
    }

    public getForwardFlat(): Vector3 {
        const forward = this.camera.getForwardRay().direction.clone();
        forward.y = 0;
        forward.normalize();
        return forward;
    }

    public getRightFlat(): Vector3 {
        const forward = this.getForwardFlat();
        return new Vector3(forward.z, 0, -forward.x);
    }
}
