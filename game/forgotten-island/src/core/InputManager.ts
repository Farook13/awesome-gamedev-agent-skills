/**
 * Centralizes desktop (keyboard/mouse) and mobile (virtual joystick/touch
 * buttons) input into one simple polling API so PlayerController never has
 * to know which platform it is running on.
 */
export class InputManager {
    public moveX = 0; // -1..1 (strafe)
    public moveY = 0; // -1..1 (forward/back)
    public lookDeltaX = 0;
    public lookDeltaY = 0;

    public sprintHeld = false;
    public crouchToggled = false;

    public jumpPressed = false;
    public interactPressed = false;
    public toolPressed = false;

    public isTouchDevice = false;

    private keys: Set<string> = new Set();
    private pointerLocked = false;
    private sensitivity = 1.0;
    private invertY = false;

    private joystickActive = false;
    private joystickOriginX = 0;
    private joystickOriginY = 0;

    private onToggleInventory: (() => void) | null = null;
    private onToggleBuild: () => void = () => {};
    private onToggleMap: () => void = () => {};
    private onToggleJournal: () => void = () => {};
    private onToggleCrafting: () => void = () => {};
    private onTogglePause: () => void = () => {};
    private onSelectHotbar: ((index: number) => void) | null = null;

    constructor(private canvas: HTMLCanvasElement) {
        this.isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;
        if (this.isTouchDevice) {
            document.body.classList.add("is-touch");
        }
        this.bindKeyboard();
        this.bindMouse();
        if (this.isTouchDevice) {
            this.bindTouch();
        }
    }

    public setCallbacks(cb: {
        inventory: () => void;
        build: () => void;
        map: () => void;
        journal: () => void;
        crafting: () => void;
        pause: () => void;
        hotbar?: (index: number) => void;
    }): void {
        if (cb.hotbar) this.onSelectHotbar = cb.hotbar;
        this.onToggleInventory = cb.inventory;
        this.onToggleBuild = cb.build;
        this.onToggleMap = cb.map;
        this.onToggleJournal = cb.journal;
        this.onToggleCrafting = cb.crafting;
        this.onTogglePause = cb.pause;
    }

    public setSensitivity(v: number): void {
        this.sensitivity = v;
    }

    public setInvertY(v: boolean): void {
        this.invertY = v;
    }

    private bindKeyboard(): void {
        window.addEventListener("keydown", (e) => {
            const tag = (e.target as HTMLElement)?.tagName;
            if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
            this.keys.add(e.code);
            if (e.code === "Space") {
                this.jumpPressed = true;
                e.preventDefault();
            }
            if (e.code === "KeyE") this.interactPressed = true;
            if (e.code === "KeyF") this.toolPressed = true;
            if (e.code === "KeyC") this.crouchToggled = !this.crouchToggled;
            if (e.code === "KeyI") this.onToggleInventory?.();
            if (e.code === "KeyB") this.onToggleBuild();
            if (e.code === "KeyM") this.onToggleMap();
            if (e.code === "KeyJ") this.onToggleJournal();
            // Crafting panel: K (and a button inside the inventory panel).
            if (e.code === "KeyK") this.onToggleCrafting();
            // 1-9 and 0 map onto the ten hotbar slots, like the reference HUD.
            if (e.code.startsWith("Digit")) {
                const digit = Number(e.code.slice(5));
                const index = digit === 0 ? 9 : digit - 1;
                if (index >= 0 && index <= 9) this.onSelectHotbar?.(index);
            }
            if (e.code === "Escape") this.onTogglePause();
        });
        window.addEventListener("keyup", (e) => {
            this.keys.delete(e.code);
        });
    }

    private bindMouse(): void {
        this.canvas.addEventListener("click", () => {
            if (!this.isTouchDevice && document.pointerLockElement !== this.canvas) {
                this.canvas.requestPointerLock?.();
            }
        });
        document.addEventListener("pointerlockchange", () => {
            this.pointerLocked = document.pointerLockElement === this.canvas;
        });
        window.addEventListener("mousemove", (e) => {
            if (!this.pointerLocked) return;
            this.lookDeltaX += e.movementX * 0.001 * this.sensitivity;
            this.lookDeltaY += (this.invertY ? -1 : 1) * e.movementY * 0.001 * this.sensitivity;
        });
    }

    private bindTouch(): void {
        const base = document.getElementById("joystick-base")!;
        const knob = document.getElementById("joystick-knob")!;
        const joystickZone = document.getElementById("joystick-zone")!;
        const cameraZone = document.getElementById("camera-zone")!;

        let joystickPointerId: number | null = null;
        joystickZone.addEventListener("touchstart", (e) => {
            const t = e.changedTouches[0];
            joystickPointerId = t.identifier;
            const rect = base.getBoundingClientRect();
            this.joystickOriginX = rect.left + rect.width / 2;
            this.joystickOriginY = rect.top + rect.height / 2;
            this.joystickActive = true;
            e.preventDefault();
        });
        joystickZone.addEventListener(
            "touchmove",
            (e) => {
                for (const t of Array.from(e.changedTouches)) {
                    if (t.identifier !== joystickPointerId) continue;
                    const dx = t.clientX - this.joystickOriginX;
                    const dy = t.clientY - this.joystickOriginY;
                    const maxDist = 45;
                    const dist = Math.min(maxDist, Math.hypot(dx, dy));
                    const angle = Math.atan2(dy, dx);
                    const kx = Math.cos(angle) * dist;
                    const ky = Math.sin(angle) * dist;
                    knob.style.transform = `translate(${kx - 25 + 25}px, ${ky - 25 + 25}px) translate(-50%,-50%)`;
                    knob.style.left = "50%";
                    knob.style.top = "50%";
                    knob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
                    this.moveX = kx / maxDist;
                    this.moveY = -ky / maxDist;
                }
                e.preventDefault();
            },
            { passive: false }
        );
        const resetJoystick = (e: TouchEvent) => {
            for (const t of Array.from(e.changedTouches)) {
                if (t.identifier !== joystickPointerId) continue;
                joystickPointerId = null;
                this.joystickActive = false;
                this.moveX = 0;
                this.moveY = 0;
                knob.style.transform = "translate(-50%, -50%)";
            }
        };
        joystickZone.addEventListener("touchend", resetJoystick);
        joystickZone.addEventListener("touchcancel", resetJoystick);

        let camPointerId: number | null = null;
        let lastCamX = 0;
        let lastCamY = 0;
        cameraZone.addEventListener("touchstart", (e) => {
            const t = e.changedTouches[0];
            camPointerId = t.identifier;
            lastCamX = t.clientX;
            lastCamY = t.clientY;
        });
        cameraZone.addEventListener(
            "touchmove",
            (e) => {
                for (const t of Array.from(e.changedTouches)) {
                    if (t.identifier !== camPointerId) continue;
                    const dx = t.clientX - lastCamX;
                    const dy = t.clientY - lastCamY;
                    lastCamX = t.clientX;
                    lastCamY = t.clientY;
                    this.lookDeltaX += dx * 0.0035 * this.sensitivity;
                    this.lookDeltaY += (this.invertY ? -1 : 1) * dy * 0.0035 * this.sensitivity;
                }
                e.preventDefault();
            },
            { passive: false }
        );
        cameraZone.addEventListener("touchend", (e) => {
            for (const t of Array.from(e.changedTouches)) {
                if (t.identifier === camPointerId) camPointerId = null;
            }
        });

        const bindHoldButton = (id: string, onDown: () => void, onUp?: () => void) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener("touchstart", (e) => {
                onDown();
                e.preventDefault();
            });
            if (onUp) {
                el.addEventListener("touchend", (e) => {
                    onUp();
                    e.preventDefault();
                });
            }
        };
        bindHoldButton("btn-mobile-jump", () => (this.jumpPressed = true));
        bindHoldButton(
            "btn-mobile-sprint",
            () => (this.sprintHeld = true),
            () => (this.sprintHeld = false)
        );
        bindHoldButton("btn-mobile-crouch", () => (this.crouchToggled = !this.crouchToggled));
        bindHoldButton("btn-mobile-interact", () => (this.interactPressed = true));
        bindHoldButton("btn-mobile-tool", () => (this.toolPressed = true));
        bindHoldButton("btn-mobile-inventory", () => this.onToggleInventory?.());
        bindHoldButton("btn-mobile-build", () => this.onToggleBuild());
        bindHoldButton("btn-mobile-map", () => this.onToggleMap());
        bindHoldButton("btn-mobile-craft", () => this.onToggleCrafting());
        bindHoldButton("btn-mobile-pause", () => this.onTogglePause());
    }

    /** Called once per frame after systems have consumed "pressed" style flags. */
    public lateUpdate(): void {
        this.jumpPressed = false;
        this.interactPressed = false;
        this.toolPressed = false;
        this.lookDeltaX = 0;
        this.lookDeltaY = 0;

        if (!this.isTouchDevice) {
            this.moveX = 0;
            this.moveY = 0;
            if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) this.moveY += 1;
            if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) this.moveY -= 1;
            if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) this.moveX += 1;
            if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) this.moveX -= 1;
            this.sprintHeld = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
        }
    }

    public isKeyDown(code: string): boolean {
        return this.keys.has(code);
    }
}
