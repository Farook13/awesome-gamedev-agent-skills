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
- ✅ Ocean with animated waves, reflections, and shallow/deep colour
  blending (Babylon `WaterMaterial`); swimming works.
- ✅ Dynamic lighting (sun/ambient/fog all react to time of day) and real
  shadow casting.
- ✅ Continuous day/night cycle (20 real minutes = 1 in-game day, HUD clock).
- ⬜ Weather (rain/storm/fog) — not implemented yet.
- 🟡 Environmental audio — synthesized ocean/wind/insect ambience loops and
  an adaptive music pad; no recorded/licensed tracks yet.
- 🟡 Character animations — full procedural state-machine animation on a
  placeholder rig; not a licensed skinned mesh yet.
- ⬜ Wildlife / animal AI — not implemented yet.
- ⬜ Enemy AI — not implemented yet.
- ✅ Survival statistics: health, hunger, thirst, energy, and temperature
  all tick, interact (starvation/dehydration/hypothermia/fall damage,
  campfire warmth), and drive a death/respawn loop.
- ✅ Inventory: grid UI, stacking, weight, categories, tool durability,
  equip-to-hotbar, consume items.
- ✅ Crafting: 9 recipes across tools/weapons/medicine/building materials,
  real ingredient consumption, UI shows lockedness by requirement.
- ✅ Building: foundation/wall/campfire placement with a live valid/invalid
  ghost preview, rotation, collision, and a working lit campfire (light +
  particles + cooking).
- ⬜ Combat — not implemented yet (no enemies/weapons damage loop yet,
  though `woodenSpear` exists as a craftable item for the future system).
- 🟡 Story missions — the Prologue chain (7 objectives) is fully
  game-state-driven (not scripted text); Chapters 1-8 are planned, not
  built.
- ⬜ Sarah as a companion — not implemented yet.
- ⬜ Abandoned military facilities / ancient ruins / underground lab — not
  implemented yet (biome zoning reserves space for them).
- ⬜ Guardian boss encounter — not implemented yet.
- ⬜ Three endings — not implemented yet.
- ✅ Persistent saves (localStorage, versioned JSON, autosave + manual save
  + continue flow).
- ✅ Responsive desktop UI (keyboard/mouse with on-screen key hints).
- ✅ Mobile UI (virtual joystick, camera drag zone, jump/sprint/crouch/
  interact/tool buttons, touch-friendly menus).
- 🟡 Performance optimization — thin-instanced vegetation, frustum-skipped
  shader materials, adjustable graphics quality (shadow map size + render
  scale); production bundle is not yet code-split (flagged in
  DEVELOPMENT_LOG.md as a follow-up).

## Controls reference

**Desktop**: WASD move · Mouse look (click canvas to lock pointer) · Shift
sprint · Space jump · C crouch · E interact · F use equipped tool · I
inventory · B build · M map · J journal · Esc pause.

**Mobile**: left virtual joystick to move, drag right half of the screen to
look, on-screen buttons for jump/sprint/crouch/interact/use-tool, icon
buttons for inventory/build/map/pause.
