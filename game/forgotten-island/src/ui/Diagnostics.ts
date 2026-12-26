import { AbstractEngine, AbstractMesh, ArcRotateCamera, Engine, Material, Scene, Vector3 } from "@babylonjs/core";

export interface DiagnosticsSnapshot {
    playerPosition: Vector3 | null;
    groundHeight: number;
}

/**
 * On-screen diagnostics for the "everything is brown / the world is missing"
 * class of bug.
 *
 * A blank-looking 3D view is almost always one of: a shader that failed to
 * compile (that mesh is simply skipped), materials that are still not ready,
 * or an exception thrown inside the render loop. None of those are visible
 * without DevTools, which is a terrible way to debug a game someone is
 * playing in a preview pane. So:
 *
 * - every Babylon effect-compile error, `window.onerror` and unhandled
 *   rejection is collected and shown in a red banner (and auto-opens the
 *   report panel);
 * - F3 toggles a live panel with WebGL version, render size, mesh counts,
 *   per-system readiness and the camera/player transforms.
 */
export class Diagnostics {
    private readonly banner: HTMLDivElement;
    private readonly panel: HTMLPreElement;
    private readonly messages: string[] = [];
    private visible = false;
    private lastReport = "";
    private frameDump: string[] = [];

    constructor(
        private readonly engine: AbstractEngine,
        private readonly scene: Scene,
        private readonly snapshot: () => DiagnosticsSnapshot
    ) {
        this.banner = document.createElement("div");
        this.banner.id = "diag-banner";
        this.banner.className = "hidden";
        document.body.appendChild(this.banner);

        this.panel = document.createElement("pre");
        this.panel.id = "diag-panel";
        this.panel.className = "hidden";
        document.body.appendChild(this.panel);

        window.addEventListener("keydown", (event) => {
            if (event.code === "F3") {
                event.preventDefault();
                this.toggle();
            }
            if (event.code === "F6") {
                event.preventDefault();
                void this.captureFrame();
            }
        });

        this.engine.onEffectErrorObservable.add((info) => {
            const lines = String(info.errors ?? "").split("\n").slice(0, 3).join(" ");
            this.report("shader", `${info.effect?.name ?? "effect"} failed to compile: ${lines}`);
        });

        window.addEventListener("error", (event) => this.report("error", event.message ?? "unknown error"));
        window.addEventListener("unhandledrejection", (event) => {
            const reason = (event as PromiseRejectionEvent).reason;
            this.report("promise", reason instanceof Error ? reason.message : String(reason));
        });

        window.setInterval(() => this.refresh(), 400);
        // Structural self-check: if almost nothing is being drawn, or a key
        // system's material never became ready, surface it without waiting for
        // the player to guess that F3 exists.
        window.setTimeout(() => this.selfCheck(), 5000);
    }

    /**
     * Reads the framebuffer back and prints it as an ASCII luminance map (F6).
     * When someone reports "the screen is a flat colour" from a machine I cannot
     * open DevTools on, this shows whether the frame really is flat, and whether
     * anything (HUD-free) is drawn at all.
     */
    public async captureFrame(): Promise<void> {
        if (!this.visible) this.toggle();
        const engine = this.engine as unknown as {
            readPixels?: (x: number, y: number, w: number, h: number, a?: boolean, flush?: boolean) => Promise<ArrayBufferView>;
        };
        if (!engine.readPixels) {
            this.report("frame", "readPixels is unavailable on this engine");
            return;
        }
        const w = this.engine.getRenderWidth();
        const h = this.engine.getRenderHeight();
        try {
            const buffer = (await engine.readPixels(0, 0, w, h, false, true)) as Uint8Array;
            const cols = 40;
            const rows = 16;
            const ramp = " .:-=+*#%@";
            const lines: string[] = [`frame dump ${w}x${h} (top row first, ${ramp.length}-step ramp)`];
            let darkest = 255;
            let brightest = 0;
            const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
            for (let row = 0; row < rows; row++) {
                let line = "";
                for (let col = 0; col < cols; col++) {
                    // readPixels is bottom-up; flip so row 0 is the top of the screen.
                    const x0 = Math.floor((col / cols) * w);
                    const x1 = Math.floor(((col + 1) / cols) * w);
                    const yTop = Math.floor(((rows - 1 - row) / rows) * h);
                    const y1 = Math.floor(((rows - row) / rows) * h);
                    let sum = 0;
                    let n = 0;
                    for (let y = yTop; y < y1; y += 3) {
                        for (let x = x0; x < x1; x += 3) {
                            const i = (y * w + x) * 4;
                            sum += 0.299 * buffer[i] + 0.587 * buffer[i + 1] + 0.114 * buffer[i + 2];
                            n++;
                        }
                    }
                    const lum = n ? sum / n : 0;
                    darkest = Math.min(darkest, lum);
                    brightest = Math.max(brightest, lum);
                    line += ramp[Math.min(ramp.length - 1, Math.max(0, Math.round((lum / 255) * (ramp.length - 1))))];
                }
                lines.push("  " + line);
            }
            const centre = (() => {
                const i = (Math.floor(h / 2) * w + Math.floor(w / 2)) * 4;
                return hex(buffer[i], buffer[i + 1], buffer[i + 2]);
            })();
            lines.push(`  luminance ${darkest.toFixed(0)}..${brightest.toFixed(0)} | centre pixel ${centre}`);
            this.frameDump = lines;
            this.lastReport = "";
            this.refresh();
        } catch (error) {
            this.report("frame", `readPixels failed: ${(error as Error).message}`);
        }
    }

    /** Flags the "the world is missing" cases that do not throw anywhere. */
    public selfCheck(): void {
        const active = this.scene.getActiveMeshes().length;
        const missing = ["islandTerrain", "skyDome", "ocean"].filter((name) => !this.scene.getMeshByName(name));
        if (missing.length) this.report("self-check", `missing meshes: ${missing.join(", ")}`);
        else if (active < 20) this.report("self-check", `only ${active} meshes are being drawn (expected hundreds)`);
        for (const name of ["islandTerrain", "skyDome", "ocean"]) {
            const mesh = this.scene.getMeshByName(name);
            const material = mesh?.material as Material | null;
            if (mesh && material && !material.isReady(mesh, false)) {
                this.report("self-check", `${name}: material "${material.name}" never became ready (shader compile failure?)`);
            }
        }
        const camera = this.scene.activeCamera as ArcRotateCamera | null;
        if (camera && (!Number.isFinite(camera.radius) || !Number.isFinite(camera.position.x))) {
            this.report("self-check", "camera transform is NaN");
        }
    }

    /** Called by the render loop when an exception is caught. */
    public reportError(error: unknown): void {
        this.report("loop", error instanceof Error ? `${error.message}` : String(error));
    }

    public toggle(): void {
        this.visible = !this.visible;
        this.panel.classList.toggle("hidden", !this.visible);
        if (this.visible) this.refresh();
    }

    private report(kind: string, message: string): void {
        const line = `[${kind}] ${message}`;
        this.messages.push(line);
        if (this.messages.length > 12) this.messages.shift();
        // eslint-disable-next-line no-console
        console.error("Forgotten Island:", line);
        this.banner.textContent = `${this.messages.length} problem(s) — press F3 for details`;
        this.banner.classList.remove("hidden");
        if (!this.visible) this.toggle();
        this.refresh();
    }

    private readiness(label: string, mesh: AbstractMesh | null): string {
        if (!mesh) return `${label.padEnd(11)} MISSING`;
        const material = mesh.material as Material | null;
        const ready = material ? material.isReady(mesh, false) : false;
        return `${label.padEnd(11)} enabled=${mesh.isEnabled()} visible=${mesh.isVisible} material=${material?.name ?? "none"} ready=${ready}`;
    }

    private refresh(): void {
        const camera = this.scene.activeCamera as ArcRotateCamera | null;
        const info = this.snapshot();
        const player = info.playerPosition;
        const lines: string[] = [];

        // webGLVersion / getGlInfo only exist on the concrete Engine (not AbstractEngine).
        const gl = this.engine instanceof Engine ? this.engine : null;
        lines.push(`WebGL        ${gl ? gl.webGLVersion : "?"} | ${gl ? gl.getGlInfo().renderer : "?"}`);
        lines.push(`render       ${this.engine.getRenderWidth()}x${this.engine.getRenderHeight()} | hardwareScale=${this.engine.getHardwareScalingLevel()}`);
        lines.push(`fps          ${this.engine.getFps().toFixed(0)}`);
        const active = this.scene.getActiveMeshes();
        let readyCount = 0;
        for (let i = 0; i < active.length; i++) if (active.data[i].isReady(true)) readyCount++;
        lines.push(`meshes       ${this.scene.meshes.length} total / ${active.length} active / ${readyCount} ready`);
        lines.push(`errors       ${this.messages.length}`);
        lines.push("");
        lines.push(this.readiness("terrain", this.scene.getMeshByName("islandTerrain")));
        lines.push(this.readiness("sky", this.scene.getMeshByName("skyDome")));
        lines.push(this.readiness("ocean", this.scene.getMeshByName("ocean")));
        lines.push(this.readiness("player", this.scene.getTransformNodeByName("alexRoot") as AbstractMesh | null));
        lines.push("");
        lines.push(
            camera
                ? `camera       pos=(${camera.position.x.toFixed(1)}, ${camera.position.y.toFixed(2)}, ${camera.position.z.toFixed(1)}) alpha=${camera.alpha.toFixed(2)} beta=${camera.beta.toFixed(2)} radius=${camera.radius.toFixed(2)}`
                : "camera       none"
        );
        lines.push(
            player
                ? `player       pos=(${player.x.toFixed(1)}, ${player.y.toFixed(2)}, ${player.z.toFixed(1)}) ground=${info.groundHeight.toFixed(2)} delta=${(player.y - info.groundHeight).toFixed(2)}`
                : "player       missing"
        );
        lines.push(`fog          density=${this.scene.fogDensity.toFixed(4)} color=${this.scene.fogColor.toHexString()}`);
        // Screen probes: what is actually in front of the camera. Only computed
        // while the panel is visible (picks are raycasts against ~500 meshes).
        if (this.visible) {
            lines.push("");
            const w = this.engine.getRenderWidth();
            const h = this.engine.getRenderHeight();
            const probes: Array<[string, number, number]> = [
                ["top-centre", 0.5, 0.2],
                ["left third", 0.3, 0.55],
                ["centre", 0.5, 0.55],
                ["right third", 0.72, 0.55],
                ["bottom", 0.5, 0.9],
            ];
            for (const [label, fx, fy] of probes) {
                const hit = this.scene.pick(fx * w, fy * h) as { pickedMesh?: AbstractMesh; pickedPoint?: Vector3 } | null;
                const mesh = hit?.pickedMesh;
                const distance = hit?.pickedPoint && camera ? Vector3.Distance(camera.position, hit.pickedPoint) : 0;
                lines.push(`probe ${label.padEnd(11)} ${mesh ? `${mesh.name}@${distance.toFixed(1)}m` : "nothing (sky/clear)"}`);
            }
            lines.push(`postFX       ${this.scene.postProcessesEnabled ? "on" : "off"} | activeCamera=${camera?.name ?? "none"}`);
        }
        if (this.frameDump.length) {
            lines.push("");
            lines.push(...this.frameDump);
        }
        if (this.messages.length) {
            lines.push("");
            lines.push("problems:");
            for (const message of this.messages) lines.push("  " + message);
        }

        const text = lines.join("\n");
        if (text !== this.lastReport) {
            this.lastReport = text;
            this.panel.textContent = text;
        }
    }
}
