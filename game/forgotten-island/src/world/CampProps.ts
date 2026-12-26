import {
    Color3,
    Mesh,
    MeshBuilder,
    PBRMaterial,
    Scene,
    StandardMaterial,
    Texture,
    TransformNode,
    Vector3,
} from "@babylonjs/core";
import {
    createClayTexture,
    createDriftwoodTexture,
    createThatchTexture,
    createWoodPlankTexture,
} from "./ProceduralTextures";

export interface CampMaterials {
    wood: PBRMaterial;
    thatch: PBRMaterial;
    driftwood: PBRMaterial;
    clay: PBRMaterial;
    cloth: PBRMaterial;
    rope: PBRMaterial;
    metal: PBRMaterial;
    charred: PBRMaterial;
}

const cache = new WeakMap<Scene, CampMaterials>();

function pbr(scene: Scene, name: string, albedo: Texture | null, color: Color3, roughness: number, metallic = 0): PBRMaterial {
    const mat = new PBRMaterial(name, scene);
    if (albedo) mat.albedoTexture = albedo;
    mat.albedoColor = color;
    mat.metallic = metallic;
    mat.roughness = roughness;
    mat.specularIntensity = metallic > 0.4 ? 0.8 : 0.15;
    mat.environmentIntensity = 0.4;
    return mat;
}

/** Shared PBR materials for every hand-built camp/the campfire prop. */
export function getCampMaterials(scene: Scene): CampMaterials {
    const existing = cache.get(scene);
    if (existing) return existing;

    const woodTex = createWoodPlankTexture(scene);
    woodTex.uScale = 1.5;
    woodTex.vScale = 1.5;

    const thatchTex = createThatchTexture(scene);
    thatchTex.uScale = 2;
    thatchTex.vScale = 2;

    const driftTex = createDriftwoodTexture(scene);
    driftTex.uScale = 2;
    driftTex.vScale = 2;

    const clayTex = createClayTexture(scene);

    const mats: CampMaterials = {
        wood: pbr(scene, "campWood", woodTex, new Color3(0.85, 0.78, 0.68), 0.88),
        thatch: pbr(scene, "campThatch", thatchTex, new Color3(0.92, 0.85, 0.7), 0.95),
        driftwood: pbr(scene, "campDriftwood", driftTex, new Color3(0.95, 0.92, 0.86), 0.9),
        clay: pbr(scene, "campClay", clayTex, new Color3(1, 0.95, 0.9), 0.72),
        cloth: pbr(scene, "campCloth", null, new Color3(0.46, 0.42, 0.34), 0.97),
        rope: pbr(scene, "campRope", null, new Color3(0.62, 0.53, 0.36), 0.95),
        metal: pbr(scene, "campMetal", null, new Color3(0.24, 0.24, 0.25), 0.55, 0.85),
        charred: pbr(scene, "campCharred", null, new Color3(0.09, 0.08, 0.07), 0.98),
    };
    cache.set(scene, mats);
    return mats;
}

/**
 * The thatched lean-to from the reference shot: two low front posts, two tall
 * back posts, a ridge pole, a slanted mat of overlapping palm thatch, lashed
 * cross-braces and a bedroll underneath.
 */
export function createLeanTo(scene: Scene, name = "leanTo", width = 3.4, depth = 3.0): TransformNode {
    const mats = getCampMaterials(scene);
    const root = new TransformNode(name, scene);
    const frontHeight = 1.15;
    const backHeight = 2.35;

    const post = (x: number, z: number, height: number, radius: number, mat: PBRMaterial) => {
        const mesh = MeshBuilder.CreateCylinder(`${name}_post`, { height, diameterTop: radius * 1.5, diameterBottom: radius * 2, tessellation: 8 }, scene);
        mesh.position.set(x, height / 2, z);
        mesh.material = mat;
        mesh.parent = root;
        mesh.receiveShadows = true;
        return mesh;
    };

    // Uprights
    for (const side of [-1, 1]) {
        post((side * width) / 2, depth / 2, frontHeight, 0.09, mats.wood);
        post((side * width) / 2, -depth / 2, backHeight, 0.09, mats.wood);
        // cross braces
        const brace = MeshBuilder.CreateCylinder(`${name}_brace`, { height: depth * 0.98, diameter: 0.07, tessellation: 6 }, scene);
        brace.rotation.x = Math.PI / 2;
        brace.position.set((side * width) / 2, frontHeight * 0.55, 0);
        brace.material = mats.rope;
        brace.parent = root;
    }

    // Ridge pole along the back and a lintel over the front
    const ridge = MeshBuilder.CreateCylinder(`${name}_ridge`, { height: width * 1.15, diameter: 0.12, tessellation: 8 }, scene);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, backHeight, -depth / 2);
    ridge.material = mats.wood;
    ridge.parent = root;

    const lintel = MeshBuilder.CreateCylinder(`${name}_lintel`, { height: width * 1.12, diameter: 0.1, tessellation: 8 }, scene);
    lintel.rotation.z = Math.PI / 2;
    lintel.position.set(0, frontHeight, depth / 2);
    lintel.material = mats.wood;
    lintel.parent = root;

    // Slanted thatch roof: overlapping layers give the roof real thickness.
    const runLength = Math.hypot(depth, backHeight - frontHeight);
    const angle = Math.atan2(backHeight - frontHeight, depth);
    const layers = 5;
    for (let i = 0; i < layers; i++) {
        const t = i / (layers - 1);
        const layer = MeshBuilder.CreateBox(
            `${name}_thatch${i}`,
            { width: width * 1.1, height: 0.07, depth: runLength / layers + 0.35 },
            scene
        );
        const z = depth / 2 - t * depth;
        const y = frontHeight + t * (backHeight - frontHeight) + 0.06 + i * 0.012;
        layer.position.set(0, y, z);
        layer.rotation.x = -angle;
        layer.material = mats.thatch;
        layer.parent = root;
        layer.receiveShadows = true;
        layer.checkCollisions = true;
    }

    // Loose frond fringe hanging off the front edge
    for (let i = 0; i < 7; i++) {
        const fringe = MeshBuilder.CreateBox(`${name}_fringe${i}`, { width: 0.42, height: 0.5, depth: 0.03 }, scene);
        fringe.position.set(-width / 2 + (i + 0.5) * (width / 7), frontHeight - 0.24, depth / 2 + 0.16);
        fringe.rotation.x = 0.18;
        fringe.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
        fringe.material = mats.thatch;
        fringe.parent = root;
    }

    // Bedroll inside, on a palm-frond mat
    const mat = MeshBuilder.CreateBox(`${name}_mat`, { width: width * 0.8, height: 0.06, depth: depth * 0.72 }, scene);
    mat.position.set(0, 0.05, -depth * 0.08);
    mat.material = mats.thatch;
    mat.parent = root;
    mat.receiveShadows = true;

    const bedroll = MeshBuilder.CreateCylinder(`${name}_bedroll`, { height: width * 0.62, diameter: 0.42, tessellation: 12 }, scene);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.18, -depth * 0.3);
    bedroll.material = mats.cloth;
    bedroll.parent = root;
    bedroll.receiveShadows = true;

    // A crate and a waterskin tucked under the shelter
    const crate = createCrate(scene, `${name}_crate`, 0.62);
    crate.position.set(width * 0.28, 0.31, -depth * 0.24);
    crate.parent = root;

    root.getChildMeshes().forEach((m) => {
        m.receiveShadows = true;
    });
    return root;
}

export function createCrate(scene: Scene, name: string, size = 1): Mesh {
    const mats = getCampMaterials(scene);
    const root = MeshBuilder.CreateBox(name, { width: size, height: size * 0.82, depth: size * 0.9 }, scene);
    root.material = mats.wood;
    root.receiveShadows = true;

    // Corner battens so the box does not read as a bare cube.
    const battenMat = mats.driftwood;
    const battens: Mesh[] = [];
    const w = size;
    const h = size * 0.82;
    const d = size * 0.9;
    const batten = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rotZ = 0) => {
        const b = MeshBuilder.CreateBox(`${name}_batten`, { width: sx, height: sy, depth: sz }, scene);
        b.position.set(x, y, z);
        b.rotation.z = rotZ;
        b.material = battenMat;
        battens.push(b);
    };
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            batten((sx * w) / 2, 0, (sz * d) / 2, 0.05, h, 0.05);
        }
    }
    batten(0, h / 2 - 0.02, d / 2, w, 0.05, 0.05);
    batten(0, -h / 2 + 0.02, d / 2, w, 0.05, 0.05);
    batten(0, h / 2 - 0.02, -d / 2, w, 0.05, 0.05);
    batten(0, -h / 2 + 0.02, -d / 2, w, 0.05, 0.05);

    const mergedBattens = Mesh.MergeMeshes(battens, true, true, undefined, false, false);
    if (mergedBattens) mergedBattens.parent = root;
    return root;
}

export function createBarrel(scene: Scene, name: string, scale = 1): TransformNode {
    const mats = getCampMaterials(scene);
    const root = new TransformNode(name, scene);
    const body = MeshBuilder.CreateCylinder(
        `${name}_body`,
        { height: 1.05 * scale, diameterTop: 0.68 * scale, diameterBottom: 0.66 * scale, tessellation: 16 },
        scene
    );
    body.position.y = (1.05 * scale) / 2;
    body.material = mats.wood;
    body.parent = root;
    body.receiveShadows = true;

    for (const y of [0.22, 0.52, 0.82]) {
        const hoop = MeshBuilder.CreateTorus(`${name}_hoop`, { diameter: 0.7 * scale, thickness: 0.045 * scale, tessellation: 18 }, scene);
        hoop.position.y = y * scale;
        hoop.material = mats.metal;
        hoop.parent = root;
    }
    return root;
}

export function createClayPot(scene: Scene, name: string, scale = 1): Mesh {
    const mats = getCampMaterials(scene);
    const pot = MeshBuilder.CreateSphere(`${name}`, { diameter: 0.7 * scale, segments: 12 }, scene);
    pot.scaling.y = 1.15;
    pot.position.y = 0.34 * scale;
    pot.material = mats.clay;
    pot.receiveShadows = true;
    const neck = MeshBuilder.CreateCylinder(`${name}_neck`, { height: 0.14 * scale, diameterTop: 0.26 * scale, diameterBottom: 0.34 * scale, tessellation: 12 }, scene);
    neck.position.y = 0.68 * scale;
    neck.material = mats.clay;
    neck.parent = pot;
    return pot;
}

export function createLogSeat(scene: Scene, name: string, length = 1.8, radius = 0.22): Mesh {
    const mats = getCampMaterials(scene);
    const log = MeshBuilder.CreateCylinder(name, { height: length, diameter: radius * 2, tessellation: 12 }, scene);
    log.rotation.z = Math.PI / 2;
    log.material = mats.driftwood;
    log.receiveShadows = true;
    return log;
}

/** Simple drying rack: two forks, a cross pole and a hanging cloth sheet. */
export function createDryingRack(scene: Scene, name: string): TransformNode {
    const mats = getCampMaterials(scene);
    const root = new TransformNode(name, scene);
    const span = 1.6;
    const height = 1.5;
    for (const side of [-1, 1]) {
        const leg = MeshBuilder.CreateCylinder(`${name}_leg`, { height, diameter: 0.075, tessellation: 6 }, scene);
        leg.position.set((side * span) / 2, height / 2, 0);
        leg.material = mats.driftwood;
        leg.parent = root;
        for (const z of [-0.003, 0.003]) {
            const fork = MeshBuilder.CreateCylinder(`${name}_fork`, { height: 0.5, diameter: 0.05, tessellation: 5 }, scene);
            fork.position.set((side * span) / 2, height - 0.1, z);
            fork.rotation.x = z > 0 ? 0.5 : -0.5;
            fork.material = mats.driftwood;
            fork.parent = root;
        }
    }
    const pole = MeshBuilder.CreateCylinder(`${name}_pole`, { height: span + 0.3, diameter: 0.06, tessellation: 6 }, scene);
    pole.rotation.z = Math.PI / 2;
    pole.position.y = height;
    pole.material = mats.driftwood;
    pole.parent = root;

    const sheet = MeshBuilder.CreateBox(`${name}_sheet`, { width: span * 0.75, height: 0.9, depth: 0.02 }, scene);
    sheet.position.set(0, height - 0.48, 0.01);
    sheet.material = mats.cloth;
    sheet.parent = root;

    return root;
}

/** A coil of rope and a couple of loose planks: set dressing for a lived-in camp. */
export function createRopeCoil(scene: Scene, name: string): Mesh {
    const mats = getCampMaterials(scene);
    const coil = MeshBuilder.CreateTorus(name, { diameter: 0.48, thickness: 0.09, tessellation: 20 }, scene);
    coil.rotation.x = Math.PI / 2.4;
    coil.position.y = 0.1;
    coil.material = mats.rope;
    coil.receiveShadows = true;
    return coil;
}

/** Standard-material helper for small emissive bits (fire stones, markers). */
export function createSimpleMaterial(scene: Scene, name: string, color: Color3, emissive?: Color3): StandardMaterial {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = color;
    if (emissive) mat.emissiveColor = emissive;
    mat.specularColor = new Color3(0.05, 0.05, 0.05);
    return mat;
}

export function placeOnGround(node: TransformNode | Mesh, x: number, z: number, y: number, rotY = 0): void {
    node.position.set(x, y, z);
    node.rotation.y = rotY;
}

/** Convenience re-export so callers can build ad-hoc props without another import. */
export function combine(parts: Mesh[], name: string): Mesh | null {
    const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, true);
    if (merged) merged.name = name;
    return merged;
}

export function vectorTo(node: TransformNode | Mesh, target: Vector3): void {
    node.position.copyFrom(target);
}
