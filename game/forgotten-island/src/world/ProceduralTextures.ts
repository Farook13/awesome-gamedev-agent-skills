import { DynamicTexture, Scene, Texture } from "@babylonjs/core";
import { SeededRandom } from "./Noise";

/**
 * Hand-rolled procedural PBR-ish diffuse textures generated at runtime on a
 * <canvas>. This avoids depending on unlicensed downloaded art while still
 * giving every terrain/vegetation material organic, non-repetitive looking
 * detail (speckle, grain and subtle colour variation at multiple scales).
 */
function speckle(ctx: CanvasRenderingContext2D, size: number, rand: SeededRandom, count: number, colors: string[], radiusRange: [number, number]) {
    for (let i = 0; i < count; i++) {
        const x = rand.next() * size;
        const y = rand.next() * size;
        const r = radiusRange[0] + rand.next() * (radiusRange[1] - radiusRange[0]);
        ctx.fillStyle = colors[Math.floor(rand.next() * colors.length)];
        ctx.globalAlpha = 0.25 + rand.next() * 0.5;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function makeCanvasTexture(
    name: string,
    scene: Scene,
    size: number,
    draw: (ctx: CanvasRenderingContext2D, size: number) => void
): Texture {
    const dt = new DynamicTexture(name, size, scene, true);
    const ctx = dt.getContext() as CanvasRenderingContext2D;
    draw(ctx, size);
    dt.update(false);
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    dt.anisotropicFilteringLevel = 4;
    return dt;
}

export function createSandTexture(scene: Scene, seed = 1): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("sandTex", scene, 512, (ctx, size) => {
        ctx.fillStyle = "#d8c08a";
        ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 2600, ["#c9ab74", "#e4d19f", "#cbb27e", "#b89a68"], [0.6, 2.2]);
        speckle(ctx, size, rand, 220, ["#8f7a52"], [1, 3]);
    });
}

export function createWetSandTexture(scene: Scene, seed = 2): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("wetSandTex", scene, 512, (ctx, size) => {
        ctx.fillStyle = "#a99162";
        ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 1800, ["#8f7a52", "#bda477", "#998259"], [0.6, 2.0]);
    });
}

export function createGrassTexture(scene: Scene, seed = 3): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("grassTex", scene, 512, (ctx, size) => {
        ctx.fillStyle = "#4c7a35";
        ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 3500, ["#598d3e", "#447030", "#6b9c4a", "#3d6629"], [0.8, 2.6]);
        speckle(ctx, size, rand, 300, ["#2f5420"], [1, 4]);
    });
}

export function createForestFloorTexture(scene: Scene, seed = 4): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("forestFloorTex", scene, 512, (ctx, size) => {
        ctx.fillStyle = "#3a5c28";
        ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 2600, ["#2e4a1f", "#4a6e34", "#5a4426", "#3f5c2a"], [0.8, 3]);
        speckle(ctx, size, rand, 500, ["#6b5531"], [1, 2.5]);
    });
}

export function createRockTexture(scene: Scene, seed = 5): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("rockTex", scene, 512, (ctx, size) => {
        ctx.fillStyle = "#7c7872";
        ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 3000, ["#6b6761", "#8d8980", "#59564f", "#9a958a"], [0.6, 2.8]);
        speckle(ctx, size, rand, 150, ["#403e3a"], [2, 5]);
    });
}

export function createPeakRockTexture(scene: Scene, seed = 6): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("peakRockTex", scene, 512, (ctx, size) => {
        ctx.fillStyle = "#8a8884";
        ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 2500, ["#9d9b97", "#716f6b", "#b0aea8"], [0.6, 2.2]);
        // Faint snow caps.
        speckle(ctx, size, rand, 800, ["#e7e6e2"], [0.8, 2.6]);
    });
}

export function createMudTexture(scene: Scene, seed = 7): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("mudTex", scene, 512, (ctx, size) => {
        ctx.fillStyle = "#4a3824";
        ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 2000, ["#3c2d1c", "#5a4530", "#2e2215"], [0.8, 3]);
    });
}

export function createBarkTexture(scene: Scene, seed = 8): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("barkTex", scene, 256, (ctx, size) => {
        ctx.fillStyle = "#5b4330";
        ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < 40; i++) {
            const x = rand.next() * size;
            ctx.strokeStyle = i % 2 === 0 ? "#3d2d1f" : "#6e533a";
            ctx.lineWidth = 1 + rand.next() * 2;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x + (rand.next() - 0.5) * 20, size);
            ctx.stroke();
        }
    });
}

export function createLeafTexture(scene: Scene, seed = 9, colorA = "#2f6e2a", colorB = "#3f8a37"): Texture {
    const rand = new SeededRandom(seed);
    const dt = new DynamicTexture("leafTex", 256, scene, true);
    const ctx = dt.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = colorA;
    ctx.fillRect(0, 0, 256, 256);
    speckle(ctx, 256, rand, 900, [colorB, "#275c22"], [1, 3]);
    dt.hasAlpha = false;
    dt.update(false);
    return dt;
}

/**
 * One atlas texture shared by a whole tree/bush mesh: left half = bark
 * pattern (used by trunk UVs), right half = leaf pattern (used by
 * canopy/frond UVs). Keeps the whole plant to a single material/draw call.
 */
export function createPlantAtlasTexture(scene: Scene, seed: number, leafColorA: string, leafColorB: string): Texture {
    const rand = new SeededRandom(seed);
    const size = 256;
    const dt = new DynamicTexture(`plantAtlas${seed}`, { width: size * 2, height: size }, scene, true);
    const ctx = dt.getContext() as CanvasRenderingContext2D;

    // Left half: bark
    ctx.fillStyle = "#5b4330";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 26; i++) {
        const x = rand.next() * size;
        ctx.strokeStyle = i % 2 === 0 ? "#3d2d1f" : "#6e533a";
        ctx.lineWidth = 1 + rand.next() * 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rand.next() - 0.5) * 24, size);
        ctx.stroke();
    }

    // Right half: leaf / frond, with alpha so blade silhouettes can be cut out.
    ctx.clearRect(size, 0, size, size);
    ctx.fillStyle = leafColorA;
    ctx.fillRect(size, 0, size, size);
    speckle(ctx, size, rand, 400, [leafColorB, "#1f4a1b"], [2, 6]);
    ctx.save();
    ctx.translate(size, 0);
    speckle(ctx, size, rand, 300, [leafColorB], [2, 5]);
    ctx.restore();

    dt.hasAlpha = false;
    dt.update(false);
    dt.wrapU = Texture.WRAP_ADDRESSMODE;
    dt.wrapV = Texture.WRAP_ADDRESSMODE;
    return dt;
}

/** Small round leaf-blob texture with real alpha, used for grass blades & bush foliage billboards. */
export function createFoliageAlphaTexture(scene: Scene, seed: number, color: string): Texture {
    const size = 128;
    const dt = new DynamicTexture(`foliageAlpha${seed}`, size, scene, true);
    const ctx = dt.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createLinearGradient(0, size, 0, 0);
    grad.addColorStop(0, color);
    grad.addColorStop(1, color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.82, size);
    ctx.lineTo(size * 0.18, size);
    ctx.closePath();
    ctx.fill();
    dt.hasAlpha = true;
    dt.update(false);
    return dt;
}

export function createWaterBumpTexture(scene: Scene, seed = 42): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("waterBumpTex", scene, 512, (ctx, size) => {
        // Neutral normal-map base (128,128,255) with soft ripples painted on top.
        ctx.fillStyle = "#8080ff";
        ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < 2000; i++) {
            const x = rand.next() * size;
            const y = rand.next() * size;
            const r = 2 + rand.next() * 10;
            const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
            grad.addColorStop(0, "rgba(170,170,255,0.5)");
            grad.addColorStop(1, "rgba(128,128,255,0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        }
    });
}
