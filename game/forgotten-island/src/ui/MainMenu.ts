export class MainMenuUI {
    private panel = document.getElementById("main-menu")!;

    constructor(opts: { onNewGame: () => void; onContinue: () => void; onSettings: () => void; onCredits: () => void; hasSave: boolean }) {
        document.getElementById("btn-new-game")!.addEventListener("click", opts.onNewGame);
        const continueBtn = document.getElementById("btn-continue") as HTMLButtonElement;
        continueBtn.disabled = !opts.hasSave;
        continueBtn.addEventListener("click", opts.onContinue);
        document.getElementById("btn-settings")!.addEventListener("click", opts.onSettings);
        document.getElementById("btn-credits")!.addEventListener("click", opts.onCredits);
    }

    public show(): void {
        this.panel.classList.remove("hidden");
    }
    public hide(): void {
        this.panel.classList.add("hidden");
    }

    public setContinueEnabled(enabled: boolean): void {
        (document.getElementById("btn-continue") as HTMLButtonElement).disabled = !enabled;
    }
}

export class CreditsUI {
    private panel = document.getElementById("credits-panel")!;
    constructor() {
        document.getElementById("btn-credits-close")!.addEventListener("click", () => this.hide());
    }
    public show(): void {
        this.panel.classList.remove("hidden");
    }
    public hide(): void {
        this.panel.classList.add("hidden");
    }
}

export class PauseMenuUI {
    private panel = document.getElementById("pause-menu")!;
    constructor(opts: { onResume: () => void; onSave: () => void; onSettings: () => void; onQuit: () => void }) {
        document.getElementById("btn-resume")!.addEventListener("click", opts.onResume);
        document.getElementById("btn-save")!.addEventListener("click", opts.onSave);
        document.getElementById("btn-pause-settings")!.addEventListener("click", opts.onSettings);
        document.getElementById("btn-quit-menu")!.addEventListener("click", opts.onQuit);
    }
    public show(): void {
        this.panel.classList.remove("hidden");
    }
    public hide(): void {
        this.panel.classList.add("hidden");
    }
    public isOpen(): boolean {
        return !this.panel.classList.contains("hidden");
    }
}

export class DeathScreenUI {
    private panel = document.getElementById("death-screen")!;
    private causeEl = document.getElementById("death-cause")!;
    constructor(opts: { onRespawn: () => void; onQuit: () => void }) {
        document.getElementById("btn-respawn")!.addEventListener("click", opts.onRespawn);
        document.getElementById("btn-death-menu")!.addEventListener("click", opts.onQuit);
    }
    public show(cause: string): void {
        this.causeEl.textContent = `You succumbed to ${cause}.`;
        this.panel.classList.remove("hidden");
    }
    public hide(): void {
        this.panel.classList.add("hidden");
    }
}

export class SettingsUI {
    private panel = document.getElementById("settings-panel")!;
    constructor(opts: {
        onMasterVolume: (v: number) => void;
        onMusicVolume: (v: number) => void;
        onSfxVolume: (v: number) => void;
        onSensitivity: (v: number) => void;
        onQuality: (q: "low" | "medium" | "high") => void;
        onInvertY: (v: boolean) => void;
        onClose: () => void;
    }) {
        document.getElementById("btn-settings-close")!.addEventListener("click", () => {
            this.hide();
            opts.onClose();
        });
        const bind = (id: string, cb: (v: number) => void) => {
            const el = document.getElementById(id) as HTMLInputElement;
            el.addEventListener("input", () => cb(Number(el.value)));
        };
        bind("set-master-vol", (v) => opts.onMasterVolume(v / 100));
        bind("set-music-vol", (v) => opts.onMusicVolume(v / 100));
        bind("set-sfx-vol", (v) => opts.onSfxVolume(v / 100));
        bind("set-sensitivity", (v) => opts.onSensitivity(v / 100));
        (document.getElementById("set-quality") as HTMLSelectElement).addEventListener("change", (e) => {
            opts.onQuality((e.target as HTMLSelectElement).value as "low" | "medium" | "high");
        });
        (document.getElementById("set-invert-y") as HTMLInputElement).addEventListener("change", (e) => {
            opts.onInvertY((e.target as HTMLInputElement).checked);
        });
    }
    public show(): void {
        this.panel.classList.remove("hidden");
    }
    public hide(): void {
        this.panel.classList.add("hidden");
    }
}
