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

/**
 * Palm atlas: left half = trunk bark (opaque), right half = a feathered frond
 * on a transparent background. The vegetation shader discards texels with
 * alpha < 0.3, so the frond silhouette is cut out geometrically rather than
 * being a flat green rectangle.
 */
export function createPalmAtlasTexture(scene: Scene): Texture {
    const rand = new SeededRandom(77);
    const w = 512;
    const h = 512;
    const dt = new DynamicTexture("palmAtlas", { width: w, height: h }, scene, true);
    const ctx = dt.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, w, h);

    // --- Left half: bark ---
    const barkGrad = ctx.createLinearGradient(0, 0, h / 2, 0);
    barkGrad.addColorStop(0, "#6b5238");
    barkGrad.addColorStop(0.5, "#8a6c4a");
    barkGrad.addColorStop(1, "#5a452f");
    ctx.fillStyle = barkGrad;
    ctx.fillRect(0, 0, h / 2, h);
    for (let i = 0; i < 140; i++) {
        const y = rand.next() * h;
        ctx.strokeStyle = i % 3 === 0 ? "#4a3722" : "#a08059";
        ctx.globalAlpha = 0.35 + rand.next() * 0.4;
        ctx.lineWidth = 1 + rand.next() * 2.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(h * 0.15, y + (rand.next() - 0.5) * 12, h * 0.3, y + (rand.next() - 0.5) * 12, h / 2, y + (rand.next() - 0.5) * 20);
        ctx.stroke();
    }
    // Ring scars where old fronds fell.
    for (let i = 0; i < 9; i++) {
        const y = (i / 9) * h + rand.next() * 10;
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = "#3f2d1b";
        ctx.fillRect(0, y, h / 2, 2 + rand.next() * 3);
        ctx.fillStyle = "#b08e63";
        ctx.fillRect(0, y + 3, h / 2, 1.5);
    }
    ctx.globalAlpha = 1;

    // --- Right half: feathered frond on transparency ---
    const cx = w / 2 + w / 4;
    const top = 8;
    const bottom = h - 8;
    ctx.save();
    ctx.translate(cx, 0);
    // Rachis
    ctx.strokeStyle = "#6f7f3a";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(0, bottom);
    ctx.stroke();

    const leafletCount = 22;
    for (let i = 0; i < leafletCount; i++) {
        const t = i / (leafletCount - 1);
        const y = top + 10 + t * (bottom - top - 20);
        const length = 96 * (0.55 + Math.sin(Math.PI * t) * 0.75);
        const droop = 6 + t * 22;
        for (const side of [-1, 1]) {
            const shade = i % 3;
            const color = side < 0 ? (shade === 0 ? "#3c6b2b" : "#477b31") : shade === 0 ? "#356128" : "#4c8536";
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.quadraticCurveTo(side * length * 0.5, y - 8 + droop * 0.25, side * length, y - 2 + droop);
            ctx.quadraticCurveTo(side * length * 0.55, y + 7 + droop * 0.35, 0, y + 6);
            ctx.closePath();
            ctx.fill();
        }
    }
    // Tip blades
    ctx.strokeStyle = "#4c8536";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, bottom - 30);
    ctx.lineTo(0, bottom + 4);
    ctx.stroke();
    ctx.restore();

    dt.hasAlpha = true;
    dt.update(false);
    dt.wrapU = Texture.CLAMP_ADDRESSMODE;
    dt.wrapV = Texture.CLAMP_ADDRESSMODE;
    dt.anisotropicFilteringLevel = 4;
    return dt;
}

/** Weathered planks with visible grain and knots. */
export function createWoodPlankTexture(scene: Scene, seed = 91): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("woodPlankTex", scene, 512, (ctx, size) => {
        ctx.fillStyle = "#8b6a45";
        ctx.fillRect(0, 0, size, size);
        const planks = 6;
        for (let p = 0; p < planks; p++) {
            const y = (p / planks) * size;
            const shade = 0.82 + rand.next() * 0.32;
            ctx.fillStyle = `rgba(${Math.round(150 * shade)}, ${Math.round(115 * shade)}, ${Math.round(74 * shade)}, 1)`;
            ctx.fillRect(0, y + 2, size, size / planks - 4);
            // grain
            for (let g = 0; g < 26; g++) {
                ctx.strokeStyle = rand.next() > 0.5 ? "rgba(70,48,28,0.35)" : "rgba(196,156,108,0.25)";
                ctx.lineWidth = 0.8 + rand.next();
                ctx.beginPath();
                const gy = y + 4 + rand.next() * (size / planks - 8);
                ctx.moveTo(0, gy);
                ctx.bezierCurveTo(size * 0.3, gy + (rand.next() - 0.5) * 8, size * 0.6, gy + (rand.next() - 0.5) * 8, size, gy + (rand.next() - 0.5) * 6);
                ctx.stroke();
            }
            // knots
            if (rand.next() > 0.55) {
                const kx = rand.next() * size;
                const ky = y + size / planks / 2;
                ctx.strokeStyle = "rgba(60,40,22,0.6)";
                ctx.lineWidth = 1.5;
                for (let r = 2; r < 9; r += 2.5) {
                    ctx.beginPath();
                    ctx.ellipse(kx, ky, r * 2, r, 0, 0, Math.PI * 2);
                    ctx.stroke();
                }
            }
        }
    });
}

/** Palm-thatch / dry grass roofing for the lean-to. */
export function createThatchTexture(scene: Scene, seed = 93): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("thatchTex", scene, 512, (ctx, size) => {
        ctx.fillStyle = "#9d8351";
        ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < 2600; i++) {
            const x = rand.next() * size;
            const y = rand.next() * size;
            const len = 8 + rand.next() * 26;
            const angle = Math.PI / 2 + (rand.next() - 0.5) * 0.7;
            ctx.strokeStyle = ["#7d6739", "#b59a63", "#6b572f", "#cdb27a"][Math.floor(rand.next() * 4)];
            ctx.lineWidth = 0.8 + rand.next() * 1.8;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + Math.cos(angle) * 3, y + len);
            ctx.stroke();
        }
    });
}

/** Salt-bleached driftwood / dead palm logs. */
export function createDriftwoodTexture(scene: Scene, seed = 95): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("driftwoodTex", scene, 256, (ctx, size) => {
        ctx.fillStyle = "#9c8f7c";
        ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < 60; i++) {
            const y = rand.next() * size;
            ctx.strokeStyle = rand.next() > 0.5 ? "#7a6e5d" : "#b6ab98";
            ctx.lineWidth = 0.8 + rand.next() * 2;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(size, y + (rand.next() - 0.5) * 14);
            ctx.stroke();
        }
        speckle(ctx, size, rand, 300, ["#6b6153", "#c2b8a4"], [0.6, 2]);
    });
}

/** Warm terracotta for the clay pots and water jars around the camp. */
export function createClayTexture(scene: Scene, seed = 97): Texture {
    const rand = new SeededRandom(seed);
    return makeCanvasTexture("clayTex", scene, 256, (ctx, size) => {
        ctx.fillStyle = "#a5643c";
        ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 900, ["#8d5230", "#bd7c4f", "#7d472a"], [0.8, 3]);
        for (let i = 0; i < 12; i++) {
            const y = rand.next() * size;
            ctx.strokeStyle = "rgba(90,50,28,0.5)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(size, y + 2);
            ctx.stroke();
        }
    });
}
