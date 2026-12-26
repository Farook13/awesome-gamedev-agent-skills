# THE FORGOTTEN ISLAND — Asset Manifest

Every "asset" in this build is **original and generated at runtime by code**
— procedural geometry, procedural canvas textures, and synthesized audio.
Nothing was downloaded from an external model/texture/audio library (this
sandbox's network allowlist does not include any asset CDN, and no
pre-existing licensed art was available), so rather than fake placeholders
or broken links, every system below has a real, working, honestly-labelled
procedural implementation. This file tracks exactly what is procedural vs.
what a production pass should replace.

## Characters

| Asset | Status | Notes |
|---|---|---|
| Alex Carter (player) | **Procedural placeholder, now textured** | Built in `src/player/PlayerAnimationRig.ts` from primitive meshes (capsules + a tapered cylinder torso, not boxes) arranged into a real hierarchical "bone" structure (TransformNodes), driven by code-only procedural animation (idle/walk/run/sprint/crouch/swim/jump/fall/chop/mine/attack). Skin/shirt/pants/boots use real AI-generated photographic textures (`public/textures/skin.jpg`, `shirt.jpg`, `pants.jpg`, `boots.jpg`) instead of flat colors. I looked for a ready-made, properly-licensed rigged "survivor" model in every 3D asset source reachable from this sandbox (`BabylonJS/Assets` and `KhronosGroup/glTF-Sample-Models`, both on GitHub) and found only costume/mascot characters (a plush fox, a comedic "Fat Elvis", a clown, a low-poly astronaut) and no 25-year-old male survivor archetype -- none were usable, so the rig remains procedural geometry. The two user-supplied reference images were commercial/licensed character renders (not reproduced); this rig is an original design only loosely inspired by "athletic survivor" / "practical tactical outfit" archetypes. **Production replacement**: a licensed or commissioned rigged/skinned humanoid (e.g. Mixamo-rigged GLB) dropped in via `@babylonjs/loaders`, keeping the same state-machine API in `PlayerController`. **Known ceiling**: no amount of texturing changes the underlying primitive-capsule silhouette into a photorealistic human; this is as far as code-only geometry can go. |
| Sarah (companion) | **Not yet built** | Planned for the Chapter 4 content milestone. |
| Enemies / Guardian | **Not yet built** | Planned for the combat/endgame milestones. A rigged goblin/creature model (`mixamo/Characters/goblin_d_shareyko_optimized.glb`, CC BY 4.0, from `BabylonJS/Assets`) was found during the character search and is a good candidate base for a future mutant-creature enemy. |

## Environment art

| Asset | Status | Notes |
|---|---|---|
| Island terrain mesh | **Procedural** | `IslandHeightmap` (seeded value/fbm noise) + custom `VertexData` mesh in `TerrainSystem`. |
| Terrain textures (sand/grass/rock/peak-rock) | **Real AI-generated photographic textures** | `public/textures/sand.jpg`, `grass.jpg`, `rock.jpg`, `peak_rock.jpg`, generated as seamless/tileable images and loaded as real `Texture` objects in `TerrainSystem.ts`'s `MixMaterial` (replacing the earlier procedural-canvas-noise version). Production pass: full PBR sets (albedo+normal+roughness+AO) instead of diffuse-only. |
| Vegetation leaf/bark atlas textures | **Procedural canvas textures (unchanged)** | `ProceduralTextures.ts`'s `createPlantAtlasTexture`/`createFoliageAlphaTexture` pack trunk-bark and leaf-color regions into one shared atlas per plant type, with alpha-cutout foliage. Left procedural this round because replacing it safely requires rebuilding the atlas's alpha-channel cutout regions, which isn't verifiable without a live visual check in this sandbox -- flagged as the next visual-pass candidate. |
| Ocean | **Babylon built-in `WaterMaterial`** | Real engine feature (reflections, waves, Fresnel colour blend), not a placeholder — this is a legitimate production-quality technique already. |
| Sky | **Babylon built-in `SkyMaterial`** | Procedural atmospheric scattering, likewise a real production technique. |
| Trees / bushes / grass | **Procedural geometry** | Built from primitives (cylinders, spheres, planes) in `VegetationSystem.ts` / `ResourceNodeSystem.ts`, textured with a custom bark/leaf atlas canvas texture. Production pass: authored/licensed tree models with proper LOD billboards. |
| Buildings (foundation/wall/campfire) | **Procedural geometry** | Simple primitive boxes/cylinder with solid colour materials in `BuildingManager.ts` / `Campfire.ts`. Production pass: authored modular building kit meshes. |

## Audio

**No licensed recorded SFX or composed music tracks are included.** Every
sound in the game — footsteps per surface, chopping, mining, breaking,
crafting, pickups, UI clicks, splashes, thunder, looping ocean/wind/insect
ambience, and the adaptive music pad — is synthesized at runtime from
oscillators and filtered noise in `src/audio/AudioManager.ts`. This keeps
the game fully playable with real audio feedback for every interaction
instead of silence or fake asset references, but it is explicitly a
placeholder layer pending a production audio pass (licensed one-shot SFX
library + a composed adaptive score per `PART 9` of the brief).

## Icons / UI art

Item and UI icons currently use Unicode emoji glyphs as lightweight,
always-available stand-ins (`ItemDatabase.ts`, `RecipeDatabase.ts`,
`BuildingManager.ts`). Production pass: a licensed/commissioned icon set.

## Licensing note on the two user-supplied reference images

The images attached to the original request appear to depict existing
commercial characters/products (one resembling Nathan Drake from
*Uncharted*, the other a licensed collectible figure). Per the user's
explicit direction, they were used only as very general mood/archetype
references (athletic male survivor; practical tactical-survivor female) and
were **not** reproduced, traced, or used as direct generation input for any
asset in this project.
