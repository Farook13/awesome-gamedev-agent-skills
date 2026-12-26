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
