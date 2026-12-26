# Play APOCALYPSE ZERO on an Android phone — step by step

**In a hurry / no Unity?** `.github/workflows/android-apk.yml` builds the APK
in GitHub Actions for you — see [`CI_APK.md`](CI_APK.md). The rest of this guide
is the manual, local route.

**Read this first:** this repository contains the *game source*, not a
ready-made APK. An APK only exists after **you** build it on a PC with Unity
installed (the sandbox that wrote this code has no Unity and no Android SDK, so
nothing was compiled here). Everything below is the exact sequence, including
the parts people usually trip over.

Total time: **~60–90 minutes**, most of it downloading and the first import.

---

## 0. What you need

| Item | Detail |
|---|---|
| PC | Windows 10/11 64-bit or macOS (Apple silicon or Intel) |
| Free disk | **25 GB** (Unity editor ~10 GB + Android SDK/NDK ~8 GB + project cache) |
| RAM | 8 GB minimum, 16 GB comfortable |
| Unity | **6000.3.30f1** with **Android Build Support** (see step 1) |
| Phone | Android **7.0 (API 24)** or newer, ~200 MB free |
| Cable | USB cable that transfers data (not a charge-only cable) |
| Unity account | Free Unity Personal account (required by Unity Hub) |

If your PC is a low-spec laptop, use the **Mono** scripting backend for the
first test build (step 7) — IL2CPP builds take far longer.

---

## 1. Install Unity Hub and the editor

1. Download **Unity Hub**: <https://unity.com/download> → install → sign in
   (create a free Personal license if needed).
2. In the Hub: **Installs → Install Editor → Archive / All versions**.
3. Pick **6000.3.30f1** (the exact version this project was authored against).
   *If that exact patch is no longer offered*, take any **6000.3.x** — then edit
   `ProjectSettings/ProjectVersion.txt` in the project to match what you
   installed (change both lines), and open the project normally.
4. In the module list, tick:
   - ✅ **Android Build Support**
   - ✅ **Android SDK & NDK Tools** (under Android Build Support)
   - ✅ **OpenJDK** (under Android Build Support)
   - Optional: *Windows Build Support (IL2CPP)* if you also want a PC build
5. Click **Continue → Install** and wait (~20–40 min).
   > Do **not** skip SDK/NDK/OpenJDK. Unity can "fix" this later, but builds
   > fail with confusing Gradle errors if they are missing.

Check it worked: Hub → Installs should show `6000.3.30f1` with Android modules.

---

## 2. Get the project onto your PC

The project lives in the `apocalypse-zero` folder of this repository.

```bash
# if you don't have it yet
git clone https://github.com/Farook13/awesome-gamedev-agent-skills.git
# the game is the apocalypse-zero/ subfolder
```

Or download the branch as a ZIP from GitHub and unzip it — keep the folder name
`apocalypse-zero`. Avoid putting it in a OneDrive/Dropbox-synced folder (sync
locks break Unity imports).

---

## 3. Open the project (first import)

1. Unity Hub → **Projects → Add → Add project from disk** → select the
   `apocalypse-zero` folder → **Open**.
2. Unity warns that the project was made with a different version if you picked
   another 6000.3.x — accept.
3. **Wait for the first import.** There is no `Library/` folder yet, so Unity
   generates it and compiles all scripts, and downloads packages (URP, Input
   System, AI Navigation, TextMeshPro, Test Framework). Expect 5–20 minutes.
   The progress bar sits on "Importing…" for a long time — that is normal.
4. When it finishes, the **Console** should have **no red errors**. If there are
   red errors, copy them and stop here (see Troubleshooting, §11).

---

## 4. One-time project setup (three menu clicks)

The menu bar now has an **Apocalypse Zero** menu.

1. **`Apocalypse Zero → Setup URP (optional)`**
   Switches the project to URP for nicer lighting. **You can skip it**: the game
   ships on the Built-in pipeline with the Standard shader, which is included in
   player builds and therefore guaranteed to render (URP shaders found only at
   runtime can be stripped from a build).
2. **`Apocalypse Zero → Build Bootstrap Scene`**
   Regenerates `Assets/Scenes/Bootstrap.unity` and registers it in Build
   Settings. The repo ships that scene, but regenerating guarantees a clean copy
   after a version change.
3. **`Apocalypse Zero → Configure Android`**
   Switches the active platform to Android and applies the whole mobile
   configuration in one go:

   | What it sets | Value |
   |---|---|
   | Package id | `com.apocalypsezero.game` |
   | Min / target SDK | 24 / automatic (highest installed) |
   | Architecture | **ARM64 only** (Play Store requirement) |
   | Scripting backend | **IL2CPP** |
   | Orientation | Landscape, both sides, portrait disabled |
   | Graphics APIs | **Vulkan**, falling back to **OpenGLES3** |
   | Output | APK (not .aab), release mode, no forced internet permission |

   The APK build menu runs this automatically, so you only need it by hand if
   you build through *File → Build Profiles*.

You only do these once per checkout.

### 4b. App icon (30 seconds, optional but makes it look like a real app)

1. **Project Settings → Player → Android → Icon**.
2. Set **Default Icon** (and the *Adaptive* background/foreground if offered) to
   `Assets/Textures/AppIcon.png` (512×512, ships in the repo).
3. The APK entry in the phone's launcher now shows the skull-Z icon instead of
   the default Unity cube.

---

## 5. Verify in the Editor first (2 minutes, saves you a build cycle)

1. Open `Assets/Scenes/Bootstrap.unity` (Project window → `Assets/Scenes`).
2. Press **Play** ▶.
3. You should see: an orbiting camera over the city → the **APOCALYPSE ZERO**
   lobby panel with CAMPAIGN / SURVIVAL / EXPLORATION / LOCAL CO-OP / NEW GAME
   / SETTINGS.
4. Click **CAMPAIGN** → HUD appears, WASD moves, mouse aims, left click fires,
   F loots, Esc pauses.

If the lobby is invisible, or the screen is black, fix that here before building
(§11). It is the same code path on the phone.

---

## 6. Prepare the phone (developer mode)

1. **Settings → About phone** → tap **Build number** 7 times → "You are now a
   developer".
2. **Settings → System → Developer options** → enable **USB debugging**.
   (Xiaomi/Redmi: also enable *Install via USB*. Samsung: Developer options →
   *USB debugging*; if `adb` is blocked, enable *Disable adb authorization
   timeout*.)
3. Plug the phone into the PC. On the phone, choose **File transfer / MTP**
   (not "Charge only"), then accept the **"Allow USB debugging?"** prompt
   (tick "Always allow").

Verify from a terminal:

```bash
adb devices
# List of devices attached
# R58XXXXXXXX     device        <- "device", not "unauthorized"
```

`adb` lives at:
- Windows: `C:\Program Files\Unity\Hub\Editor\6000.3.30f1\Editor\Data\PlaybackEngines\AndroidPlayer\SDK\platform-tools\adb.exe`
- macOS: `/Applications/Unity/Hub/Editor/6000.3.30f1/PlaybackEngines/AndroidPlayer/SDK/platform-tools/adb`

(Or install Android platform-tools separately.)

---

## 7. Switch the build target and check settings

`Apocalypse Zero → Configure Android` (step 4) already switched the platform.
If you skipped it: **File → Build Profiles** (Unity 6; older UI: *File → Build
Settings*) → select **Android** → **Switch Platform**. The first switch
re-imports all assets (~5–10 min).
2. **Project Settings → Player → Android** — verify:
   | Setting | Value |
   |---|---|
   | Package name | `com.apocalypsezero.game` |
   | Minimum API level | **24** |
   | Target API level | **34** (or "Automatic (highest installed)") |
   | Scripting backend | **IL2CPP** (set by Configure Android) |
   | Target architectures | ✅ **ARM64** only |
   | Default orientation | **Landscape Left** |
   | Active input handling | **Both** (already set) |
3. **Quick-test shortcut:** Project Settings → Player → *Other Settings* →
   Scripting Backend = **Mono**. Mono builds in ~2 minutes with no NDK and is
   perfect for a first "does it run on my phone" test. Switch back to IL2CPP for
   anything you distribute (Mono + ARM64 is allowed, ARMv7 is not).

---

## 8. Build the APK

**Option A — one click, builds and installs and launches:**

`File → Build Profiles → Android →` **Build And Run**

**Option B — build only, then install manually (§9):**

- `File → Build Profiles → Build` → save as e.g. `Builds/APOCALYPSE_ZERO.apk`
- or use the project's own menu: **`Apocalypse Zero → Build Android APK`**,
  which writes `Builds/APOCALYPSE_ZERO.apk` and configures IL2CPP, orientation
  and the package id for you.
- or headless from a terminal:

```bash
UNITY="/path/to/Unity" ./Tools/build_android.sh
```

First build takes 10–25 minutes (Gradle + IL2CPP). Later builds are much faster.
Watch the Console: `Build succeeded` → done.

---

## 9. Install it on the phone

Pick whichever works for you:

**A. Build And Run** — the game launches on the phone automatically.

**B. ADB (fastest, repeatable):**

```bash
adb install -r Builds/APOCALYPSE_ZERO.apk
adb shell monkey -p com.apocalypsezero.game -c android.intent.category.LAUNCHER 1
```

**C. No cable — copy the APK:**

1. Copy `Builds/APOCALYPSE_ZERO.apk` to the phone (USB storage, Google Drive,
   Telegram, email to yourself).
2. On the phone, open it with **Files** and allow **"Install unknown apps"**
   for that file manager when prompted.
3. Tap **Install → Open**.

> If you get **"App not installed"**: uninstall the previous
> `APOCALYPSE ZERO` first (signature/version clash), and free some storage.

---

## 10. First launch — what you should see

1. Landscape splash → **orbiting camera over the city** → the lobby panel.
2. Tap **CAMPAIGN** (or another mode). HUD appears: health/XP top-left, ammo
   bottom-right, objective top-centre, crosshair centre, **II** pause button
   top-right.
3. Controls on the phone:

   | Control | Action |
   |---|---|
   | Drag anywhere on the **left 40%** | virtual joystick (move) |
   | Drag on the **right side** | look / aim |
   | **FIRE** (bottom-right, big) | shoot (hold for automatic) |
   | **JUMP**, **RUN**, **CROUCH** | jump / sprint / crouch |
   | **USE** | loot container, enter/exit car, use workbench |
   | **BAG** (top-right) | inventory: heal with bandages/food |
   | **CRAFT** (top-right) | crafting: ammo, medkits, barricades, turret kits |
   | **BUILD** (top-right) | build mode: tap to cycle barricade → spikes → turret |
   | **PLACE** (appears in build mode) | build the selected piece in front of you |
   | **II** (top-right) | pause, save, skills, settings, lobby, quit |
   | **RESPAWN** (appears when you die) | respawn at the safehouse |
   | **1–5** (Bluetooth keyboard) | pistol / bat / shotgun / rifle / crossbow |

4. Zombies spawn around you within a few seconds — they are pooled and capped at
   40 alive, so framerate stays stable.
5. **Pause → SAVE GAME** to save. Saves also autosave every 90 s of play and
   live in `Android/data/com.apocalypsezero.game/files/ApocalypseZero/`.

**What the game does for you on a phone automatically**

- Caps at 60 FPS, disables vsync, keeps the screen awake, locks landscape.
- Picks **Low** quality on devices with under 3 GB RAM, otherwise **Medium** —
  only on a fresh install, so your own choice is never overridden.
- Renders at **80 % internal resolution** on low-end devices and upscales.
- Watches the real frame rate during play and **drops one quality tier** if it
  stays under 40 FPS (never raises it back, so it cannot oscillate).
- Fits the HUD/buttons inside the **safe area**, so notches and rounded corners
  do not cover them.
- Adds touch buttons for everything a keyboard would do: BAG, CRAFT, BUILD,
  PLACE (plus the pause menu for skills/settings/save).

**Manual performance tip:** if it still feels heavy, open **Pause → SETTINGS →
QUALITY: CYCLE** and pick **Low** (shadow distance 40 m, no pixel lights), then
**SAVE SETTINGS**.

---

## 11. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Console: `Assets/... .cs` compile errors on import | Wrong editor version or a missing package. Reopen the project so packages re-resolve; make sure you opened the `apocalypse-zero` folder itself, not the repo root. |
| Menu bar has no **Apocalypse Zero** menu | Scripts didn't compile. Fix the red console errors first — the menu is generated by `Assets/Scripts/Editor/SceneBuilder.cs`. |
| Lobby shows no 3D city / black screen | You skipped **Setup URP**, or the URP asset isn't assigned. Run it, then check *Project Settings → Graphics → Default Render Pipeline* is `UniversalRenderPipelineAsset`. |
| Buttons don't react (Editor) | EventSystem — the game creates one automatically; this only breaks if a scene asset was hand-edited. Regenerate with **Build Bootstrap Scene**. |
| `Bootstrap.unity` won't open / looks empty | Run **`Apocalypse Zero → Build Bootstrap Scene`**. (Even a blank scene boots the game: `Bootstrap.AutoBoot` is a runtime initializer.) |
| Gradle / `SDK not found` / `NDK not found` | Missing Android modules. Hub → Installs → gear on 6000.3.30f1 → **Add modules** → Android SDK & NDK Tools + OpenJDK. |
| `Gradle build failed` with Java errors | Wrong JDK. Let Unity use the bundled OpenJDK: *Project Settings → Player → Publishing Settings* trace the log; install the OpenJDK module rather than a system JDK. |
| Build hangs at "Building Gradle project" | First build resolves dependencies online — needs internet, and can take 20+ min. Do not cancel. |
| `App not installed` on the phone | Uninstall the old copy, free storage, or enable *Install via USB* (Xiaomi/Redmi). |
| Game installs but shows a black screen | Almost always URP (§4) or a target-API/ARM64 mismatch. Check `adb logcat -s Unity`. |
| Touch controls don't appear | They are added only on handhelds (`Application.isMobilePlatform`). In the Editor they don't show — that is expected. |
| 15–25 FPS | Settings → QUALITY = Low, close background apps. The game also auto-drops a tier under 40 FPS and uses 80 % render scale on weak devices. |
| Phone gets hot / throttles | Normal for a full 3D city on a mid-range phone; play 15–20 min sessions. |
| All sound is silent | No `AudioListener` — the game adds one to the player camera; if you customised the scene, check that Camera has an AudioListener. |

**Logs from the device (very useful for bug reports):**

```bash
adb logcat -s Unity ActivityManager
```

---

## 12. Optional: release/signed build

For a Play Store upload or a shareable APK you need your own keystore:

1. **Project Settings → Player → Publishing Settings → Create new keystore**
   (choose a password and keep it).
2. Set the alias and passwords, then build an **.aab** (Build Profiles → *Build
   App Bundle*) or a signed APK.
3. Target API must be the current Play requirement and **ARM64** must be enabled.

---

## 13. Known limits (so nothing surprises you)

- **Co-op is split-screen on one device**, not online.
- Character animation is procedural (scripted limb motion), not mocap.
- NavMesh is not baked — zombies use the built-in steering fallback.
- Audio is synthesized at runtime; nothing to download.
- The city is procedurally generated and repeats by design across 12 districts.

Details and the honest scope list: `docs/RELEASE.md`.
What to test once it runs: `docs/TESTING.md` (device checklist).
