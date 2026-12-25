# APOCALYPSE ZERO

AAA-style 3D zombie survival for Android, built with **Unity 6 + C# + URP**.
Open-world city with 12 districts, explorable interiors, multiple zombie
types with perception/FSM AI, third-person controller, weapons + workshop
upgrades, XP/levels/skills/achievements, animated 3D lobby, Campaign /
Survival / Exploration / Local Co-op modes, inventory/loot/crafting/base
building, drivable vehicles, mobile touch UI, graphics settings,
day/night + weather, and versioned saves.

## Quick start (PC, Unity Editor)

1. Install Unity Hub, then **Unity 6000.3.30f1** with **Android Build Support**
   (SDK/NDK + OpenJDK).
2. Open this folder (`apocalypse-zero`) in Unity. Wait for import.
3. Menu: **Apocalypse Zero > Setup URP** (once).
4. Open `Assets/Scenes/Bootstrap.unity` and press **Play**.

> If the scene ever looks empty or fails to open (e.g. after a version
> change), run **Apocalypse Zero > Build Bootstrap Scene** to regenerate it.
> The game also self-boots from any scene via a runtime initializer, so a
> blank scene still runs.

The whole game is built at runtime by `Bootstrap.cs` — no hand-authored
scenes to break.

## Play on Android

Step-by-step guide: **[`docs/ANDROID_GUIDE.md`](docs/ANDROID_GUIDE.md)**
(Unity install → URP setup → Android platform → build → install → controls →
troubleshooting).

Short version:

1. In Unity: **Apocalypse Zero > Build Android APK** (or File > Build Profiles
   > Android > Build And Run).
2. Install the APK on your phone (allow unknown sources) and play.

> No APK ships in this repo. An APK only exists after you build it in Unity
> (this sandbox has no Unity/Android SDK, so no APK could be built or tested
> here — see `docs/RELEASE.md`).

## Controls

Player 1 (desktop):

| Action | Input |
|---|---|
| Move | WASD |
| Look | Mouse |
| Fire | Left mouse |
| Reload | R |
| Jump | Space |
| Sprint | Left Shift |
| Crouch | C (hold; capsule shrinks) |
| Interact / loot / enter / exit car | F |
| Inventory | I |
| Crafting | C |
| Skills | K |
| Build mode (cycle piece) | B |
| Place build piece | G |
| Pause | Esc |

On Android the on-screen joystick replaces WASD, drag-to-look replaces the
mouse, and FIRE / JUMP / RUN / CROUCH / USE buttons sit on the right. A pause
button is always in the top-right corner.

Player 2 (local co-op, split-screen right half):

| Action | Input |
|---|---|
| Move | Arrow keys |
| Fire | Right Ctrl |
| Jump | / |
| Sprint | Right Shift |
| Crouch | , |
| Interact | . |
| Reload | ; |

Player 2 has no mouse, so its camera trails the character's facing.

## Layout

- `Assets/Scripts/Core` — GameManager, SaveSystem, DataLoader, Bootstrap
- `Assets/Scripts/Player` — controller, health, stats, inventory, camera, touch
- `Assets/Scripts/AI` — zombie FSM/perception, spawner
- `Assets/Scripts/Weapons` — hitscan/melee/projectile, workshop
- `Assets/Scripts/World` — city generator (12 districts), day/night, weather, loot, base building
- `Assets/Scripts/Vehicles` — drivable cars
- `Assets/Scripts/Missions` — campaign/survival/exploration/co-op, achievements
- `Assets/Scripts/UI` — lobby, HUD, inventory, crafting, skills, settings, pause, workshop
- `Assets/Scripts/Audio` — procedural SFX/ambience
- `Assets/Data` + `Assets/Resources/Data` — JSON game data (weapons, zombies, items, recipes, districts, skills, achievements, vehicles)
- `Assets/Models`, `Assets/Textures`, `Assets/Audio` — procedural assets
- `docs/` — architecture, development, testing, release notes

## Tests

```bash
./Tools/run_checks.sh          # everything below, in order
```

| Suite | What it proves |
|---|---|
| `Tools/tests/test_csharp.py` | every script parses (tree-sitter), one component per file, editor-only APIs confined to `Scripts/Editor` |
| `Tools/tests/test_data.py` | `Assets/Data/*.json` matches the C# DTOs, cross-references and recipe reachability, 12 districts, Resources mirror in sync |
| `Tools/tests/test_save.py` | save format contract, atomic write + `.bak` recovery, migration/clamping of hand-edited saves |
| `Tools/tests/test_links.py` | no call to a member that does not exist, no cross-class access to a private member, no unknown component type |
| `check_unity_project.py` | Unity folder/`.meta`/scene/asmdef layout (skills repo checker) |

These run **without Unity**. They cannot prove gameplay behaviour — see
`docs/TESTING.md` for the Play-mode and device checklists that must be run on
a machine with Unity installed.

## Build an APK

```bash
UNITY=/path/to/Unity ./Tools/build_android.sh
# or in the editor: Apocalypse Zero > Build Android APK
```

Output: `Builds/APOCALYPSE_ZERO.apk`. No APK is committed to this repo.
