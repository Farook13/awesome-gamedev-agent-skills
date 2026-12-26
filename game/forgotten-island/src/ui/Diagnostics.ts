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
            if (event.code !== "F3") return;
            event.preventDefault();
            this.toggle();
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
