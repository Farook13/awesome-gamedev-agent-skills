# Testing

## Automated (no Unity required)

```bash
./Tools/run_checks.sh
```

| Suite | Covers |
|---|---|
| `Tools/tests/test_csharp.py` | C# syntax via tree-sitter, one attachable component per file, namespace present, no TODO/FIXME, no `UnityEditor` outside `Scripts/Editor` |
| `Tools/tests/test_data.py` | JSON schema vs. `DataLoader` DTOs, unique ids, weapon→ammo→item references, recipe reachability, 12 districts with `{x,y}` centres, `Assets/Data` ↔ `Assets/Resources/Data` parity |
| `Tools/tests/test_save.py` | save field/type contract, atomic temp+rename, corrupt-save `.bak` recovery, forward compatibility, migration defaults and clamps |
| `Tools/tests/test_links.py` | approximate linker: `Type.Member` and inferred-local member calls, private-member access from other classes, `AddComponent<T>`/`GetComponent<T>`/`Load<T>` type existence |
| `check_unity_project.py` | `.meta` coverage, scene references, folder layout (from the skills repo) |

`test_csharp.py` and `test_links.py` need `tree-sitter` + `tree-sitter-c-sharp`
(`pip install tree-sitter tree-sitter-c-sharp`). Without them
`test_links.py` reports SKIP and `test_csharp.py` falls back to brace balance.

What these suites **cannot** prove: rendering, physics, input, audio, frame
rate, or that the game is fun. That needs Unity.

## Continuous integration

Two workflows live at the repo root:

| Workflow | Trigger | What it does |
|---|---|---|
| `.github/workflows/checks.yml` | push / PR touching `apocalypse-zero/**` | installs tree-sitter and runs every suite below on Ubuntu |
| `.github/workflows/android-apk.yml` | manual (`workflow_dispatch`) or a `v*` tag | builds the real Android APK with game-ci and uploads it as an artifact |

Enabling the APK job needs one Unity licence secret — see
[`CI_APK.md`](CI_APK.md).

## Play-mode checklist (Unity 6000.3.30f1)

Boot / lobby
- [ ] Opening any scene and pressing Play boots the game (auto-boot initializer).
- [ ] Lobby orbits the city, all four mode buttons plus NEW GAME and SETTINGS respond to clicks.
- [ ] HUD appears after a mode is chosen; the lobby camera stops orbiting.

Player
- [ ] WASD moves camera-relative; mouse orbits; Space jumps; Shift sprints; C shrinks the capsule.
- [ ] F loots the nearest container, enters the nearest car, opens the nearby workbench.
- [ ] Pause button (top-right) and Esc both open the pause menu; Esc closes submenus.

Combat / AI
- [ ] Zombies spawn outside the view, walk to the player, attack, and die with XP + loot.
- [ ] Kills grant XP; level-ups fire the HUD message and sound.
- [ ] Melee weapon hits multiple zombies inside the arc; turret/spike damage nearby zombies.

Economy
- [ ] Loot pickups are collected on contact; inventory (I) shows stacks.
- [ ] Bandage/food heal; crafting consumes ingredients atomically; insufficient materials are refused.
- [ ] Workshop upgrades cost scrap and raise damage ~15% per level.

World
- [ ] Day/night cycle moves sun/moon and advances `Day` after midnight.
- [ ] Weather changes fog/rain; night increases zombie aggression.
- [ ] Vehicles drive, run over zombies, take damage, and stop at zero health.

Saves
- [ ] Pause → SAVE GAME → Lobby → mode button restores position, inventory, level, day.
- [ ] Autosave fires after ~90 s of play; quitting without saving keeps the autosave.
- [ ] Corrupting the save file by hand still loads the `.bak`.
- [ ] NEW GAME wipes progression and grants the starting kit.

Local co-op
- [ ] Choosing LOCAL CO-OP splits the screen: player 1 left, player 2 right.
- [ ] Arrow keys move only player 2; P2 fires with Right Ctrl and its camera trails its facing.
- [ ] Leaving co-op (lobby, non-co-op mode) restores the full-screen camera.

## Device checklist (Android)

- [ ] APK installs and launches on min API 24, target API 34.
- [ ] 60 FPS on a mid-range phone at Medium quality; no GC spikes while 20+ zombies are alive.
- [ ] Joystick, drag-look and all five buttons work; no UI under the notch.
- [ ] 30-minute session without thermal crash; save survives an app kill.
- [ ] Rotating the device keeps landscape.

## Known limits

- No Unity or Android SDK in the authoring sandbox: nothing here was compiled
  or run. The suites above are static analysis, not a build.
- NavMesh is not baked, so zombies use the steering fallback path.
