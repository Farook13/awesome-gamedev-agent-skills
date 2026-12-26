# THE FORGOTTEN ISLAND — Development Log

## Repository inspection (before any code was written)

The target repository (`Farook13/Babylon.js`) is **the official Babylon.js
engine monorepo itself** — `packages/dev/core`, `gui`, `loaders`, `materials`,
`postProcesses`, etc. — not a game project built with Babylon.js. There was
no existing game code, scenes, characters, or assets to inspect/preserve;
the repo's purpose is to *be* the engine that other projects depend on.

Decision (confirmed with the user): build the game as a new, independent
app at `game/forgotten-island/`, using Babylon.js as an **npm dependency**
(`@babylonjs/core`, `@babylonjs/materials`, `@babylonjs/gui`,
`@babylonjs/loaders`, current npm version 9.40.0), rather than editing the
engine's own source or wiring into its internal lerna/nx build pipeline.
This keeps the engine repo untouched and gives the game its own fast
Vite + TypeScript dev loop.

## Stack

- TypeScript, strict mode.
- Vite 6 for dev server + production build.
- `@babylonjs/core` for the engine, `@babylonjs/materials` for
  Water/Sky/Mix materials, `@babylonjs/gui` and `@babylonjs/loaders`
  installed for upcoming milestones (GUI meters / glTF character import).
- No physics engine yet (Part 16 asks for Havok "where appropriate"); the
  current build uses Babylon's built-in ellipsoid collision
  (`moveWithCollisions`) for the player and static `checkCollisions` meshes
  for terrain/buildings, which is stable and sufficient for a walking
  character on heightmap terrain. Havok is the natural next step once
  physics-driven props/ragdolls/projectiles are needed.
- Persistence via `localStorage` (versioned JSON payload) rather than
  IndexedDB — simpler for the current save size, swappable later behind
  `SaveManager` without touching callers.
- All audio is synthesized at runtime via the Web Audio API (see
  `ASSET_MANIFEST.md`) — no licensed SFX/music files were available to
  source inside this environment's network allowlist.

## Milestone status

| Milestone | Status |
|---|---|
| 1. Project foundation (engine, loading screen, main menu, player controller, camera) | **Done** |
| 2. Playable island (terrain, beach, ocean, vegetation, lighting, sky, collision) | **Done** |
| 3. Survival gameplay (health/hunger/thirst/energy, inventory, gathering, crafting, campfire, shelter) | **Done** (core loop playable end-to-end) |
| 4. Environmental systems (day/night, ambient audio, water interaction/swimming) | **Partial** — day/night + ambient audio + swimming done; full weather states (rain/storm/fog) not yet implemented |
| 5. Combat & AI (animals, enemies, weapons, damage) | **Not started** |
| 6. Story & NPCs (missions, dialogue, Sarah, cinematics) | **Partial** — Prologue mission chain (7 objectives) is implemented and fully game-state-driven; Chapters 1-8, Sarah, and cinematics are not yet built |
| 7. Exploration/world expansion (military camp, ruins, caves, lab) | **Not started** (biome zoning for Mountain/Dark Forest/River Valley exists in the heightmap, no POI structures yet) |
| 8. Endgame (Guardian boss, 3 endings) | **Not started** |
| 9. Polish | **Ongoing** |
| 10. Final testing | **Ongoing** |

This reflects the agreed plan: build a *real, deep, playable* foundation
first (Milestones 1-3, plus the achievable parts of 4) rather than a thin
skeleton touching every system shallowly. Nothing described below is a
stub button or fake system — every listed feature is wired end to end and
affects real game state.

## What is actually implemented and working right now

- **World**: a single seeded procedural island (`IslandHeightmap`, value/fbm
  noise) with coastline, rolling hills, a biased mountain region, a carved
  river valley, and 8 biome classifications. Terrain mesh is generated from
  that same heightmap and textured with a 4-way procedural splat
  (sand/grass/rock/snow-rock) via `MixMaterial`, with real collision.
- **Ocean**: Babylon `WaterMaterial` (animated waves, Fresnel-blended
  shallow/deep colour, reflections) on a large plane; `seaLevel`/
  `isUnderwater` exposed to gameplay.
- **Sky & day/night**: `SkyMaterial` dome driven by a continuous 24h clock;
  sun direction, light colour/intensity, ambient colour, and exponential
  fog all interpolate smoothly across sunrise/day/dusk/night; shadows via
  `ShadowGenerator` with real casters (player, trees, resource nodes).
- **Vegetation**: palm trees, jungle trees, bushes and grass, placed by
  biome-weighted scattering, rendered as thin-instanced draw calls with a
  hand-written wind-sway vertex shader (per-instance phase offsets).
- **Resource nodes**: ~70 choppable trees, ~45 mineable rocks, ~35 berry
  bushes as individually interactive meshes (separate from the decorative
  background vegetation) with hit points, tool requirements, yields,
  and timed respawns.
- **Player**: a procedurally rigged humanoid (hierarchical bone-like
  TransformNodes) with code-driven animation blending across
  idle/walk/run/sprint/crouch/swim/jump/fall/chop/mine/attack, capsule
  collision, gravity, jumping, swimming, fall damage, and footstep SFX
  that vary by biome surface.
- **Camera**: third-person orbit camera with collision, zoom, smooth
  follow, mouse-look (desktop pointer lock) and touch drag (mobile).
- **Survival**: health/hunger/thirst/energy/temperature all tick in real
  time, with starvation/dehydration/hypothermia damage, campfire warmth,
  wetness, sprint energy drain, fall damage, death and respawn.
- **Inventory/crafting/building**: a central `ItemDatabase` and
  `RecipeDatabase` drive a real inventory grid, 9 craftable recipes
  (axe/pickaxe/spear/campfire/fishing rod/bandage/planks/foundation/wall),
  and a placement system with a live valid/invalid ghost preview for
  foundations, walls and campfires (campfires are real, lit, with fire
  particles + point light + cooking).
- **Water collection**: distinct ocean-edge ("murky, risky") and
  river-valley ("fresh, safe") collection points.
- **Missions**: the Prologue chain (collect wood → stone → food → water →
  craft an axe → build a shelter piece → light a campfire) is tracked
  against real inventory/crafting/building state, with HUD banner +
  journal.
- **Audio**: synthesized footsteps (per surface), chop/mine/break impacts,
  pickups/craft/UI blips, splash, thunder, looping ocean/wind/insect
  ambience, and a simple adaptive music pad (explore/night/tension moods).
- **UI**: main menu, settings (volume/sensitivity/quality/invert-Y),
  loading screen, HUD (vitals, compass, clock, mission banner, hotbar,
  interaction prompts, toasts), inventory, crafting, building, map,
  journal, pause menu, death screen, and full mobile touch controls
  (virtual joystick, camera drag zone, action buttons).
- **Save/load**: full player position, survival stats, inventory, crafted
  flags, building state, mission progress, and game time persist to
  `localStorage` with autosave every 2 minutes and manual save from the
  pause menu.

## Known bugs found and fixed during this session

- Minimap was re-baking its entire biome texture (full heightmap resampling
  over 262k pixels) every single rendered frame while open — a severe perf
  bug. Fixed to bake once and redraw only the cached bitmap + marker.
- Player capsule collider had a redundant `ellipsoidOffset` that would have
  made the character float/sink relative to terrain. Fixed the offset and
  made `spawn`/`teleport` consistently feet-based while the collider
  internally tracks its center.
- Ground-check raycast distances didn't match the corrected capsule
  geometry (would have reported "falling" while standing still on flat
  ground). Recomputed from first principles and verified the numbers.
- Mobile control panel combined a CSS class that is `!important`-hidden
  with the "mobile-only" visibility trick, which would have kept touch
  controls invisible on phones/tablets even after detection. Fixed to be
  driven explicitly by game state + touch detection.
- Saved/loaded player position used the capsule's center in one place and
  the feet convention in another, which would have teleported the player
  ~0.9m into the air on every "Continue". Unified on feet-based save data.
- A constant zero vertical velocity while grounded would let the player
  float briefly over downhill terrain. Switched to a small constant
  "stick to ground" velocity, which is the standard Babylon.js technique
  for `moveWithCollisions` + sloped terrain.

## Next recommended steps (not yet started)

1. Weather system (rain/thunderstorm/fog) affecting visibility and sound.
2. Wildlife AI (boar/deer/birds/fish) using Babylon's navigation/avoidance.
3. Enemy AI + combat (the Project Eclipse creatures) and a weapon/damage
   system built on top of the existing `InteractionSystem`/`InventoryManager`.
4. Sarah (companion NPC with simple follow/assist AI) and the Chapter 1-8
   mission content, dialogue, and cinematics (camera-animation based).
5. POI construction: abandoned military base, ancient ruins, underground
   lab, volcanic region — using the existing biome zoning as placement
   guides.
6. The Guardian boss fight and the three endings' branching logic + ending
   cinematics.
7. Performance: code-split the production bundle (currently ~7.5MB/1.7MB
   gzip because of the broad `@babylonjs/core` surface used) and add LOD
   tiers for distant vegetation.
8. Replace the procedural placeholder character rig and synthesized audio
   with licensed/production assets — see `ASSET_MANIFEST.md`.

## Reference-art pass: "turn it into this" (the beach-camp screenshot)

The brief was to make the build look like the supplied survival-game
screenshot -- a golden-hour tropical beach camp with a lean-to, a lit fire,
a third-person survivor and a survival HUD. Everything below was built in
code; no licensed art was downloaded (the sandbox allowlist has no asset
hosts), so the goal was maximum fidelity per procedural asset.

### What changed

- **Opening composition.** The spawn is now resolved in `SceneManager` (not
  `Game`) because the world systems need it. The camera looks *along* the
  shoreline with the sea on the left, the rock headland ahead-left, the
  survivor in the left third and the camp filling the right. The orbit uses a
  real world-space shoulder offset (1.1 m -> 0.8 m at 3.2 m radius) instead of
  `targetScreenOffset`, which turns out to be a view-matrix translation in
  metres, not a normalised screen fraction.
- **Golden hour by default.** `DayNightConfig.startHour = 18.75` (18:45, the
  screenshot's clock) and the sun path was re-aimed so it hangs ~10 degrees
  above the horizon ahead-right of the opening shot. Sunrise 06:00 / sunset
  19:30 keeps the sun above the horizon at that hour.
- **Sky.** `SkySystem` was rewritten from Babylon's `SkyMaterial` to a custom
  dome shader: vertical gradient, warm horizon haze band, sun disc plus wide
  glow, and fbm cloud banks drifting with time.
- **Ocean.** Replaced `WaterMaterial` with a custom shader that bakes a
  sea-floor depth attribute per vertex, then grades turquoise -> teal -> deep
  blue, adds rolling shore foam bands, a sun-glitter lobe and a horizon fade
  into the sky haze. Alpha blending lets the wet sand read through the
  shallows.
- **Terrain.** The `MixMaterial` splat was replaced by a PBR material driven
  by a 512^2 atlas painted from the real heightfield (dry/wet sand bands, a
  foam lip at the waterline, grass, jungle tint by moisture, rock by slope,
  pale peak) plus a tiling micro-normal for sand grain and rock relief.
- **Vegetation.** Palms were rebuilt: curved tapered trunk built from ringed
  segments, twelve drooping feathered fronds cut from a transparent atlas,
  and a coconut cluster. Beach palms cluster around the camp. Ferns, beach
  grass and a fuller jungle canopy were added, and the shared wind shader now
  fades into the scene fog.
- **Rocks.** New `RockSystem`: icosphere boulders displaced by 3D value noise,
  with a large partially-submerged headland placed ahead-left of the spawn
  and ~90 boulders scattered across the island.
- **Camp set piece.** New `CampProps`/`BeachCamp`: thatched lean-to with
  layered roof, bedroll and crate; a stone-ringed fire with flame, ember and
  smoke particles plus a flickering point light; crate stack, barrel, clay
  pots, log seats, drying rack, rope, planks, driftwood and half-buried hull
  planks. Two cloth shards lie on the tideline (the other two start in the
  pack, so the tracker opens at 2/4).
- **Character.** The rig was rebuilt as an athletic woman with a hair bun,
  dark sports top and shorts, bare limbs, wristband and shoes, with PBR
  fabric/skin and a richer animation set (weight shift, counter-rotating
  arms, knee/foot roll, idle breathing, head look).
- **HUD.** Rewritten to the reference layout: objective tracker, 12-hour
  clock + DAY, six meters (hunger, thirst, energy, comfort, hygiene, health),
  a 10-slot hotbar bound to 1-9/0 with hand-authored SVG item icons, and
  B/I/J/C key hints.
- **Survival.** Comfort and hygiene are now real stats: fire/shelter/dry
  clothes raise comfort, filth and exhaustion lower it, swimming rinses,
  sprinting sweats, and health regen requires being fed, watered, clean and
  comfortable.
- **Missions.** The prologue chain became the "Getting Settled" objective
  board with live progress; saves were bumped to v2 because the survival
  stats changed shape.

### Verification

No browser binaries are reachable in this environment (Chromium needs NSS
libs that `apt` cannot fetch), so verification is split:

- `npm run build` (strict `tsc -b` + Vite) passes.
- A headless smoke test boots the whole scene under Babylon's `NullEngine`
  (terrain, sky, ocean, day/night, vegetation, rocks, camp, character rig,
  post-FX) and renders a frame.
- A projection test checks the opening shot numerically: survivor at x=0.35,
  fire at 0.62, lean-to roof at 0.78, crates at 0.84, water visible on the
  left, headland at 0.15, sun at the top-right, and an unobstructed view to
  the character.
- A jsdom test loads the real `index.html` and asserts the HUD renders
  "06:45 PM", "DAY 1", four objectives with one ticked and "2/4", the six
  meter widths, ten hotbar slots keyed 1-0 and the four key hints.

Shader compilation still only happens in a real WebGL context, so the sky
and ocean shaders are the one part not covered by an automated check.

### Playability gaps found while writing the "how do I play" notes

- **The crafting panel was unreachable.** `CraftingUI` existed and was
  constructed, but nothing opened it: no key binding and no button. Crafting
  was therefore impossible, and the "Craft a Stone Knife" objective could
  never complete. Added a `K` binding, a `Crafting (K)` button inside the
  inventory panel, a Craft button on the mobile bar, and made all panels
  mutually exclusive (`openPanel`) so two panels can no longer stack.
- **Flint and fibre had no source.** `stoneKnife`, `woodenSpear`, `bandage`,
  `stoneAxe`, `stonePickaxe` and `leanToKit` all require them, but trees only
  dropped wood, rocks only stone and bushes only berries -- so most of the
  recipe list was dead content. Rock nodes now alternate stone / flint
  nodules (two of seven are flint, with a darker material) and bushes
  alternate berry / fibre plants (paler foliage), and the interaction prompt
  names the resource so the player can tell them apart.
- Verified with a headless integration test that mirrors the real opening:
  seed the starting inventory, gather wood + flint + fibre, craft the knife
  (objective ticks), then the pickaxe and the lean-to kit.

### "Why is the whole game just brown?" (reported from a playtest)

Symptom: HUD perfect, clock running, but the 3D view was a flat warm-brown
fill with one small dark object, and no terrain, sea, sky, camp or palms.

- The brown is a *clue*: `DayNightSystem` sets `scene.clearColor` to the fog
  colour every frame, so anything that fails to draw shows up as exactly the
  fog colour, and the sky then blends into the fogged terrain with no visible
  horizon. A blank-looking scene is therefore never "nothing happened" -- it
  means meshes were skipped (failed effect / disabled) or the camera pose is
  degenerate.
- A real camera bug was found and fixed on the way: `PlayerCamera.update()`
  assigned `camera.target = Vector3.Lerp(...)` **every frame**, and the
  `target` setter calls `ArcRotateCamera.rebuildAnglesAndRadius()`, which
  recomputes alpha/beta/radius from the camera's current position. The orbit
  was therefore fighting itself; the opening pose is now applied through a new
  `PlayerCamera.snapTo(focus, alpha, beta, radius)` (focus first, angles after)
  and `update()` mutates `camera.target` in place with `Vector3.LerpToRef`.
  A headless test now drives the real `PlayerCamera` for 120 frames and
  asserts alpha/beta/radius do not drift and the camp stays in frame.
- Because the failure left no on-screen evidence, the game now ships
  `src/ui/Diagnostics.ts`: a red banner for shader-compile errors, window
  errors, unhandled rejections and caught render-loop exceptions, plus an F3
  panel with WebGL version, render size, mesh counts, per-system
  enabled/visible/material-ready flags, camera pose, player position vs ground
  height and fog state. It also runs a 5-second self-check that reports
  missing meshes, materials that never became ready, a NaN camera transform or
  "almost nothing is being drawn".
- Render-loop exceptions are now caught and reported instead of silently
  killing the frame.

### Second report: "WebGL 2, 472 meshes, everything ready, still brown"

The player pressed F3 and sent the report, which ruled out almost everything:
WebGL 2, 472 meshes (114 active, all ready), terrain/sky/ocean materials ready
and enabled, camera exactly at the authored pose (alpha 1.57, beta 1.42,
radius 3.20, y=1.48 above a 0.21 m beach), fog 0.0031, zero errors.

A headless screen probe from that exact pose (6x5 picks through the real
camera) showed a correct frame: sky in the top rows, the survivor at 3 m,
beach sand below, driftwood/lean-to at 15 m, a rock at 41 m. So the scene
graph is right and the *rendering* is wrong -- a post-processing composite
problem, not missing geometry.

- `SSAO2RenderingPipeline` is now opt-in (`ssao: true`) instead of on by
  default. It is the only effect that goes through the PrePassRenderer / MRT
  path, and when that path mis-composites what reaches the screen is the AO
  buffer itself: a flat, noisy, brown-grey wash with the scene barely visible,
  which is exactly the reported symptom. Everything else in the grade is a
  plain post-process.
- MSAA on the pipeline's render target is off (`samples = 1`, FXAA remains): it
  is a second suspect for a bad resolve and it was costing frames (the report
  showed 9 fps at 650x613). Bloom kernel 96 -> 64, grain 5.5 -> 4.2.
- Added `F4` (cycle full grade -> tone mapping only -> post-processing off) so a
  post-process bug can be bisected without a rebuild, and `F6` (read the
  framebuffer back and print it as a 40x16 ASCII luminance map in the F3 panel)
  so a "flat colour" report can be verified as flat from a machine I cannot
  open DevTools on. The F3 panel also gained screen probes (mesh name +
  distance at five points) and a `postFX on/off` line.
