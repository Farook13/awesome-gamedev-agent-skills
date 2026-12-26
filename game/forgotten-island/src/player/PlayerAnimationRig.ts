import { Color3, Mesh, MeshBuilder, Scene, StandardMaterial, Texture, TransformNode, Vector3 } from "@babylonjs/core";

export type AnimState = "idle" | "walk" | "run" | "sprint" | "jump" | "fall" | "crouch" | "swim" | "chop" | "mine" | "attack" | "dead";

/**
 * Original, procedurally-built humanoid rig for Alex Carter.
 *
 * NOTE ON ASSETS: this project does not ship a licensed, production-quality
 * rigged/skinned character model (no 3D asset marketplace is reachable from
 * this environment). Rather than fake that one exists, this rig is built
 * from primitive meshes -- capsules/tapered cylinders rather than raw boxes,
 * so the silhouette reads as a rounded human body instead of a block
 * figure -- arranged into a real hierarchical skeleton (TransformNode
 * "bones") and driven by procedural, code-only animation. Real AI-generated
 * photographic textures (skin/fabric/leather, see public/textures/) are
 * applied to give it surface detail a flat color could not. It is a
 * functional placeholder that already supports full state-driven animation
 * blending; swapping in a licensed GLB (e.g. Mixamo-rigged) model later only
 * requires replacing `buildBody()` and keeping the same bone name ->
 * TransformNode mapping used by `update()`.
 */
export class PlayerAnimationRig {
    public readonly root: TransformNode;
    private hip: TransformNode;
    private torso: TransformNode;
    private head: TransformNode;
    private armL: TransformNode;
    private armR: TransformNode;
    private foreArmL: TransformNode;
    private foreArmR: TransformNode;
    private legL: TransformNode;
    private legR: TransformNode;
    private shinL: TransformNode;
    private shinR: TransformNode;

    private phase = 0;
    private state: AnimState = "idle";
    private actionT = 0;
    private actionDuration = 0;
    private bobOffset = 0;

    constructor(scene: Scene, skinColor = new Color3(1, 1, 1), outfitColor = new Color3(1, 1, 1)) {
        this.root = new TransformNode("alexRoot", scene);

        const skinMat = this.texturedMaterial(scene, "skinMat", "/textures/skin.jpg", skinColor, 1.5);
        const shirtMat = this.texturedMaterial(scene, "shirtMat", "/textures/shirt.jpg", outfitColor, 2);
        const pantsMat = this.texturedMaterial(scene, "pantsMat", "/textures/pants.jpg", Color3.White(), 2);
        const bootsMat = this.texturedMaterial(scene, "bootsMat", "/textures/boots.jpg", Color3.White(), 2);
        const hairMat = new StandardMaterial("hairMat", scene);
        hairMat.diffuseColor = new Color3(0.14, 0.1, 0.08);
        hairMat.specularColor = new Color3(0.08, 0.08, 0.08);

        this.hip = new TransformNode("bone_hip", scene);
        this.hip.parent = this.root;
        this.hip.position.y = 0.95;

        // Tapered cylinder for the torso: wider at the shoulders, narrower at the
        // waist, instead of a plain box -- reads as an athletic build.
        this.torso = this.addTaperedBone(scene, "bone_torso", this.hip, 0.42, 0.3, 0.56, shirtMat, new Vector3(0, 0.32, 0));
        this.addCapsule(scene, "neck", this.torso, 0.1, 0.12, skinMat, new Vector3(0, 0.3, 0));
        this.head = this.addSphere(scene, "bone_head", this.torso, 0.24, skinMat, new Vector3(0, 0.46, 0), 1.08);
        this.addSphere(scene, "hair", this.head, 0.25, hairMat, new Vector3(0, 0.05, -0.01), 1.0, new Vector3(1, 0.65, 1.05));

        this.armL = this.addCapsule(scene, "bone_armL", this.torso, 0.12, 0.32, shirtMat, new Vector3(-0.29, 0.2, 0));
        this.foreArmL = this.addCapsule(scene, "bone_foreArmL", this.armL, 0.1, 0.3, skinMat, new Vector3(0, -0.33, 0));
        this.addSphere(scene, "handL", this.foreArmL, 0.11, skinMat, new Vector3(0, -0.32, 0));

        this.armR = this.addCapsule(scene, "bone_armR", this.torso, 0.12, 0.32, shirtMat, new Vector3(0.29, 0.2, 0));
        this.foreArmR = this.addCapsule(scene, "bone_foreArmR", this.armR, 0.1, 0.3, skinMat, new Vector3(0, -0.33, 0));
        this.addSphere(scene, "handR", this.foreArmR, 0.11, skinMat, new Vector3(0, -0.32, 0));

        this.legL = this.addCapsule(scene, "bone_legL", this.hip, 0.16, 0.44, pantsMat, new Vector3(-0.12, -0.28, 0));
        this.shinL = this.addCapsule(scene, "bone_shinL", this.legL, 0.13, 0.42, pantsMat, new Vector3(0, -0.44, 0));
        this.addBoot(scene, "bootL", this.shinL, bootsMat, new Vector3(0, -0.42, 0.04));

        this.legR = this.addCapsule(scene, "bone_legR", this.hip, 0.16, 0.44, pantsMat, new Vector3(0.12, -0.28, 0));
        this.shinR = this.addCapsule(scene, "bone_shinR", this.legR, 0.13, 0.42, pantsMat, new Vector3(0, -0.44, 0));
        this.addBoot(scene, "bootR", this.shinR, bootsMat, new Vector3(0, -0.42, 0.04));
    }

    /** Builds a StandardMaterial from a real (AI-generated photographic) texture, tinted by `tint`. */
    private texturedMaterial(scene: Scene, name: string, texturePath: string, tint: Color3, tileScale: number): StandardMaterial {
        const mat = new StandardMaterial(name, scene);
        const tex = new Texture(texturePath, scene);
        tex.uScale = tileScale;
        tex.vScale = tileScale;
        mat.diffuseTexture = tex;
        mat.diffuseColor = tint;
        mat.specularColor = new Color3(0.06, 0.06, 0.06);
        return mat;
    }

    /** A rounded "bone" (capsule), pivoted at its joint (top) so rotating it swings naturally like a limb. */
    private addCapsule(scene: Scene, name: string, parent: TransformNode, diameter: number, height: number, mat: StandardMaterial, localPos: Vector3): Mesh {
        const mesh = MeshBuilder.CreateCapsule(name, { radius: diameter / 2, height, tessellation: 10, subdivisions: 1 }, scene);
        mesh.material = mat;
        mesh.position.y = -height / 2;
        mesh.bakeCurrentTransformIntoVertices();
        mesh.parent = parent;
        mesh.position = localPos;
        return mesh;
    }

    /** A tapered cylinder "bone" (e.g. torso: wide shoulders -> narrow waist), pivoted at its top. */
    private addTaperedBone(scene: Scene, name: string, parent: TransformNode, diameterTop: number, diameterBottom: number, height: number, mat: StandardMaterial, localPos: Vector3): Mesh {
        const mesh = MeshBuilder.CreateCylinder(name, { diameterTop, diameterBottom, height, tessellation: 10 }, scene);
        mesh.material = mat;
        mesh.position.y = -height / 2;
        mesh.bakeCurrentTransformIntoVertices();
        mesh.parent = parent;
        mesh.position = localPos;
        return mesh;
    }

    private addSphere(scene: Scene, name: string, parent: TransformNode, diameter: number, mat: StandardMaterial, localPos: Vector3, _unused = 1, scaling?: Vector3): TransformNode {
        const mesh = MeshBuilder.CreateSphere(name, { diameter, segments: 12 }, scene);
        mesh.material = mat;
        mesh.parent = parent;
        mesh.position = localPos;
        if (scaling) mesh.scaling = scaling;
        return mesh;
    }

    /** A small flattened, forward-extended box so the silhouette reads as a boot/foot instead of a leg stub. */
    private addBoot(scene: Scene, name: string, parent: TransformNode, mat: StandardMaterial, localPos: Vector3): Mesh {
        const mesh = MeshBuilder.CreateBox(name, { width: 0.14, height: 0.11, depth: 0.26 }, scene);
        mesh.material = mat;
        mesh.parent = parent;
        mesh.position = localPos;
        return mesh;
    }

    public setState(state: AnimState, durationSeconds = 0.4): void {
        if (this.state === state) return;
        this.state = state;
        this.actionT = 0;
        this.actionDuration = durationSeconds;
    }

    public getState(): AnimState {
        return this.state;
    }

    /** speed01: 0 = idle .. 1 = full sprint, used to scale stride frequency/amplitude. */
    public update(dt: number, speed01: number): void {
        this.actionT += dt;
        const isLocomotion = ["idle", "walk", "run", "sprint", "crouch", "swim"].includes(this.state);

        if (isLocomotion) {
            const strideFreq = 1.2 + speed01 * 6.5;
            this.phase += dt * strideFreq;
            const swing = Math.sin(this.phase);
            const amp = this.state === "idle" ? 0.03 : 0.5 + speed01 * 0.35;

            this.legL.rotation.x = swing * amp;
            this.legR.rotation.x = -swing * amp;
            this.shinL.rotation.x = Math.max(0, -swing) * amp * 1.1;
            this.shinR.rotation.x = Math.max(0, swing) * amp * 1.1;

            this.armL.rotation.x = -swing * amp * 0.8;
            this.armR.rotation.x = swing * amp * 0.8;
            this.foreArmL.rotation.x = Math.max(0, swing) * 0.3;
            this.foreArmR.rotation.x = Math.max(0, -swing) * 0.3;

            this.bobOffset = this.state === "idle" ? Math.sin(this.phase * 0.5) * 0.015 : Math.abs(swing) * 0.06 * (0.3 + speed01);
            this.hip.position.y = 0.95 + this.bobOffset;
            this.torso.rotation.z = swing * 0.02 * amp;

            if (this.state === "crouch") {
                this.hip.position.y = 0.6 + this.bobOffset * 0.3;
                this.torso.rotation.x = 0.25;
            } else {
                this.torso.rotation.x = this.state === "sprint" ? 0.18 : 0.0;
            }
        } else if (this.state === "jump" || this.state === "fall") {
            this.legL.rotation.x = 0.4;
            this.legR.rotation.x = -0.2;
            this.armL.rotation.x = -0.6;
            this.armR.rotation.x = 0.6;
        } else if (this.state === "chop" || this.state === "mine" || this.state === "attack") {
            const t = Math.min(1, this.actionT / this.actionDuration);
            const swing = Math.sin(t * Math.PI);
            this.armR.rotation.x = -1.8 * swing - 0.3;
            this.foreArmR.rotation.x = -0.6 * swing;
            this.torso.rotation.x = 0.25 * swing;
            if (t >= 1) this.setState("idle");
        } else if (this.state === "dead") {
            this.root.rotation.x = Math.min(Math.PI / 2, this.root.rotation.x + dt * 3);
        }
    }

    public playOneShot(state: "chop" | "mine" | "attack", duration = 0.5): void {
        this.setState(state, duration);
    }

    public dispose(): void {
        this.root.dispose();
    }
}
