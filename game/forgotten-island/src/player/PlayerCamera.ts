import { ArcRotateCamera, Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { CameraConfig } from "@/core/Config";

/**
 * Third-person orbit camera that follows the player with smooth damping,
 * collides with the environment (auto zooms in when something is between
 * camera and player), and can be pulled into a near-first-person mode by
 * dragging the zoom all the way in.
 */
export class PlayerCamera {
    public readonly camera: ArcRotateCamera;
    private target: TransformNode;

    constructor(scene: Scene, canvas: HTMLCanvasElement, target: TransformNode, collidables: () => any[]) {
        this.target = target;
        this.camera = new ArcRotateCamera(
            "playerCamera",
            -Math.PI / 2,
            Math.PI / 2.4,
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
        this.camera.minZ = 0.1;
        this.camera.fov = 0.9;
        this.camera.attachControl(canvas, true);
        // We drive rotation manually from InputManager so disable Babylon's own pointer handling conflicts.
        this.camera.inputs.removeByType("ArcRotateCameraPointersInput");
        this.camera.inputs.removeByType("ArcRotateCameraKeyboardMoveInput");
    }

    public applyLook(deltaX: number, deltaY: number): void {
        this.camera.alpha -= deltaX;
        this.camera.beta -= deltaY;
        this.camera.beta = Math.max(this.camera.lowerBetaLimit!, Math.min(this.camera.upperBetaLimit!, this.camera.beta));
    }

    public update(): void {
        const desired = this.target.position.add(new Vector3(0, 1.5, 0));
        this.camera.target = Vector3.Lerp(this.camera.target, desired, 0.35);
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
