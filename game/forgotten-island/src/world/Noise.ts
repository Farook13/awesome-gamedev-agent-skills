/**
 * Self-contained 2D value/fractal noise generator (no external dependency).
 * Deterministic from an integer seed so the island is reproducible.
 */
export class SeededRandom {
    private state: number;
    constructor(seed: number) {
        this.state = seed >>> 0 || 1;
    }
    public next(): number {
        // Mulberry32
        this.state |= 0;
        this.state = (this.state + 0x6d2b79f5) | 0;
        let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    public range(min: number, max: number): number {
        return min + this.next() * (max - min);
    }
}

export class ValueNoise2D {
    private perm: Uint8Array;

    constructor(seed: number) {
        const rand = new SeededRandom(seed);
        const p = new Uint8Array(256);
        for (let i = 0; i < 256; i++) p[i] = i;
        for (let i = 255; i > 0; i--) {
            const j = Math.floor(rand.next() * (i + 1));
            const tmp = p[i];
            p[i] = p[j];
            p[j] = tmp;
        }
        this.perm = new Uint8Array(512);
        for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    }

    private grad(hash: number, x: number, y: number): number {
        const h = hash & 7;
        const u = h < 4 ? x : y;
        const v = h < 4 ? y : x;
        return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    }

    private fade(t: number): number {
        return t * t * t * (t * (t * 6 - 15) + 10);
    }

    /** Classic Perlin-style noise in range roughly [-1, 1]. */
    public noise(x: number, y: number): number {
        const X = Math.floor(x) & 255;
        const Y = Math.floor(y) & 255;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);
        const u = this.fade(xf);
        const v = this.fade(yf);

        const aa = this.perm[this.perm[X] + Y];
        const ab = this.perm[this.perm[X] + Y + 1];
        const ba = this.perm[this.perm[X + 1] + Y];
        const bb = this.perm[this.perm[X + 1] + Y + 1];

        const x1 = lerp(this.grad(aa, xf, yf), this.grad(ba, xf - 1, yf), u);
        const x2 = lerp(this.grad(ab, xf, yf - 1), this.grad(bb, xf - 1, yf - 1), u);
        return lerp(x1, x2, v);
    }

    /** Fractal Brownian motion: layered octaves for natural-looking terrain. */
    public fbm(x: number, y: number, octaves: number, lacunarity = 2.0, gain = 0.5): number {
        let amplitude = 1;
        let frequency = 1;
        let sum = 0;
        let maxAmp = 0;
        for (let i = 0; i < octaves; i++) {
            sum += this.noise(x * frequency, y * frequency) * amplitude;
            maxAmp += amplitude;
            amplitude *= gain;
            frequency *= lacunarity;
        }
        return sum / maxAmp;
    }
}

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}
