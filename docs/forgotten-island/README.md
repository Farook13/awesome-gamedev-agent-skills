# THE FORGOTTEN ISLAND

A complete, playable **open-world survival game in the browser** (PC + mobile), built from the
design doc: shipwreck opening → learn to survive → notebook mystery → military radio → FIND SARAH →
ancient ruins & Heart Seals → repair the radio tower → the Great Storm → the underground Heart
Chamber → **THE GUARDIAN** boss fight → **3 endings** (Escape / Guardian / Sacrifice) → free-roam survival.

![key art](assets/images/poster.jpg)

## Play it

```bash
cd forgotten-island
python3 -m http.server 8000        # or: npx serve .
# open http://localhost:8000
```

No build step and no CDN: Three.js is vendored in `assets/vendor/`. Progress autosaves to
`localStorage` (Continue on the menu). Works in a static preview/host too.

### Controls

| Action | PC | Mobile |
|---|---|---|
| Move | WASD / arrows | left joystick |
| Look | mouse (click to capture; drag works too) | drag right side |
| Attack / gather | Left mouse (hold bow to draw) | ⚔️ button |
| Interact | E | E button |
| Jump / swim up | Space | ⬆️ |
| Sprint | Shift | 🏃 toggle |
| Inventory / Craft / Build / Map / Journal | I / C / B / M / J | 🎒 🔨 🏕️ 🗺️ 📖 buttons |
| Rotate building | R | — (45° steps on confirm tap too) |
| Weapons | 1–6 or click the bottom slots | tap the bottom slots |
| Pause | Esc | ⏸️ |

**Story path:** wreck beach tutorials → old-house notebook (west) → military radio (east) →
FIND SARAH (north-east research station) → gather scrap/wire → ancient map + 3 Heart Seals (ruins) →
repair the north mountain tower → survive the Great Storm → enter the glowing fissure (south-west) →
play a recording → destroy 4 pylons → defeat the Guardian → use the Heart terminal to choose the ending.

## What's inside — "everything, from the sand to the sun"

### Code map (`js/`)
| File | Role |
|---|---|
| `main.js` | engine glue: loop, player controller, survival, combat, crafting/building, storm & boss scripting, save/load, input |
| `terrain.js` | the island heightfield — **one analytic function** drives the mesh, ground physics, minimap, placement and the printed map |
| `world.js` | terrain/ocean shaders, sky-sun-moon dome, lights, vegetation, shipwreck, house, military base, research station, tower, ruins, caves, Heart Chamber, resource nodes, player buildings |
| `physics.js` | gravity, ground follow, swimming buoyancy, spatial-grid circle/AABB colliders, separation steering, gravity projectiles |
| `creatures.js` | crabs, deer, boar, mutated boar, jungle cats, wolves, birds, leaping river fish, **Sarah AI**, **THE GUARDIAN** |
| `items.js` | 40+ items, all recipes, all 10 buildings |
| `story.js` | opening cinematic, dialogues, recordings, chapter quest chain, 3 endings |
| `audio.js` | procedural WebAudio: ambience mix by location/weather + synth cues + generative music |
| `ui.js` | HUD, compass, minimap/world map, inventory/craft/build/journal/settings panels, dialogue & cinematic UI |

### Textures (`assets/textures/`, generated — see `tools/generate_assets.py`)
`sand` (beach grains/ripples) · `grass` · `forest_floor` (leaf litter) · `rock` · `bark` (vertical
streaks) · `wood_planks` · `stone_bricks` (mossy ruins) · `rusted_metal` (military/lab salvage) ·
`canvas` (tents/sail) · `palm_leaf` (alpha fronds) · `volcanic` (basalt) · `detail_noise` (terrain
detail multiply). Terrain colour zones blend sand → grass → dark-forest floor → mud → rock by
height/slope/region in `world.js`, so the beaches, river banks, Dark Forest and summit all read
differently.

**PBR map set** (`assets/textures/pbr/`, derived procedurally in the generator): every base texture
also ships a **normal map** (Sobel from the surface height, wrap-tiled), a **roughness map**
(per-material range, e.g. rusted metal 0.38–0.85 vs sand 0.92+) and an **AO map** (cavity/grime
from height-vs-blur), all applied in `pbrMaterial()` (`world.js`). The terrain additionally uses
**runtime tileable value-noise fBm** (`js/noise.js`) for its detail albedo + a Sobel normal map,
and **baked vertex AO** in the heightfield hollows. Shadows are **soft PCF directional shadows**
(`PCFSoftShadowMap`, quality-scaled 512/1024/2048 maps, `normalBias` anti-acne) — see
`configureShadows()` in `world.js`. Regenerate anytime:

```bash
pip install Pillow numpy && python3 tools/generate_assets.py
```

### Audio (`assets/audio/`, generated WAV loops + live synthesis)
Loops: `ocean.wav` (swell), `wind.wav`, `rain.wav`, `campfire.wav` (crackle), `thunder.wav`,
`birds.wav` — mixed live by distance to shore/fire, altitude and weather. Synthesized cues:
chop/mine/swing, craft, eat/drink, hurt, splash, thunder, bow, rifle, explosion, radio static/beeps,
Guardian roar, heartbeat at low health, quest chime, plus a soft generative pad/pluck score that
tenses during the storm and boss fight. 🔊 button mutes.

### Lighting (`world.js` + `main.js`)
Shader sky dome (gradient, sun disc + glow, moon, hashed stars), hemisphere + ambient + a shadowed
directional **sun that orbits** (and becomes blue moonlight at night), exponential fog that thickens
at night/in the Dark Forest/during storms/underground, ACES tone mapping, and point lights for
campfires (nearest 3 lit), torches, the tower beacon, the fissure portal and the Heart/pylons.
Water shader adds sun glint and animated shore foam; ocean waves grow in storms.

### Mapping
Live minimap (north-up, player-centred: campfires, Sarah, hostiles, objective), compass ribbon with
objective tick, objective light-beacon in-world, and a full world map (M) over the painted survey
`assets/images/island-map.png` with all 8 regions labelled — terrain colours are sampled from the
same heightfield the game runs on.

### Physics
Custom character controller (acceleration, slope slowdown, jump, fall damage), buoyancy swimming,
spatial-grid colliders for trees/rocks/structures, creature separation, and pooled projectiles with
gravity (arrows, rifle rounds, Guardian bolts). Raft sailing floats on the wave function.

### Systems
- **Survival:** health/hunger/thirst/energy, eating, drinking (river/filter/collector/coconut), cooking, bandages, sleeping, respawn at shelter.
- **Gathering:** trees (chop), stick/stone piles, berry bushes, mango trees, coconut palms, mineral & crystal rocks, searchable wreck/military/research/ruin crates.
- **Crafting:** stone axe → spear → machete/bow/rifle, torch, rope/cloth, filters, bandages, cooked food, raft (station + unlock gated).
- **Building:** campfire, shelter, bed, wall, storage, workbench, farm plot (grows & harvests), spike trap (damages creatures), rain collector, torch post — with ghost placement validation.
- **Creatures & combat:** wander/flee/aggression AI (worse at night), melee/bow/rifle combat, loot (meat/hide/bone). Sarah follows, fights at range, teleports to catch up, and is story-essential.
- **Boss:** the Guardian — dormant in the Heart Chamber, wakes with a roar; shielded until its 4 pylons fall; 3 phases (faster bolts, claw sweeps, summons); Sarah targets it once the shield drops.
- **Weather & time:** clear/rain/storm cycles, lightning, day/night (420 s days), the scripted Great Storm night; regions darken/discover as you roam.
- **8 regions:** Shipwreck Beach, Green Forest, River Valley (carved river + waterfall + leaping fish), Dark Forest, Mountain Region, Military Base, Ancient Ruins, Heart Chamber.

## Honest scope notes
Stylised low-poly procedural art (no external model packs), dialogue is text with radio/synth
voice cues rather than recorded VO, the Heart Chamber is a teleport arena inside the mountain
cave system rather than long tunnel networks, and the raft is simple point-and-sail. Everything
in the design doc's systems list is playable; post-ending free-roam continues indefinitely.


## Live maps & ambient lighting (2026 update)
- **Live minimap + world map**: fog-of-war over 12 m cells you haven't explored (saved with your game), live creature dots (red = hostile), heading cone, pulsing objective marker, coordinates and zone names; the big map redraws every 600 ms while open.
- **Ambient/IBL lighting**: a PMREM environment baked from the sky dome lights all PBR materials; intensity follows the time of day. Hemisphere + ambient bounce fill, a counter-sun sky fill light, blob contact shadows under creatures/Sarah/the Guardian, a sun-glow sprite, two-layer noise-perturbed ocean specular, wind-swaying textured canopies, and a subtle cinematic colour-grade overlay.


## Graphics pass — real shoreline & richer terrain
- **Ocean**: a baked 256² terrain-height texture drives the water shader, so turquoise shallows and animated foam now hug the *actual* coastline (bays, headlands, river mouth) instead of perfect-screen rings; calmer vertex swell + softer sun glitter kills horizon banding.
- **Terrain**: 240-segment mesh (≈58k verts) with a richer sand→grass→forest→rock palette, dry-grass sun patches, lush dark riverbanks, wet-sand waterline, and a 512px procedural detail map (repeat 150) with stronger normal + roughness variation.
- **Vegetation**: alpha-tested crossed grass-blade cards (wind-swayed) instead of cones; twin offset canopy blobs on smoother detail-2 foliage with per-tree tint variation; bent twisted trunks in the Dark Forest; jittered 10-sided pines; new shoreline rocks and driftwood logs on the beaches.
- **Sky/clouds**: warm horizon glow around the sun, below-horizon haze to melt the sea into the sky, and soft alpha sprite cumulus instead of faceted spheres. Exposure/hemisphere/IBL rebalanced so colours stay saturated instead of washing out.


## Big graphics leap — painted terrain + real trees + bigger world
- **Terrain albedo is now a painted 1024² texture** baked per-pixel from the heightfield rules (wet sand → grass → forest floor, slope/altitude rock, dry sun patches, lush riverbanks, military dirt, volcanic basalt, underwater tint). Vertex colours now carry only the baked AO. Result: crisp mottled ground detail at every distance instead of 1.8 m colour cells.
- **Trees rebuilt from scratch**: tapered bent trunks with 4–5 real branches and crowns of crossed leaf-cluster cards (360 painted leaves per card) wrapped around a dark inner core — no more single faceted blobs. Dark Forest uses the same template with gloomy tints. Palms, pines, rocks and grass also scaled up so the world feels grand instead of miniature.
- **Full-resolution rendering** (pixel-ratio cap raised to 2 on touch devices too).


## Renderer terms → what the game actually uses (WebGL reality check)
- **Have**: PBR materials (colour+normal+roughness+AO map sets), ACES tone mapping in an HDR
  half-float pipeline, image-based lighting from a PMREM sky reflection probe, baked AO maps +
  terrain vertex AO, world-space **detail mapping** (two extra noise octaves blended near the
  camera), heightfield terrain (real displaced geometry, sharper than displacement mapping),
  foliage instancing, day/night + weather system, gradient sky atmosphere with sun disc/halo,
  heightfield-driven ocean shallows/foam, PCF-soft shadows.
- **Added in the post pass**: **SSAO** screen-space ambient occlusion (High quality, half-res),
  MSAA HDR resolve, and a **colour-grade** pass (saturation/contrast/vignette) at Medium+.
  Mist banks over the valley/beach act as fake volumetric height fog; fog density/colour are
  driven by weather and time of day.
- **Not possible in a browser WebGL game** (honest limits): ray/path tracing and Nanite-class
  virtualized geometry don't exist in WebGL2 (even high-end web demos fake them); SSR is replaced
  by fresnel sky reflections + IBL probes, GI by baked AO + IBL + SSAO; 4K/8K texture sets would
  need hundreds of MB of VRAM and crash phones (the terrain instead uses a 1536² painted albedo +
  shader detail octaves, which reads sharper than a static 4K map at distance).


## Reference-scene pass — golden-hour camp & HUD
Matching the composition of a photoreal survivor-camp reference (within WebGL limits):
- **Golden-hour grade**: the colour-grade pass now warms the whole frame as the sun nears the
  horizon (uWarm driven by sun elevation), stronger sunset sky palette, lifted twilight fill so
  dusk stays readable.
- **Rebuilt humans**: tapered two-part arms with skin forearms/hands, neck + jaw, two-part torso
  and pelvis, backpack with lid, bedroll and pocket; Sarah gets a bun, hair fall, narrower
  shoulders, wider hips, shorts and bare feet. Same animation pivots as before.
- **Campfire**: stone ring + teepee logs (unchanged) now with a rising smoke column (6 animated
  puffs) over the flickering flame/light.
- **Lean-to shelter**: tall front poles, low back poles, ridge pole and a slanted woven-thatch
  roof (procedural strand texture) replacing the flat leaf slab.
- **World dressing**: larger drooping palm fronds with coconut clusters, 550 fern/broad-leaf
  undergrowth plants in damp/shady spots, five displaced sea-stack rock islets offshore, and a
  waterfall rebuilt with a rocky cliff, three fall strips and pulsing mist puffs at the pool.
- **HUD like the reference**: quest checklist top-left (gold border + checkbox), survival bars
  bottom-left with circular icons (green health, pale bars), clock top-right, minimap under it,
  icon column mid-right, desktop key hints bottom-right, and a 10-slot hotbar bottom-center
  (weapons equip on click, consumables use on click, counts and key numbers shown).

## Terrain3D-style terrain generation (latest pass)

The island terrain now follows the approach of [Farook13/Terrain3D](https://github.com/Farook13/Terrain3D)
(a fork of TokisanGames' Terrain3D for Godot 4), ported to the browser:

- **Eroded heightfield** — the analytic island height is sampled onto a 384² grid and relaxed
  with talus-limited thermal erosion (4 iterations) at load, so cliffs shed scree and gullies
  instead of staying perfectly smooth. The river channel and seabed are protected, and gameplay
  site flattening still applies on top.
- **Splatmap layering** — a baked 1024² RGBA splat mask (R=sand, G=grass, B=rock, A=dirt),
  derived from height/slope/river rules, blends four repeating PBR detail layers in-shader.
- **Demo PBR textures** — the rock and grass layers (plus all rock props, the waterfall cliff
  and cave walls) use the `rock023` and `ground037` texture sets from the Terrain3D demo
  (`project/demo/assets/textures/`), downscaled to 512² in `assets/textures/terrain3d/`,
  with their normals blended by slope weight. Terrain3D is MIT-licensed; textures originate
  from ambientCG. The Godot C++ plugin itself cannot run in WebGL, so its terrain techniques
  (erosion + splat texturing) are reimplemented in `js/terrain.js` / `js/world.js`.
