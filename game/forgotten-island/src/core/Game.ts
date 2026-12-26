import { Vector3 } from "@babylonjs/core";
import { SceneManager } from "./SceneManager";
import { InputManager } from "./InputManager";
import { GameState, GameStateName } from "./GameState";
import { gameEvents } from "./EventBus";
import { CameraConfig, SaveConfig } from "./Config";

import { PlayerCamera } from "@/player/PlayerCamera";
import { PlayerController } from "@/player/PlayerController";

import { SurvivalManager } from "@/survival/SurvivalManager";
import { InventoryManager } from "@/inventory/InventoryManager";
import { getItem } from "@/inventory/ItemDatabase";
import { CraftingManager } from "@/crafting/CraftingManager";
import { BuildingManager } from "@/building/BuildingManager";
import { Campfire } from "@/world/Campfire";
import { InteractionSystem } from "@/world/InteractionSystem";
import { ResourceNodeSystem } from "@/world/ResourceNodeSystem";
import { WaterCollectionSystem } from "@/world/WaterCollectionSystem";
import { BeachCamp } from "@/world/BeachCamp";
import { applyCinematicLook } from "@/world/PostFX";
import { Biome } from "@/world/IslandHeightmap";
import { AudioManager } from "@/audio/AudioManager";
import { MissionManager } from "@/story/MissionManager";
import { SaveManager } from "@/save/SaveManager";

import { LoadingScreenUI } from "@/ui/LoadingScreen";
import { ToastUI } from "@/ui/ToastUI";
import { GameHUD } from "@/ui/GameHUD";
import { InventoryUI } from "@/ui/InventoryUI";
import { CraftingUI } from "@/ui/CraftingUI";
import { Diagnostics } from "@/ui/Diagnostics";
import type { DefaultRenderingPipeline } from "@babylonjs/core";
import { BuildingUI } from "@/ui/BuildingUI";
import { MapUI } from "@/ui/MapUI";
import { JournalUI } from "@/ui/JournalUI";
import { MainMenuUI, CreditsUI, PauseMenuUI, DeathScreenUI, SettingsUI } from "@/ui/MainMenu";
import { Mesh, MeshBuilder, StandardMaterial, Color3, TransformNode } from "@babylonjs/core";

// Ten hotbar slots, keyed 1-9 and 0 like the reference HUD.
const HOTBAR_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * Top-level orchestrator: owns every gameplay system, the update loop, UI
 * wiring, and the Boot -> MainMenu -> Playing/Paused/Dead state machine.
 */
export class Game {
    private sceneManager!: SceneManager;
    private input!: InputManager;
    private playerCamera!: PlayerCamera;
    private player!: PlayerController;

    private survival = new SurvivalManager();
    private inventory = new InventoryManager();
    private crafting = new CraftingManager(this.inventory);
    private audio = new AudioManager();
    private interaction = new InteractionSystem();
    private saveManager = new SaveManager();
    private state = new GameState();

    private buildingManager!: BuildingManager;
    private resourceNodes!: ResourceNodeSystem;
    private missions!: MissionManager;
    private beachCamp!: BeachCamp;
    private spawnPoint!: Vector3;
    private exploreMeters = 0;
    private campfires: Campfire[] = [];
    private craftedFlags = new Set<string>();
    private anyBuildingPlaced = false;

    private loadingScreen = new LoadingScreenUI();
    private toastUI = new ToastUI();
    private hud!: GameHUD;
    private inventoryUI!: InventoryUI;
    private craftingUI!: CraftingUI;
    private diagnostics!: Diagnostics;
    /** Kept so F4 can bisect post-processing problems at runtime. */
    private cinematicPipeline?: DefaultRenderingPipeline;
    private postFxMode = 0;
    private buildingUI!: BuildingUI;
    private mapUI!: MapUI;
    private journalUI!: JournalUI;
    private mainMenu!: MainMenuUI;
    private credits = new CreditsUI();
    private pauseMenu!: PauseMenuUI;
    private deathScreen!: DeathScreenUI;
    private settingsUI!: SettingsUI;

    private autosaveTimer = 0;
    private lastOpenedFromMenu = false;

    constructor(private canvas: HTMLCanvasElement) {}

    public async boot(): Promise<void> {
        // Each stage is wrapped so a failure always names the stage it happened in
        // (no silent/ambiguous hangs), and we yield a frame *before* every heavy
        // synchronous stage so the loading bar visibly updates instead of the
        // browser appearing frozen while the main thread is busy.
        await this.stage("Booting engine...", 5, () => {
            this.sceneManager = new SceneManager(this.canvas);
            // Installed first so shader-compile failures during the rest of the
            // boot (which silently skip the affected meshes) end up on screen.
            this.diagnostics = new Diagnostics(this.sceneManager.engine, this.sceneManager.scene, () => ({
                playerPosition: this.player?.position ?? null,
                groundHeight: this.sceneManager.terrain.getHeightAt(this.player?.position.x ?? 0, this.player?.position.z ?? 0),
            }));
            this.sceneManager.onLoopError = (error) => this.diagnostics.reportError(error);
        });

        await this.stage("Generating island terrain...", 25, () => {
            this.input = new InputManager(this.canvas);
        });

        let spawn!: Vector3;
        await this.stage("Placing Alex Carter...", 45, () => {
            spawn = this.sceneManager.spawnPoint.clone();
            this.spawnPoint = spawn.clone();
            // Dummy initial camera target; actual target set after player exists.
            this.player = this.createPlayer(spawn);
            this.playerCamera.update();
        });

        await this.stage("Growing vegetation...", 60, () => {
            this.buildingManager = new BuildingManager(
                this.sceneManager.scene,
                this.inventory,
                this.interaction,
                this.audio,
                (x, z) => this.sceneManager.terrain.getHeightAt(x, z)
            );
            this.buildingManager.onCampfirePlaced = (fire) => this.campfires.push(fire);
            this.buildingManager.onPieceCountChanged = () => (this.anyBuildingPlaced = true);

            // The opening camp set piece (shelter, fire, props, cloth shards).
            this.beachCamp = new BeachCamp(
                this.sceneManager.scene,
                this.sceneManager.terrain.heightmap,
                spawn,
                this.interaction,
                this.inventory,
                this.audio
            );
            this.campfires.push(this.beachCamp.campfire);
        });

        await this.stage("Spawning wildlife & resources...", 78, () => {
            this.resourceNodes = new ResourceNodeSystem(
                this.sceneManager.scene,
                this.sceneManager.terrain.heightmap,
                this.interaction,
                this.inventory,
                this.audio,
                () => this.getEquippedToolCategory(),
                () => this.inventory.damageEquippedTool(1)
            );

            new WaterCollectionSystem(this.sceneManager.scene, this.sceneManager.terrain.heightmap, this.interaction, this.inventory, this.audio);
            this.spawnNotebook(spawn);
        });

        await this.stage("Casting shadows...", 85, () => {
            // Register shadow casters now that the player, vegetation and resource nodes all exist.
            const shadowGen = this.sceneManager.dayNight.shadowGenerator;
            for (const mesh of this.player.rig.root.getChildMeshes()) shadowGen.addShadowCaster(mesh);
            for (const mesh of this.sceneManager.vegetation.getShadowCasterMeshes()) shadowGen.addShadowCaster(mesh);
            for (const mesh of this.sceneManager.rocks.getShadowCasterMeshes()) shadowGen.addShadowCaster(mesh);
            for (const mesh of this.beachCamp.getShadowCasters()) shadowGen.addShadowCaster(mesh);
            for (const mesh of this.resourceNodes.getShadowCasterMeshes()) shadowGen.addShadowCaster(mesh);

            this.missions = new MissionManager(
                this.inventory,
                (id) => this.craftedFlags.has(id),
                () => this.anyBuildingPlaced,
                () => this.campfires.some((c) => c.isLit),
                () => this.beachCamp.shelterCount + this.buildingManager.sheltersBuilt,
                () => this.exploreMeters
            );
        });

        await this.stage("Polishing visuals...", 90, () => {
            this.setupPostProcessing();
        });

        await this.stage("Preparing interface...", 95, () => {
            this.buildUI(spawn);
            this.wireEvents();
        });

        await this.stage("Ready.", 100, () => {
            /* nothing to do, just a final paint of "100%" before we hide the bar */
        });

        this.loadingScreen.hide();
        this.mainMenu.show();

        this.sceneManager.runRenderLoop((dt) => this.update(dt));
    }

    /**
     * Runs one labeled boot stage: paints the loading bar/label *before* doing
     * the (synchronous, potentially slow) work, yields a frame so the browser
     * actually repaints it, then runs the work. Any thrown error is re-thrown
     * with the stage name attached so failures are never ambiguous about where
     * they happened.
     */
    private async stage(label: string, progressAfter: number, work: () => void): Promise<void> {
        this.loadingScreen.setProgress(Math.max(0, progressAfter - 15), label);
        await this.nextFrame();
        try {
            work();
        } catch (err) {
            const wrapped = new Error(`Boot stage "${label}" failed: ${(err as Error)?.message ?? err}`);
            (wrapped as Error & { cause?: unknown }).cause = err;
            throw wrapped;
        }
        this.loadingScreen.setProgress(progressAfter, label);
        await this.nextFrame();
    }

    private nextFrame(): Promise<void> {
        return new Promise((resolve) => requestAnimationFrame(() => resolve()));
    }

    private createPlayer(spawn: Vector3): PlayerController {
        const scene = this.sceneManager.scene;
        // Camera needs a target node before the player collider exists; use a temporary
        // placeholder node, then retarget the camera once the real collider is created.
        const tempTarget = new TransformNode("tempTarget", scene);
        tempTarget.position = spawn.clone();
        this.playerCamera = new PlayerCamera(scene, this.canvas, tempTarget, () => []);

        const controller = new PlayerController(
            scene,
            this.input,
            this.playerCamera,
            this.sceneManager.ocean,
            spawn,
            (x, z) => this.surfaceAt(x, z)
        );
        tempTarget.dispose();
        (this.playerCamera as any).target = controller.collider;

        // Opening shot: look along the beach with the sea on the left and the
        // camp ahead-right, matching the reference composition.
        const outward = new Vector3(spawn.x, 0, spawn.z).normalize();
        const forward = new Vector3(outward.z, 0, -outward.x);
        this.playerCamera.setAlpha(Math.atan2(-forward.z, -forward.x));
        controller.rig.root.rotation.y = Math.atan2(forward.x, forward.z);
        // Seat the orbit immediately (no lerp-in on the first frame). Note we
        // go through snapTo: assigning camera.target would rebuild the angles.
        this.playerCamera.snapTo(
            spawn
                .add(new Vector3(0, CameraConfig.targetHeight, 0))
                .add(new Vector3(forward.z, 0, -forward.x).scale(CameraConfig.shoulderOffset)),
            Math.atan2(-forward.z, -forward.x)
        );

        controller.onFootstep = (surface) => this.audio.playFootstep(surface);
        controller.onJump = () => {};
        controller.onLand = (dist) => this.survival.applyFallDamage(dist);

        return controller;
    }

    /**
     * Cinematic grade + sun sync. The look lives in `applyCinematicLook`
     * (ACES tone mapping, bloom, colour curves, grain, vignette, SSAO); here
     * we also feed the ocean shader the live sun direction/colour so the
     * glitter path always matches the sky.
     */
    private setupPostProcessing(): void {
        const scene = this.sceneManager.scene;
        const camera = this.playerCamera.camera;

        this.cinematicPipeline = applyCinematicLook(scene, camera, { quality: "high", ssao: false });

        const dayNight = this.sceneManager.dayNight;
        this.sceneManager.ocean.setSun(
            dayNight.sunDirection,
            dayNight.sun.diffuse,
            dayNight.skyHorizonColor.scale(0.9)
        );
    }

    /**
     * Panels are mutually exclusive: opening one closes the rest, and pressing
     * the same key again closes it. Without this, pressing I then B left two
     * panels stacked and the pointer-lock state ambiguous.
     */
    private openPanel(panel: { isOpen(): boolean; show(): void; hide(): void }): void {
        const wasOpen = panel.isOpen();
        for (const other of [this.inventoryUI, this.craftingUI, this.buildingUI, this.mapUI, this.journalUI]) {
            other.hide();
        }
        if (!wasOpen) panel.show();
    }

    /**
     * F4 bisects the visual pipeline without a rebuild: full grade -> tone
     * mapping only -> no post-processing at all. Post-process bugs (a bad
     * composite showing an AO buffer, broken MSAA resolve) are otherwise
     * indistinguishable from "the scene did not build", so being able to strip
     * the pipeline in one keypress is the fastest way to tell them apart.
     */
    private cyclePostFx(): void {
        const scene = this.sceneManager.scene;
        const pipeline = this.cinematicPipeline;
        this.postFxMode = (this.postFxMode + 1) % 3;
        const names = ["Full grade", "Tone mapping only", "Post-processing off"];

        scene.postProcessesEnabled = this.postFxMode !== 2;
        if (pipeline) {
            const full = this.postFxMode === 0;
            pipeline.bloomEnabled = full;
            pipeline.sharpenEnabled = full;
            pipeline.chromaticAberrationEnabled = full;
            pipeline.grainEnabled = full;
            pipeline.imageProcessing.vignetteEnabled = full;
            pipeline.imageProcessing.colorCurvesEnabled = full;
        }
        gameEvents.emit("ui:toast", { message: `F4 — ${names[this.postFxMode]}` });
    }

    private surfaceAt(x: number, z: number): "sand" | "grass" | "rock" | "water" {
        const biome = this.sceneManager.terrain.getBiomeAt(x, z);
        if (biome === Biome.Ocean) return "water";
        if (biome === Biome.Beach) return "sand";
        if (biome === Biome.Mountain || biome === Biome.Peak) return "rock";
        return "grass";
    }

    private getEquippedToolCategory(): "axe" | "pickaxe" | "any" | null {
        const item = this.inventory.getEquippedItem();
        if (!item) return null;
        if (item.itemId === "stoneAxe") return "axe";
        if (item.itemId === "stonePickaxe") return "pickaxe";
        return null;
    }

    private spawnNotebook(spawn: Vector3): void {
        const scene = this.sceneManager.scene;
        const pos = spawn.add(new Vector3(6, 0, 3));
        const h = this.sceneManager.terrain.getHeightAt(pos.x, pos.z);
        const mesh: Mesh = MeshBuilder.CreateBox("notebook", { width: 0.25, height: 0.04, depth: 0.35 }, scene);
        mesh.position.set(pos.x, h + 0.05, pos.z);
        mesh.rotation.y = 0.4;
        const mat = new StandardMaterial("notebookMat", scene);
        mat.diffuseColor = new Color3(0.55, 0.42, 0.25);
        mesh.material = mat;
        mesh.isPickable = false;

        let collected = false;
        this.interaction.register({
            id: "notebook_pickup",
            position: mesh.position,
            range: 2.5,
            getPrompt: () => (collected ? null : "Press E to pick up the weathered notebook"),
            onInteract: () => {
                collected = true;
                this.inventory.add("notebook", 1);
                mesh.setEnabled(false);
                gameEvents.emit("journal:unlocked", { id: "notebook" });
                gameEvents.emit("ui:toast", { message: "You found a weathered notebook." });
                setTimeout(() => {
                    gameEvents.emit("ui:toast", { message: '"If anyone finds this, leave this island immediately. Something is living beneath it."' });
                }, 1400);
            },
        });
    }

    private buildUI(spawn: Vector3): void {
        this.hud = new GameHUD(this.inventory, HOTBAR_SLOTS);
        this.hud.setMeters(this.survival.getStats());
        this.missions.emitObjectives();
        this.inventoryUI = new InventoryUI(
            this.inventory,
            (index) => this.useItem(index),
            (index) => this.equipItem(index)
        );
        this.craftingUI = new CraftingUI(this.crafting);
        // The inventory panel links straight to crafting -- otherwise the
        // crafting screen is unreachable without knowing the K shortcut.
        document.getElementById("btn-open-crafting")?.addEventListener("click", () => {
            if (this.state.is(GameStateName.Playing)) this.openPanel(this.craftingUI);
        });
        this.buildingUI = new BuildingUI(this.inventory, (pieceId) => this.buildingManager.beginPlacement(pieceId));
        this.mapUI = new MapUI(
            this.sceneManager.terrain.heightmap,
            () => this.player.position,
            () => this.playerCamera.camera.alpha
        );
        this.journalUI = new JournalUI(this.missions);

        this.mainMenu = new MainMenuUI({
            onNewGame: () => this.startNewGame(),
            onContinue: () => this.continueGame(),
            onSettings: () => this.settingsUI.show(),
            onCredits: () => this.credits.show(),
            hasSave: this.saveManager.hasSave(),
        });

        this.pauseMenu = new PauseMenuUI({
            onResume: () => this.resume(),
            onSave: () => this.saveGame(),
            onSettings: () => this.settingsUI.show(),
            onQuit: () => this.quitToMenu(),
        });

        this.deathScreen = new DeathScreenUI({
            onRespawn: () => this.respawn(spawn),
            onQuit: () => this.quitToMenu(),
        });

        this.settingsUI = new SettingsUI({
            onMasterVolume: (v) => this.audio.setMasterVolume(v),
            onMusicVolume: (v) => this.audio.setMusicVolume(v),
            onSfxVolume: (v) => this.audio.setSfxVolume(v),
            onSensitivity: (v) => this.input.setSensitivity(v),
            onQuality: (q) => this.sceneManager.setQuality(q),
            onInvertY: (v) => this.input.setInvertY(v),
            onClose: () => {},
        });

        this.input.setCallbacks({
            inventory: () => this.state.is(GameStateName.Playing) && this.openPanel(this.inventoryUI),
            crafting: () => this.state.is(GameStateName.Playing) && this.openPanel(this.craftingUI),
            build: () => this.state.is(GameStateName.Playing) && this.openPanel(this.buildingUI),
            map: () => this.state.is(GameStateName.Playing) && this.openPanel(this.mapUI),
            journal: () => this.state.is(GameStateName.Playing) && this.openPanel(this.journalUI),
            pause: () => this.togglePause(),
            hotbar: (index) => {
                if (!this.state.is(GameStateName.Playing)) return;
                this.inventory.equippedSlot = index;
                gameEvents.emit("inventory:changed", undefined);
            },
        });

        this.canvas.addEventListener("mousedown", (e) => {
            if (!this.state.is(GameStateName.Playing)) return;
            if (this.buildingManager.isPlacing()) {
                if (e.button === 0) this.buildingManager.confirmPlacement();
                else this.buildingManager.cancelPlacement();
            }
        });
        // Touch fallback for placement confirm (mobile has no right-click to cancel;
        // the "Build" icon re-opens the picker which effectively cancels placement).
        this.canvas.addEventListener("touchstart", (e) => {
            if (!this.state.is(GameStateName.Playing)) return;
            if (this.buildingManager.isPlacing()) {
                this.buildingManager.confirmPlacement();
                e.preventDefault();
            }
        });
        window.addEventListener("keydown", (e) => {
            if (e.code === "KeyR" && this.buildingManager.isPlacing()) {
                this.buildRotation += Math.PI / 8;
            }
            if (e.code === "Escape" && this.buildingManager.isPlacing()) {
                this.buildingManager.cancelPlacement();
            }
        });
    }

    private buildRotation = 0;

    private useItem(index: number): void {
        const slot = this.inventory.getSlot(index);
        if (!slot) return;
        const def = getItem(slot.itemId);
        if (!def.consumable) return;
        if (def.consumable.hungerRestore) this.survival.eat(def.consumable.hungerRestore, def.consumable.healthRestore ?? 0);
        if (def.consumable.thirstRestore) this.survival.drink(def.consumable.thirstRestore, def.consumable.canMakeIll && Math.random() < 0.35);
        if (!def.consumable.hungerRestore && !def.consumable.thirstRestore && def.consumable.healthRestore) this.survival.heal(def.consumable.healthRestore);
        this.inventory.removeFromSlot(index, 1);
        this.audio.playPickup();
        gameEvents.emit("ui:toast", { message: `Used ${def.name}` });
    }

    private equipItem(index: number): void {
        const slot = this.inventory.getSlot(index);
        if (!slot) return;
        // Swap into the first hotbar slot for simplicity.
        const targetSlot = 0;
        if (index === targetSlot) {
            this.inventory.equippedSlot = targetSlot;
            return;
        }
        // naive swap
        const slots = (this.inventory as any).slots as any[];
        const tmp = slots[targetSlot];
        slots[targetSlot] = slots[index];
        slots[index] = tmp;
        this.inventory.equippedSlot = targetSlot;
        gameEvents.emit("inventory:changed", undefined);
    }

    private wireEvents(): void {
        window.addEventListener("keydown", (event) => {
            if (event.code === "F4" && this.state.is(GameStateName.Playing)) {
                event.preventDefault();
                this.cyclePostFx();
            }
        });

        gameEvents.on("crafting:crafted", ({ itemId }) => this.craftedFlags.add(itemId));
        gameEvents.on("survival:died", ({ cause }) => {
            this.state.set(GameStateName.Dead);
            document.exitPointerLock?.();
            this.setMobileControlsVisible(false);
            this.deathScreen.show(cause);
        });
        gameEvents.on("building:placed", () => (this.anyBuildingPlaced = true));
    }

    private setMobileControlsVisible(visible: boolean): void {
        const el = document.getElementById("mobile-controls");
        if (!el) return;
        el.classList.toggle("hidden", !(visible && this.input.isTouchDevice));
    }

    private startNewGame(): void {
        this.audio.ensureStarted();
        this.audio.startAmbience();
        this.audio.startMusic("explore");
        this.mainMenu.hide();
        this.hud.show();
        this.setMobileControlsVisible(true);
        this.state.set(GameStateName.Playing);

        // Opening loadout laid out exactly like the reference hotbar:
        // 1 knife, 2 axe, 3 empty, 4 fruit x2, 5 stone x2, 6 planks x4,
        // plus the cloth already salvaged from the wreck.
        const opening: ({ itemId: string; quantity: number } | null)[] = new Array(this.inventory.size).fill(null);
        opening[0] = { itemId: "stoneKnife", quantity: 1 };
        opening[1] = { itemId: "stoneAxe", quantity: 1 };
        opening[3] = { itemId: "coconut", quantity: 2 };
        opening[4] = { itemId: "stone", quantity: 2 };
        opening[5] = { itemId: "wood", quantity: 4 };
        opening[7] = { itemId: "clothShard", quantity: 2 };
        this.inventory.deserialize(opening);
        this.inventory.equippedSlot = 0;
        this.missions.emitObjectives();
        this.hud.setDay(this.sceneManager.dayNight.dayCount);
        this.hud.setClock(this.sceneManager.dayNight.getFormattedTime());
    }

    private continueGame(): void {
        const data = this.saveManager.load();
        if (!data) return this.startNewGame();
        this.audio.ensureStarted();
        this.audio.startAmbience();
        this.audio.startMusic("explore");

        this.player.teleport(new Vector3(data.player.x, data.player.y, data.player.z)); // saved as feet position, see saveGame()
        this.inventory.deserialize(data.inventory);
        for (const id of data.craftedFlags) this.craftedFlags.add(id);
        this.anyBuildingPlaced = data.buildingPlaced;
        this.missions.deserialize(data.mission);
        this.sceneManager.dayNight.hour = data.time.hour;
        this.sceneManager.dayNight.dayCount = data.time.dayCount;

        this.mainMenu.hide();
        this.hud.show();
        this.setMobileControlsVisible(true);
        this.state.set(GameStateName.Playing);
        this.missions.emitObjectives();
        this.hud.setDay(this.sceneManager.dayNight.dayCount);
        this.hud.setClock(this.sceneManager.dayNight.getFormattedTime());
    }

    private saveGame(): void {
        const stats = this.survival.getStats();
        const feet = this.player.feetPosition;
        this.saveManager.save({
            player: { x: feet.x, y: feet.y, z: feet.z, rotationY: 0 },
            survival: stats,
            inventory: this.inventory.serialize(),
            craftedFlags: Array.from(this.craftedFlags),
            buildingPlaced: this.anyBuildingPlaced,
            campfireLit: this.campfires.some((c) => c.isLit),
            mission: this.missions.serialize(),
            time: { hour: this.sceneManager.dayNight.hour, dayCount: this.sceneManager.dayNight.dayCount },
        });
        this.mainMenu.setContinueEnabled(true);
        gameEvents.emit("ui:toast", { message: "Game saved." });
    }

    private togglePause(): void {
        if (this.buildingManager.isPlacing()) {
            // Escape while placing a building piece just cancels placement (handled
            // elsewhere); don't also pause the game on the same keypress.
            return;
        }
        if (this.state.is(GameStateName.Playing)) {
            this.state.set(GameStateName.Paused);
            document.exitPointerLock?.();
            this.setMobileControlsVisible(false);
            this.pauseMenu.show();
        } else if (this.state.is(GameStateName.Paused)) {
            this.resume();
        }
    }

    private resume(): void {
        this.pauseMenu.hide();
        this.setMobileControlsVisible(true);
        this.state.set(GameStateName.Playing);
    }

    private quitToMenu(): void {
        this.pauseMenu.hide();
        this.deathScreen.hide();
        this.hud.hide();
        this.setMobileControlsVisible(false);
        this.audio.stopAmbience();
        this.audio.stopMusic();
        this.state.set(GameStateName.MainMenu);
        this.mainMenu.show();
    }

    private respawn(spawn: Vector3): void {
        this.survival.respawn();
        this.player.teleport(spawn);
        this.setMobileControlsVisible(true);
        this.deathScreen.hide();
        this.state.set(GameStateName.Playing);
    }

    private update(dt: number): void {
        if (!this.state.is(GameStateName.Playing)) {
            this.input.lateUpdate();
            return;
        }

        this.playerCamera.applyLook(this.input.lookDeltaX, this.input.lookDeltaY);
        this.player.update(dt);
        this.playerCamera.update();

        this.interaction.update(this.player.feetPosition);
        if (this.input.interactPressed) this.interaction.triggerInteract();
        if (this.input.toolPressed) this.interaction.triggerToolUse();

        if (this.buildingManager.isPlacing()) {
            const ray = this.sceneManager.scene.createPickingRay(this.canvas.width / 2, this.canvas.height / 2, null, this.playerCamera.camera);
            const hit = this.sceneManager.scene.pickWithRay(ray, (m) => m === this.sceneManager.terrain.mesh);
            if (hit?.pickedPoint) {
                this.buildingManager.updateGhost(hit.pickedPoint.x, hit.pickedPoint.z, this.buildRotation);
            }
        }

        this.resourceNodes.update(dt);
        for (const fire of this.campfires) fire.update(dt);

        this.sceneManager.dayNight.update(dt, this.player.position);
        this.sceneManager.ocean.setSun(
            this.sceneManager.dayNight.sunDirection,
            this.sceneManager.dayNight.sun.diffuse,
            this.sceneManager.dayNight.skyHorizonColor.scale(0.9)
        );
        this.sceneManager.vegetation.update(
            dt,
            this.sceneManager.dayNight.sun.direction,
            this.sceneManager.dayNight.sun.diffuse,
            this.sceneManager.dayNight.ambient.diffuse
        );

        const nearHeatSource = this.campfires.some((f) => f.isPlayerNear(this.player.position));
        const isSwimming = this.player.position.y < this.sceneManager.ocean.seaLevel + 0.4;
        const nearShelter = this.beachCamp.isNearShelter(this.player.position) || this.buildingManager.sheltersBuilt > 0;
        this.survival.setEnvironment({ nearHeatSource, nearShelter, isWet: isSwimming, isNight: this.sceneManager.dayNight.isNight });
        const isSprinting = this.player.state === "sprint";
        const isResting = !this.player.isMoving && nearHeatSource;
        this.survival.update(dt, isSprinting, isResting);

        this.exploreMeters = Math.max(this.exploreMeters, Vector3.Distance(this.player.feetPosition, this.spawnPoint));
        this.missions.update(dt);

        this.hud.setClock(this.sceneManager.dayNight.getFormattedTime());
        this.hud.setDay(this.sceneManager.dayNight.dayCount);
        this.hud.setCompassHeading((this.playerCamera.camera.alpha * 180) / Math.PI);
        if (this.mapUI.isOpen()) (this.mapUI as any).drawPlayer?.();

        this.autosaveTimer += dt;
        if (this.autosaveTimer > SaveConfig.autosaveIntervalSeconds) {
            this.autosaveTimer = 0;
            this.saveGame();
        }

        this.input.lateUpdate();
    }
}
