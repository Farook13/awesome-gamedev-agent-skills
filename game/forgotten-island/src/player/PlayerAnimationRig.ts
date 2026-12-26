import { Color3, Mesh, MeshBuilder, PBRMaterial, Scene, Texture, TransformNode, Vector3 } from "@babylonjs/core";

export type AnimState =
    | "idle"
    | "walk"
    | "run"
    | "sprint"
    | "crouch"
    | "jump"
    | "fall"
    | "swim"
    | "chop"
    | "mine"
    | "attack"
    | "dead";

/**
 * Original, procedurally-built survivor rig.
 *
 * NOTE ON ASSETS: this project does not ship a licensed, production-quality
 * rigged/skinned character model. Rather than pretend one exists, this rig is
 * built from rounded primitives arranged into a real hierarchical skeleton
 * (TransformNode "bones") and animated entirely in code. It is shaped to read
 * as the reference character: an athletic woman with a dark hair bun, dark
 * sports top and shorts, bare arms and legs, and a wristband -- sunlit skin
 * using the photographic skin texture, PBR fabric for the clothing.
 *
 * Swapping in a licensed GLB later means replacing `buildBody()` and keeping
 * the same bone-name -> TransformNode mapping that `update()` drives.
 */
export class PlayerAnimationRig {
    public readonly root: TransformNode;

    private hip: TransformNode;
    private torso: TransformNode;
    private chest: TransformNode;
    private head: TransformNode;
    private armL: TransformNode;
    private armR: TransformNode;
    private foreArmL: TransformNode;
    private foreArmR: TransformNode;
    private legL: TransformNode;
    private legR: TransformNode;
    private shinL: TransformNode;
    private shinR: TransformNode;
    private footL: TransformNode;
    private footR: TransformNode;
    private hairBun: TransformNode;

    private phase = 0;
    private state: AnimState = "idle";
    private actionT = 0;
    private actionDuration = 0;
    private bobOffset = 0;
    private breath = 0;

    constructor(scene: Scene, skinTint = new Color3(1, 1, 1), outfitTint = new Color3(1, 1, 1)) {
        this.root = new TransformNode("alexRoot", scene);

        const skin = this.texturedPbr(scene, "skinMat", "/textures/skin.jpg", skinTint, 1.6, 0.62);
        const top = this.texturedPbr(scene, "shirtMat", "/textures/shirt.jpg", outfitTint.scale(0.55), 2.2, 0.86);
        const shorts = this.texturedPbr(scene, "pantsMat", "/textures/pants.jpg", outfitTint.scale(0.42), 2.0, 0.9);
        const shoes = this.texturedPbr(scene, "bootsMat", "/textures/boots.jpg", outfitTint.scale(0.32), 2.4, 0.75);

        const hair = new PBRMaterial("hairMat", scene);
        hair.albedoColor = new Color3(0.09, 0.065, 0.05);
        hair.metallic = 0;
        hair.roughness = 0.48;
        hair.specularIntensity = 0.5;

        const bandMat = new PBRMaterial("wristbandMat", scene);
        bandMat.albedoColor = new Color3(0.32, 0.26, 0.2);
        bandMat.metallic = 0;
        bandMat.roughness = 0.9;

        // --- Skeleton ---
        this.hip = new TransformNode("bone_hip", scene);
        this.hip.parent = this.root;
        this.hip.position.y = 0.93;

        // Pelvis / hips
        const pelvis = MeshBuilder.CreateSphere("pelvis", { diameterX: 0.34, diameterY: 0.26, diameterZ: 0.25, segments: 14 }, scene);
        pelvis.position.y = 0.02;
        pelvis.material = shorts;
        pelvis.parent = this.hip;
        pelvis.scaling.set(1, 1, 0.95);

        // Shorts hem
        const hemL = this.addCapsule(scene, "shortsL", this.hip, 0.2, 0.24, shorts, new Vector3(-0.09, -0.02, 0));
        hemL.scaling.x = 1.0;
        const hemR = this.addCapsule(scene, "shortsR", this.hip, 0.2, 0.24, shorts, new Vector3(0.09, -0.02, 0));
        hemR.scaling.x = 1.0;

        // Torso: waist -> ribcage -> shoulders
        this.torso = new TransformNode("bone_torso", scene);
        this.torso.parent = this.hip;
        this.torso.position.y = 0.06;

        const waist = this.addTapered(scene, "torsoWaist", this.torso, 0.29, 0.25, 0.3, top, new Vector3(0, 0, 0));
        waist.scaling.z = 0.78;
        const chest = this.addTapered(scene, "torsoChest", this.torso, 0.34, 0.29, 0.24, top, new Vector3(0, 0.3, 0));
        chest.scaling.z = 0.8;
        this.chest = chest;

        // Shoulder caps + straps
        for (const side of [-1, 1]) {
            const shoulder = MeshBuilder.CreateSphere(`shoulder${side}`, { diameter: 0.15, segments: 10 }, scene);
            shoulder.position.set(side * 0.185, 0.5, 0);
            shoulder.material = skin;
            shoulder.parent = this.torso;

            const strap = MeshBuilder.CreateBox(`strap${side}`, { width: 0.055, height: 0.24, depth: 0.02 }, scene);
            strap.position.set(side * 0.1, 0.46, 0.115);
            strap.rotation.z = side * 0.18;
            strap.material = top;
            strap.parent = this.torso;
        }

        const neck = this.addCapsule(scene, "neck", this.torso, 0.1, 0.1, skin, new Vector3(0, 0.5, 0));
        neck.scaling.set(1, 1, 0.9);

        // Head + hair
        this.head = new TransformNode("bone_head", scene);
        this.head.parent = this.torso;
        this.head.position.y = 0.56;

        const skull = MeshBuilder.CreateSphere("head", { diameterX: 0.19, diameterY: 0.235, diameterZ: 0.215, segments: 16 }, scene);
        skull.position.y = 0.11;
        skull.material = skin;
        skull.parent = this.head;

        const jaw = MeshBuilder.CreateSphere("jaw", { diameterX: 0.15, diameterY: 0.13, diameterZ: 0.16, segments: 12 }, scene);
        jaw.position.set(0, 0.035, 0.035);
        jaw.material = skin;
        jaw.parent = this.head;

        const nose = MeshBuilder.CreateSphere("nose", { diameter: 0.045, segments: 8 }, scene);
        nose.position.set(0, 0.095, 0.105);
        nose.scaling.set(0.8, 1.1, 1.3);
        nose.material = skin;
        nose.parent = this.head;

        // Hair: cap pulled back off the forehead + a bun tied high at the back.
        const hairCap = MeshBuilder.CreateSphere("hairCap", { diameterX: 0.215, diameterY: 0.245, diameterZ: 0.235, segments: 16 }, scene);
        hairCap.position.set(0, 0.13, -0.022);
        hairCap.scaling.set(1, 1, 1);
        hairCap.material = hair;
        hairCap.parent = this.head;

        const fringe = MeshBuilder.CreateSphere("hairFringe", { diameterX: 0.2, diameterY: 0.1, diameterZ: 0.16, segments: 12 }, scene);
        fringe.position.set(0, 0.2, 0.035);
        fringe.material = hair;
        fringe.parent = this.head;

        this.hairBun = new TransformNode("bone_hairBun", scene);
        this.hairBun.parent = this.head;
        this.hairBun.position.set(0, 0.185, -0.12);

        const bun = MeshBuilder.CreateSphere("bun", { diameter: 0.15, segments: 12 }, scene);
        bun.scaling.set(1, 0.92, 1);
        bun.material = hair;
        bun.parent = this.hairBun;

        const bunWrap = MeshBuilder.CreateTorus("bunWrap", { diameter: 0.135, thickness: 0.022, tessellation: 14 }, scene);
        bunWrap.rotation.x = Math.PI / 2.2;
        bunWrap.material = bandMat;
        bunWrap.parent = this.hairBun;

        // --- Arms (bare skin, tank top straps stop at the shoulder) ---
        this.armL = new TransformNode("bone_armL", scene);
        this.armL.parent = this.torso;
        this.armL.position.set(-0.195, 0.48, 0);
        const upperL = this.addCapsule(scene, "upperArmL", this.armL, 0.105, 0.3, skin, new Vector3(0, 0, 0));
        upperL.scaling.set(1, 1, 0.92);

        this.foreArmL = new TransformNode("bone_foreArmL", scene);
        this.foreArmL.parent = this.armL;
        this.foreArmL.position.y = -0.3;
        const lowerL = this.addCapsule(scene, "foreArmL", this.foreArmL, 0.088, 0.27, skin, new Vector3(0, 0, 0));
        lowerL.scaling.set(1, 1, 0.9);
        const handL = MeshBuilder.CreateSphere("handL", { diameter: 0.095, segments: 10 }, scene);
        handL.scaling.set(0.8, 1.15, 0.95);
        handL.material = skin;
        handL.parent = this.foreArmL;
        handL.position.y = -0.3;

        const wristband = MeshBuilder.CreateTorus("wristband", { diameter: 0.11, thickness: 0.018, tessellation: 12 }, scene);
        wristband.rotation.x = Math.PI / 2;
        wristband.material = bandMat;
        wristband.parent = this.foreArmL;
        wristband.position.y = -0.24;

        this.armR = new TransformNode("bone_armR", scene);
        this.armR.parent = this.torso;
        this.armR.position.set(0.195, 0.48, 0);
        const upperR = this.addCapsule(scene, "upperArmR", this.armR, 0.105, 0.3, skin, new Vector3(0, 0, 0));
        upperR.scaling.set(1, 1, 0.92);

        this.foreArmR = new TransformNode("bone_foreArmR", scene);
        this.foreArmR.parent = this.armR;
        this.foreArmR.position.y = -0.3;
        const lowerR = this.addCapsule(scene, "foreArmR", this.foreArmR, 0.088, 0.27, skin, new Vector3(0, 0, 0));
        lowerR.scaling.set(1, 1, 0.9);
        const handR = MeshBuilder.CreateSphere("handR", { diameter: 0.095, segments: 10 }, scene);
        handR.scaling.set(0.8, 1.15, 0.95);
        handR.material = skin;
        handR.parent = this.foreArmR;
        handR.position.y = -0.3;

        // --- Legs (bare, shorts end mid-thigh) ---
        this.legL = new TransformNode("bone_legL", scene);
        this.legL.parent = this.hip;
        this.legL.position.set(-0.105, -0.08, 0);
        const thighL = this.addCapsule(scene, "thighL", this.legL, 0.155, 0.42, skin, new Vector3(0, 0, 0));
        thighL.scaling.set(1, 1, 0.95);

        this.shinL = new TransformNode("bone_shinL", scene);
        this.shinL.parent = this.legL;
        this.shinL.position.y = -0.42;
        const calfL = this.addCapsule(scene, "shinL", this.shinL, 0.115, 0.42, skin, new Vector3(0, 0, 0));
        calfL.scaling.set(1, 1, 0.95);

        this.footL = new TransformNode("bone_footL", scene);
        this.footL.parent = this.shinL;
        this.footL.position.y = -0.42;
        const shoeL = MeshBuilder.CreateBox("shoeL", { width: 0.115, height: 0.08, depth: 0.26 }, scene);
        shoeL.position.set(0, -0.02, 0.05);
        shoeL.material = shoes;
        shoeL.parent = this.footL;

        this.legR = new TransformNode("bone_legR", scene);
        this.legR.parent = this.hip;
        this.legR.position.set(0.105, -0.08, 0);
        const thighR = this.addCapsule(scene, "thighR", this.legR, 0.155, 0.42, skin, new Vector3(0, 0, 0));
        thighR.scaling.set(1, 1, 0.95);

        this.shinR = new TransformNode("bone_shinR", scene);
        this.shinR.parent = this.legR;
        this.shinR.position.y = -0.42;
        const calfR = this.addCapsule(scene, "shinR", this.shinR, 0.115, 0.42, skin, new Vector3(0, 0, 0));
        calfR.scaling.set(1, 1, 0.95);

        this.footR = new TransformNode("bone_footR", scene);
        this.footR.parent = this.shinR;
        this.footR.position.y = -0.42;
        const shoeR = MeshBuilder.CreateBox("shoeR", { width: 0.115, height: 0.08, depth: 0.26 }, scene);
        shoeR.position.set(0, -0.02, 0.05);
        shoeR.material = shoes;
        shoeR.parent = this.footR;

        this.root.getChildMeshes().forEach((mesh) => {
            mesh.receiveShadows = true;
        });
    }

    private texturedPbr(scene: Scene, name: string, texturePath: string, tint: Color3, tileScale: number, roughness: number): PBRMaterial {
        const mat = new PBRMaterial(name, scene);
        const tex = new Texture(texturePath, scene);
        tex.uScale = tileScale;
        tex.vScale = tileScale;
        mat.albedoTexture = tex;
        mat.albedoColor = tint;
        mat.metallic = 0;
        mat.roughness = roughness;
        mat.specularIntensity = 0.2;
        mat.environmentIntensity = 0.45;
        return mat;
    }

    /** Rounded "bone" pivoted at its joint (top) so rotation swings it like a limb. */
    private addCapsule(scene: Scene, name: string, parent: TransformNode, diameter: number, height: number, mat: PBRMaterial, localPos: Vector3): Mesh {
        const mesh = MeshBuilder.CreateCapsule(name, { radius: diameter / 2, height, tessellation: 12, subdivisions: 1 }, scene);
        mesh.material = mat;
        mesh.position.y = -height / 2;
        mesh.bakeCurrentTransformIntoVertices();
        mesh.parent = parent;
        mesh.position = localPos;
        return mesh;
    }

    /** Tapered cylinder bone pivoted at its bottom (waist) so leans rotate naturally. */
    private addTapered(scene: Scene, name: string, parent: TransformNode, diameterTop: number, diameterBottom: number, height: number, mat: PBRMaterial, localPos: Vector3): Mesh {
        const mesh = MeshBuilder.CreateCylinder(name, { diameterTop, diameterBottom, height, tessellation: 14 }, scene);
        mesh.material = mat;
        mesh.position.y = height / 2;
        mesh.bakeCurrentTransformIntoVertices();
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

    /** speed01: 0 = idle .. 1 = full sprint, scaling stride frequency and amplitude. */
    public update(dt: number, speed01: number): void {
        this.actionT += dt;
        this.breath += dt;
        const isLocomotion = ["idle", "walk", "run", "sprint", "crouch", "swim"].includes(this.state);

        if (isLocomotion) {
            const moving = this.state !== "idle";
            const strideFreq = moving ? 2.2 + speed01 * 6.4 : 0.9;
            this.phase += dt * strideFreq;
            const swing = Math.sin(this.phase);
            const amp = moving ? 0.52 + speed01 * 0.45 : 0.02;

            this.legL.rotation.x = swing * amp;
            this.legR.rotation.x = -swing * amp;
            // Knees only bend forward, strongest as the leg travels rearward.
            this.shinL.rotation.x = Math.max(0, -swing) * amp * 1.25;
            this.shinR.rotation.x = Math.max(0, swing) * amp * 1.25;
            this.footL.rotation.x = -this.shinL.rotation.x * 0.35 + swing * 0.08;
            this.footR.rotation.x = -this.shinR.rotation.x * 0.35 - swing * 0.08;

            this.armL.rotation.x = -swing * amp * 0.85;
            this.armR.rotation.x = swing * amp * 0.85;
            this.armL.rotation.z = -0.08 - Math.abs(swing) * 0.03;
            this.armR.rotation.z = 0.08 + Math.abs(swing) * 0.03;
            this.foreArmL.rotation.x = -0.18 - Math.max(0, swing) * amp * 0.7;
            this.foreArmR.rotation.x = -0.18 - Math.max(0, -swing) * amp * 0.7;

            // Weight shift + vertical bob: hip drops on the planted foot.
            this.bobOffset = moving
                ? -Math.abs(Math.cos(this.phase)) * 0.05 * (0.35 + speed01) + 0.02
                : Math.sin(this.breath * 1.6) * 0.008;
            this.hip.position.y = 0.93 + this.bobOffset;
            this.hip.rotation.z = moving ? Math.sin(this.phase) * 0.03 : Math.sin(this.breath * 0.9) * 0.005;
            this.hip.rotation.y = moving ? Math.sin(this.phase) * 0.07 : 0;

            // Torso lean + counter-rotation, subtle breathing when idle.
            const lean = this.state === "sprint" ? 0.24 : this.state === "run" ? 0.12 : 0.03;
            this.torso.rotation.x = lean;
            this.torso.rotation.y = moving ? -Math.sin(this.phase) * 0.09 : Math.sin(this.breath * 0.7) * 0.02;
            this.chest.scaling.z = 0.8 + (moving ? 0 : Math.sin(this.breath * 1.6) * 0.012);

            // Idle: look around slowly; moving: head stabilises against the bob.
            this.head.rotation.y = moving ? Math.sin(this.phase * 0.5) * 0.05 : Math.sin(this.breath * 0.45) * 0.16;
            this.head.rotation.x = moving ? -lean * 0.5 : Math.sin(this.breath * 0.6) * 0.03;
            this.hairBun.rotation.z = Math.sin(this.phase * 1.1 + 0.4) * (moving ? 0.09 : 0.015);

            if (this.state === "crouch") {
                this.hip.position.y = 0.6 + this.bobOffset * 0.4;
                this.torso.rotation.x = 0.3;
                this.legL.rotation.x = 0.55 + swing * 0.25;
                this.legR.rotation.x = 0.55 - swing * 0.25;
                this.shinL.rotation.x = 1.15;
                this.shinR.rotation.x = 1.15;
                this.footL.rotation.x = -0.35;
                this.footR.rotation.x = -0.35;
            }
            if (this.state === "swim") {
                this.hip.position.y = 0.86 + Math.sin(this.phase * 2) * 0.04;
                this.torso.rotation.x = 0.55;
                this.armL.rotation.x = -1.6 + swing * 0.8;
                this.armR.rotation.x = -1.6 - swing * 0.8;
                this.legL.rotation.x = swing * 0.35;
                this.legR.rotation.x = -swing * 0.35;
            }
        } else if (this.state === "jump" || this.state === "fall") {
            const tuck = this.state === "jump" ? 0.55 : 0.25;
            this.legL.rotation.x = tuck;
            this.legR.rotation.x = -tuck * 0.6;
            this.shinL.rotation.x = 0.9;
            this.shinR.rotation.x = 0.25;
            this.armL.rotation.x = -1.0;
            this.armR.rotation.x = -1.0;
            this.armL.rotation.z = -0.45;
            this.armR.rotation.z = 0.45;
            this.torso.rotation.x = 0.12;
            this.hip.position.y = 0.95;
        } else if (this.state === "chop" || this.state === "mine" || this.state === "attack") {
            const t = Math.min(1, this.actionT / this.actionDuration);
            const swing = Math.sin(t * Math.PI);
            this.armR.rotation.x = -2.0 * swing - 0.2;
            this.armR.rotation.z = 0.15 * swing;
            this.foreArmR.rotation.x = -0.7 * swing;
            this.armL.rotation.x = 0.35 * swing;
            this.torso.rotation.x = 0.3 * swing;
            this.torso.rotation.y = -0.25 * swing;
            this.hip.rotation.y = 0.12 * swing;
            this.head.rotation.x = 0.12 * swing;
            if (t >= 1) this.setState("idle");
        } else if (this.state === "dead") {
            this.root.rotation.x = Math.min(Math.PI / 2, this.root.rotation.x + dt * 3);
            this.armL.rotation.z = -0.6;
            this.armR.rotation.z = 0.6;
        }
    }

    public playOneShot(state: "chop" | "mine" | "attack", duration = 0.5): void {
        this.setState(state, duration);
    }

    public dispose(): void {
        this.root.dispose();
    }
}
