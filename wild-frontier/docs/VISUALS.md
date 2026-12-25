# Realism upgrade — what each requested feature became

The build is Three.js r160 (WebGL2) in a Capacitor WebView, plus a Unity C# port.
Some of the names on the list are Unreal-specific; where a feature does not exist
in this stack I say so and describe the equivalent that does.

| Requested | Status | Implementation |
|---|---|---|
| **PBR** | ✅ | `src/gfx.js` → `material()`. Every surface has albedo + **normal** + roughness maps, per-material metalness, `envMapIntensity`, ACES filmic tone mapping, sRGB output, HDR render targets. |
| **Real-time GI** | ✅ approximation | Image-based lighting: a procedural equirect sky is baked through `PMREMGenerator` into `scene.environment`, so every PBR surface picks up sky/horizon bounce light and reflections. Ultra adds **GTAO** (ground-truth ambient occlusion) for contact darkening where light can't reach. True path-traced GI is not possible in WebGL2 at playable framerates. |
| **Dynamic lighting & shadows** | ✅ | Directional moon with a shadow frustum that follows the player (1024² High / 2048² Ultra, PCF soft), animated fire point lights, muzzle-flash light, blast lights from exploding barrels, boss ember glow, plus baked contact shadows under every character. |
| **Normal mapping** | ✅ | Sobel-filtered height fields generate tileable tangent-space normal maps for concrete, brick, rust, brushed metal, wood grain, tile, plaster, asphalt, dirt, grass. Strength scales with the quality preset. |
| **High-quality PBR materials** | ✅ | 11 procedural material recipes with real physical parameters (roughness ranges, metalness per kind), tiling buckets to keep texel density consistent, wet sheen layer on city streets. |
| **Volumetric fog** | ✅ approximation | Exponential distance fog + drifting haze sprites (`VolumetricHaze`) that follow the player + additive light cones under every fire + bloom so emitters glow through the murk. Raymarched volumetrics are too expensive for mid-range Android GPUs. |
| **Niagara VFX** | ⚠️ engine-specific | Niagara is Unreal-only. The web build has a **GPU particle system** (`Vfx`): 2 additive/alpha point clouds, one draw call each, with muzzle flash, brass ejection, sparks, blood mist, explosion fire/smoke, embers and impact dust. In the Unity port, use the VFX Graph for the same effects. |
| **Chaos physics** | ⚠️ engine-specific | Chaos is Unreal-only. Implemented a light rigid-body layer: instanced debris chunks with gravity, ground bounce, settling and fade; explosions apply radial impulses to debris and knockback; destructible barrels explode and chain-damage zombies; bodies drop contact shadows. Full destruction meshes would need a real physics engine (Rapier/Ammo) — not wired in yet. |
| **LOD & occlusion culling** | ✅ partial | `THREE.InstancedMesh` for 90 trees, 260 grass tufts, 90 rocks → draw calls stay low. `DistanceCuller` hides decor past the fog line; frustum culling is automatic; shadow casters are limited by distance. WebGL has **no occlusion queries**, so this is visibility + distance culling, not true hardware occlusion culling. |
| **Vulkan** | ✅ where it exists | The web build runs on WebGL2 — inside Chrome/Android WebView that is ANGLE over **Vulkan** on modern devices, with GLES fallback. For a native engine build, `unity/Scripts/Editor/AndroidBuild.cs` sets the graphics API order to **Vulkan → GLES3**, enables Linear colour space, IL2CPP/ARM64, ASTC compression and landscape lock, then builds APK or AAB. |

## Quality presets

| Preset | Pixel ratio | Shadows | GTAO | Bloom | SMAA | Particles | Haze cards | Normal strength |
|---|---|---|---|---|---|---|---|---|
| Low | 0.70 | off | – | off | – | 220 | 0 | 0.35 |
| Medium *(default on phones)* | 1.0 | off | – | ✅ | – | 480 | 8 | 0.6 |
| High | 1.30 | 1024² | – | ✅ | – | 800 | 16 | 1.0 |
| Ultra | 1.75 | 2048² | ✅ | ✅ | ✅ | 1400 | 28 | 1.2 |

Dynamic resolution still runs on top: below ~40 FPS the renderer drops pixel ratio
to 0.62 and climbs back when frames recover.

## Performance notes

- Textures are baked once at load (256², tileable) and cached; material clones share
  the same image, so VRAM stays in the low tens of MB.
- The whole post chain is wrapped in `try/catch`: if a device can't compile a pass,
  the game silently falls back to direct rendering instead of showing a black screen.
- Instancing replaced ~400 individual meshes with 5 draw calls' worth of geometry.
- Particle pools are pre-allocated ring buffers — no per-frame allocation.

## Round 2 — characters and environment (`src/characters.js`)

Everything below is procedural: no downloaded models, no CDN, still works offline.

### Characters are jointed rigs, not boxes

| Rig | Built from | Joints that animate | Draw calls |
|---|---|---|---|
| Survivor (hunter) | capsules, lathed torso, torus collar, cones, spheres | hips, chest, head, 2× upper arm + forearm, 2× thigh + shin, coat | 16 |
| Zombie ×7 archetypes | capsules, displaced spheres, tori (ribs), cones (claws/spines), jaw | hips, chest, head, jaw, 2× upper arm + forearm, 2× thigh + shin, glow core | 12–15 |
| First-person weapon ×6 | cylinders, boxes with bevels, capsule grips, gloved hands | recoil group, muzzle light | 2 |

- Falloff from a real skeleton was the "boxy" complaint: the old models were a stack of
  boxes with no elbows or knees. Each rig now has **two-segment arms and legs**, a
  separate jaw, a hunched chest for zombies, and a cloth skirt on the survivor.
- Animation is shared across the player, campaign zombies, multiplayer remotes and the
  menu hero: thigh/shin bend, elbow bend, chest counter-rotation, head bob, jaw chatter,
  coat sway. Limb names are identical across every rig (`userData.limbs`).
- **Geometry baking keeps it mobile-friendly.** After construction each joint's meshes
  are merged (`BufferGeometryUtils.mergeGeometries`) into vertex-coloured
  cloth/skin + metal buckets. That took a survivor from 39 draw calls to 16 and a zombie
  from 27 to 12–15. Emissive parts (glow cores, eyes) are excluded from the merge so
  they can still pulse at runtime.

### The street is a place, not a row of crates

- **Buildings**: storefront band, cornice, parapet, floor ledges, roof clutter (AC units,
  water tanks, antennas), instanced window grids with a subset lit at night, collapsed
  slabs and non-uniform rubble — replacing the old single-box facades.
- **Street furniture**: raised sidewalks and curbs along the main street, 18 lamp posts
  with emissive heads, litter bins, sandbag barricades at four chokepoints, utility poles
  with sagging catenary wires.
- **Vehicles**: wrecked cars with rounded hood/boot, slanted glass, four tyres with rims,
  headlight/tail-light emissives, open doors on some.
- **Nature**: trees now have trunks + branch layer + a two-tier canopy; rocks are
  vertex-displaced icosahedra instead of dodecahedron chunks.

### Honest limits that remain

- No skinning/IK: limbs are separate meshes on a joint hierarchy, animated by code.
- Faces are suggested (glasses, jaw, eye glow), not modelled.
- Props (crates, barrels, sandbags) remain simple solids — the density and lighting
  around them carries the look, not their topology.
- No SSR/RT reflections — IBL plus the wet-sheen layer only.

Closing the remaining gap needs authored or scanned art plus a real skeleton; the model
and layout code can't produce those.
