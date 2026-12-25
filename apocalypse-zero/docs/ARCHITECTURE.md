# Architecture

## Runtime build
`Bootstrap.cs` (on `Assets/Scenes/Bootstrap.unity`) creates every manager,
the city, the player, the spawner and the UI at runtime. This avoids fragile
hand-authored scenes and keeps the project importable from a fresh checkout.
`SceneBuilder.cs` (Editor) can rebuild the scene and create the URP assets.

## Systems
- **Core**: `GameManager` (mode/pause/progression), `SaveSystem` (versioned
  JSON, atomic temp+rename, `.bak` fallback, autosave slot), `DataLoader`
  (JSON in `Assets/Data`, mirrored to `Assets/Resources/Data` for builds),
  `EventBus`, `ObjectPool`, `SettingsManager`.
- **Player**: `PlayerController` (CharacterController, per-player input so local
  co-op does not share keys),
  `PlayerHealth` (regen), `PlayerStats` (XP/levels/skills), `PlayerInventory`
  (stacks, atomic crafting), `ThirdPersonCamera` (orbit + optional dedicated
  camera/viewport for split-screen), `TouchControls`.
- **AI**: `ZombieAI` — perceive (sight cone + hearing + LOS raycast) →
  decide (Idle/Patrol/Chase/Attack/Search/Dead FSM with hysteresis) →
  path/steer (NavMeshAgent when baked, else seek+separation fallback) →
  animate (procedural shamble). `ZombieSpawner` — district/threat-scaled,
  pooled, capped for Android.
- **Weapons**: `Weapon` (hitscan/melee/projectile, mag/reserve, reload,
  spread, pellets, upgrade levels), `WeaponWorkshop` (scrap upgrades).
- **World**: `CityGenerator` — seeded 12-district city on a road grid,
  custom tapered building meshes + generated window textures, interiors with
  loot, props, vehicles, safehouse. `DayNightCycle`, `WeatherSystem`,
  `LootManager`/`LootableContainer`, `BaseBuilding` (barricade/spikes/turret).
- **Vehicles**: `VehicleController` — arcade Rigidbody car, run-over damage,
  health/wreck.
- **Missions**: `MissionManager` — Campaign (clear districts), Survival
  (days/waves), Exploration (POIs), Local Co-op (2nd player, shared
  objectives). `AchievementManager` — event-driven unlocks.
- **UI**: `UIManager` (screen stack + back handling) + Lobby (orbiting 3D
  backdrop), HUD (crosshair, pause button, respawn button), Inventory,
  Crafting, Skills, Settings, Pause, Workshop. All built in code with
  TextMeshPro; an `EventSystem` is created automatically so buttons work.
- **Audio**: `AudioManager` — fully procedural SFX (gunshots, groans,
  pickups, UI) + wind ambience; WAV files in `Assets/Audio` are optional
  overrides.

## Data
All tuning lives in `Assets/Data/*.json` (weapons, zombies, items, recipes,
districts, skills, achievements, vehicles). `Tools/tests/test_data.py`
validates schema, cross-references and recipe reachability offline.

## Multiplayer
Online multiplayer is **not** implemented. Co-op ships as **Local Co-op (2P)**
on one device: split-screen cameras (left/right viewports), a second survivor
with arrow-key input, its own health/stats/inventory. Online co-op would need
Netcode for GameObjects + a relay and is listed as future work in
`docs/RELEASE.md`.

## Robustness details
- `Bootstrap.AutoBoot` (`RuntimeInitializeOnLoadMethod`) boots the game from
  any scene, so Play mode works even if the scene asset is replaced.
- `ZombieAI.Alive` is a registry: traps, turrets, melee arcs and separation
  steering iterate it instead of calling `FindObjectsOfType` per frame.
- `SaveSystem` writes to a temp file, rotates the previous file to `.bak`, and
  falls back to `.bak` when the main file fails to parse; `Migrate` clamps
  fields so a hand-edited save cannot inject NaN/negative state.
- `UIManager` owns a screen back-stack so Esc / the Android back button
  returns to whatever opened the current panel.

## Android / mobile layer
- `MobilePlatform` — frame cap, vsync off, never-sleep, landscape auto-rotation,
  RAM-based quality default (fresh installs only) and `ScalableBufferManager`
  render scaling on low-end GPUs.
- `PerformanceGuard` — samples real gameplay FPS and lowers one quality tier
  once if it stays under 40 FPS (never raises it back, so it cannot oscillate).
- `SafeAreaFitter` — stretches the UI root to `Screen.safeArea` for notches.
- `TouchControls` — joystick + drag-look + FIRE/JUMP/RUN/CROUCH/USE plus
  BAG/CRAFT/BUILD/PLACE, hidden behind menus.
- Editor: **Apocalypse Zero > Configure Android** applies package id, min/target
  SDK, ARM64-only, IL2CPP, landscape, Vulkan+GLES3 and APK output; **Build
  Android APK** runs it and then exports `Builds/APOCALYPSE_ZERO.apk`.

## Performance (Android)
- Object pooling for zombies/projectiles; global alive cap (40).
- Procedural textures (256px) instead of large imports; LOD via quality tiers.
- Quality settings scale shadow distance / pixel lights / frame cap.
- No per-frame allocations in hot paths (cached lists, staggered repaths).
