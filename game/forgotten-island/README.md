# The Forgotten Island

A browser-based 3D survival adventure built with Babylon.js, living inside
the Babylon.js engine monorepo as an independent app (see
`DEVELOPMENT_LOG.md` for why).

## Run it

```bash
cd game/forgotten-island
npm install
npm run dev       # start the dev server (http://localhost:5173)
npm run build     # production build -> dist/
npm run typecheck # TypeScript check only
```

## Docs

- `DEVELOPMENT_LOG.md` — architecture decisions, milestone status, bugs
  found & fixed, next steps.
- `ASSET_MANIFEST.md` — exactly which assets are procedural/synthesized
  placeholders vs. production-ready, and why.
- `GAME_FEATURES.md` — feature checklist against the original spec, plus
  the full controls reference.

## Project layout

```
src/
  core/        engine bootstrap, scene manager, input, event bus, config, save game-state machine
  player/      controller, procedural animation rig, third-person camera
  world/       terrain/heightmap, ocean, sky, day-night, weather hooks, vegetation, resource nodes
  survival/    health/hunger/thirst/energy/temperature
  inventory/   item database + inventory manager
  crafting/    recipe database + crafting manager
  building/    placement system
  story/       mission manager
  audio/       synthesized SFX/music/ambience
  save/        localStorage save manager
  ui/          all HTML/CSS-driven interface panels + SVG item icons
```

## The look

The current build is tuned to the reference beach-camp screenshot: golden
hour at 18:45, a custom sky dome and ocean shader, PBR sand/rock, a palm
grove around a thatched lean-to and lit campfire, and a reference-style HUD
(objective tracker, clock + day, six survival meters, 10-slot hotbar bound to
**1-9/0**, key hints). Start at 18:45; press **K** (or the Crafting button in
the inventory) for recipes, **F** to chop/mine the node you're facing, **E** to
pick things up, **B** to build, **I** for the bag, **M** for the map. See `DEVELOPMENT_LOG.md` for what was changed and how
it was verified.
