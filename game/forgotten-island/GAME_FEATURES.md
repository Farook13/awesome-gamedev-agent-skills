# THE FORGOTTEN ISLAND — Feature List (current build)

A living checklist mirroring the master spec's acceptance criteria. ✅ = real,
playable, integrated. 🟡 = partially implemented. ⬜ = not started yet.

- ✅ Playable third-person character (Alex Carter) with WASD/joystick
  movement, mouse-look/touch-look camera, run/sprint/crouch/jump/swim.
- ✅ Explorable 3D tropical island (single seeded procedural island, ~260
  unit radius, coastline/hills/mountain region/river valley).
- 🟡 Terrain and biome variation (8 biome classifications exist and drive
  terrain texture + vegetation density + footstep sound; distinct POI
  structures per biome are not built yet).
- ✅ Custom-shader ocean: per-vertex sea-floor depth drives a
  turquoise-to-deep-blue gradient, rolling shore foam, sun glitter and a
  horizon fade into the same haze the sky uses; swimming works.
- ✅ Procedural golden-hour sky dome (shader: warm horizon band, sun disc +
  glow, drifting cloud banks) matched by the directional sun, ambient
  bounce, distance haze and a blurred 2048px shadow map with a
  player-following ortho frustum.
- ✅ Cinematic post-processing: ACES tone mapping, bloom, colour curves,
  FXAA/MSAA, chromatic aberration, animated grain, vignette and SSAO.
- ✅ Continuous day/night cycle (22 real minutes = 1 in-game day, 12-hour
  HUD clock + DAY counter). Opening at 18:45 = golden hour.
- ⬜ Weather (rain/storm/fog) — not implemented yet.
- 🟡 Environmental audio — synthesized ocean/wind/insect ambience loops and
  an adaptive music pad; no recorded/licensed tracks yet.
- 🟡 Character animations — full procedural state-machine animation on a
  placeholder rig; not a licensed skinned mesh yet.
- ⬜ Wildlife / animal AI — not implemented yet.
- ⬜ Enemy AI — not implemented yet.
- ✅ Survival statistics: hunger, thirst, energy, comfort, hygiene and
  health all tick and interact (starvation/dehydration/hypothermia/fall
  damage, campfire warmth, shelter, wet clothes, filth) and drive a
  death/respawn loop. Temperature still simulates behind "comfort".
- ✅ Inventory: grid UI, stacking, weight, categories, tool durability,
  equip-to-hotbar, consume items.
- ✅ Crafting: 11 recipes across tools/weapons/medicine/building materials
  (including the Stone Knife and Lean-To Kit),
  real ingredient consumption, UI shows lockedness by requirement.
- ✅ Building: foundation/wall/lean-to/campfire placement with a live
  valid/invalid ghost preview, rotation, collision, and a working lit
  campfire (stone ring, flame/smoke/ember particles, flickering light,
  cooking).
- ⬜ Combat — not implemented yet (no enemies/weapons damage loop yet,
  though `woodenSpear` exists as a craftable item for the future system).
- ✅ Objective board — the "Getting Settled" checklist (build a lean-to,
  collect 4 cloth shards, craft a stone knife, explore the island) is fully
  game-state-driven and rendered live in the HUD tracker, with the reference
  2/4 style progress counters. Later chapters are planned, not built.
- ⬜ Sarah as a companion — not implemented yet.
- ⬜ Abandoned military facilities / ancient ruins / underground lab — not
  implemented yet (biome zoning reserves space for them).
- ⬜ Guardian boss encounter — not implemented yet.
- ⬜ Three endings — not implemented yet.
- ✅ Persistent saves (localStorage, versioned JSON, autosave + manual save
  + continue flow).
- ✅ Reference-style HUD: objective tracker (top-left), 12-hour clock + DAY
  (top-right), six survival meters (bottom-left), 10-slot hotbar bound to
  1-9/0 (bottom-centre), key hints (bottom-right), hand-authored SVG item
  icons, blurred glass panels.
- ✅ Over-the-shoulder camera framing (shoulder offset, 49° FOV) and an
  opening shot composed like the reference: sea and rock headland left,
  survivor left-of-centre, camp right.
- ✅ Mobile UI (virtual joystick, camera drag zone, jump/sprint/crouch/
  interact/tool buttons, touch-friendly menus).
- 🟡 Performance optimization — thin-instanced vegetation, frustum-skipped
  shader materials, adjustable graphics quality (shadow map size + render
  scale); production bundle is not yet code-split (flagged in
  DEVELOPMENT_LOG.md as a follow-up).

## Controls reference

**Desktop**: WASD move · Mouse look (click canvas to lock pointer) · Shift
sprint · Space jump · C crouch · E interact · F use equipped tool ·
1-9/0 select hotbar slot · I inventory · K crafting (also a button in the
inventory) · B build · M map · J journal · Esc pause.

**Mobile**: left virtual joystick to move, drag right half of the screen to
look, on-screen buttons for jump/sprint/crouch/interact/use-tool, icon
buttons for inventory/build/map/pause.
