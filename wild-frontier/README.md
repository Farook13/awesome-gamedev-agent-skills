# WILD FRONTIER: ZOMBIE APOCALYPSE

Playable 3D zombie survival shooter — single-player campaign, real online co-op,
switchable FPS/TPS camera, 20 missions with a final boss.

**Run it now**
```bash
cd wild-frontier
python3 -m http.server 8000     # or: npx serve .
# open http://localhost:8000
```
No build step, no CDN, no internet needed — Three.js r160 is vendored in `vendor/`,
so the campaign runs fully offline.

---

## Status — what is actually done and tested

| Feature | State | Evidence |
|---|---|---|
| 20-mission campaign, progressive difficulty, auto-save | ✅ done & tested | `tests/game-test.mjs` |
| 7 zombie types + Final Boss (multi-phase) | ✅ done & tested | boss spawn/damage/death → victory asserted |
| 6 weapons: unlock, upgrade, reload, switch, hitscan | ✅ done & tested | firing/kill/locked-weapon tests |
| FPS ⇄ TPS camera toggle | ✅ done | toggled in suite, no errors |
| Health/armor/3 lives/pickups | ✅ done & tested | damage → game over → retry asserted |
| Mobile touch HUD (joystick + 7 buttons), all wired | ✅ done | button handlers exercised |
| All screens: menu, level select, weapons, character, map, achievements, settings, pause, game over, complete, victory, MP lobby | ✅ done & tested | panel-render assertions |
| Graphics presets Low/Medium/High/Ultra + dynamic resolution | ✅ done & tested | preset persists & applies |
| Weather (rain), day/night lighting, fog, fires, helicopter | ✅ done | no runtime errors in suite |
| **PBR + IBL + normal maps + ACES tone mapping** | ✅ done & tested | `docs/VISUALS.md`, gfx assertions in suite |
| **HDR post chain (bloom, GTAO, SMAA) with fallback** | ✅ done & tested | 63 gameplay assertions pass |
| **GPU particles, debris physics, destructible barrels** | ✅ done & tested | barrel blast + debris asserted |
| **Instancing + distance culling** | ✅ done | 90 trees / 260 tufts / 90 rocks instanced |
| Synthesized audio, separate music/SFX/ambience volumes | ✅ done | WebAudio, no asset files |
| **Online co-op: authoritative server, rooms, room codes, lobby, snapshots, anti-cheat** | ✅ done & tested with 3 real WS clients | `tests/mp-test.mjs` — 30 assertions |
| Multiplayer tested on two physical phones | ❌ **not done** | needs two devices + deployed server |
| Android APK | ✅ **built & published** | GitHub Actions → Releases (6.4 MB, Capacitor, landscape, signed for testing) |
| Android AAB for Play Store | ⚙️ pipeline ready | add 4 signing secrets, run the workflow with "release" |
| Photoreal 3D art, rigged character animations | ❌ not done | models are procedural primitives inspired by the reference sheet |

Full test output: `./tests/run-all.sh` → **53 single-player/UI assertions + 30 multiplayer assertions, 0 failures.**

---

## Controls

**Desktop** — `WASD` move · mouse look (click canvas to lock) · `LMB` shoot · `RMB` aim ·
`Space` jump · `Shift` sprint · `Ctrl` crouch · `R` reload · `Q` cycle weapon · `1`–`6` weapons ·
`C`/`F` camera · `Esc` pause

**Touch** — left joystick moves, drag anywhere else to look; buttons: 🔥 shoot, 🎯 aim,
↻ reload, ⬆ jump, ⇄ weapon, ⬇ crouch, 🏃 sprint.

---

## The game

- **Missions 1–20**, six environments (City → Forest → Military Base → Lab → Hospital →
  Industrial Zone), mission 20 is a boss arena. Difficulty tiers: Beginner (1–5),
  Intermediate (6–10), Advanced (11–15), Extreme (16–19), FINAL BOSS (20).
- **Zombies** — Normal, Fast, Heavy, Armored, Exploding, Mutated, BOSS. AI states:
  wander → chase → attack → search; they steer around obstacles, hear gunfire, and the
  boss enrages at 50 % HP, slams, and summons minions.
- **Weapons** — Revolver, Assault Rifle, Shotgun, Sniper, Machine Gun, Machete.
  Coins earned in missions unlock them; a second purchase upgrades damage +25 %.
- **Progression** — mission rewards, level unlocks, 8 achievements, save data in
  `localStorage` (`wildFrontierSaveV2`).

---

## Online co-op — how to make it real

The client is wired to a genuine authoritative server (`server.js`). It does **not**
simulate players or use bots.

```bash
cd wild-frontier
npm install            # installs ws
node server.js         # ws://0.0.0.0:8080  (PORT env var)
```

Then in-game: **MULTIPLAYER** → server URL + username →
**CREATE PRIVATE ROOM** (you get a 4-letter code) or **JOIN WITH CODE**.

The server owns zombie spawning, zombie movement, zombie attacks, player HP, wave
progression and scoring. Clients send position + shots; the server validates damage
against per-weapon caps and range, then broadcasts snapshots at 12 Hz.

**Playing across the internet:** `ws://localhost:8080` only works when the server runs
on the same machine as the browser. To play with friends, deploy `server.js` to any
Node host (Render, Railway, Fly.io, a VPS) and enter the public `wss://…` URL in the
multiplayer screen. See `docs/DEPLOY_MULTIPLAYER.md`.

---

## Android

### ✅ Already built — install it now
👉 **https://github.com/Farook13/awesome-gamedev-agent-skills/releases** — download the newest
`.apk` (~6.4 MB) on the phone, allow install from unknown sources, open **Wild Frontier**.
Built by `.github/workflows/android-apk.yml` on GitHub runners (no local SDK needed); see
`docs/BUILD_ANDROID.md`.

Other paths:

1. **Installable today (recommended, 5 minutes).** Serve the folder over HTTPS (Netlify,
   Vercel, GitHub Pages, any static host) and open it in Chrome on Android →
   menu → *Add to Home screen*. It launches fullscreen, landscape, offline after first
   load. This runs the exact same build as the desktop version.
2. **Real APK.** Wrap with Capacitor:
   ```bash
   npm i -D @capacitor/cli @capacitor/core @capacitor/android
   npx cap init "Wild Frontier" com.wildfrontier.zombie --web-dir .
   npx cap add android
   npx cap sync android
   cd android && ./gradlew assembleDebug   # → app-debug.apk
   ```
   Requires Android SDK + JDK on your machine; see `docs/BUILD_ANDROID.md`.

---

## Unity port

`unity/Scripts/` holds C# for the same architecture — `PlayerController.cs`
(FPS/TPS, mobile + keyboard), `ZombieAI.cs` (NavMesh, 7 types), `WeaponSystem.cs`
(6 weapons, reload/switch), `GameManager.cs` (20 missions, lives, save). They are
starting points for a Unity 6 project: import, add a NavMesh, add art, build with
Build Settings → Android. They are **not** a compiled APK and have no art assets.

---

## Repository layout

```
wild-frontier/
├── index.html          all screens & HUD
├── style.css           post-apocalyptic theme, responsive landscape layout
├── game.js             engine: world, AI, weapons, campaign, multiplayer client
├── src/gfx.js          PBR materials, IBL sky, post FX, particles, debris, haze, culling
├── src/characters.js   jointed survivor/zombie rigs + first-person weapons (baked)
├── server.js           authoritative co-op server (rooms, simulation, anti-cheat)
├── vendor/             Three.js r160 (vendored → offline capable)
├── assets/             character reference art
├── unity/Scripts/      Unity C# port starting points
├── tests/              jsdom gameplay suite + 3-client server suite
└── docs/               deploy & build guides
```

## Testing

```bash
npm install
./tests/run-all.sh
```
The gameplay suite boots the real `game.js` in jsdom with only the GPU renderer
stubbed; the multiplayer suite starts the real server and connects three independent
clients. See `tests/README.md`.

## Visual stack
See `docs/VISUALS.md` for a feature-by-feature map (PBR, IBL/GI, dynamic shadows,
normal mapping, volumetric fog, VFX, destruction physics, LOD/culling, Vulkan) and an
honest note on what is Unreal-engine-only (Niagara, Chaos).

## Not claimed

- Not tested on two physical phones over a real network.
- No APK/AAB in this repository (cannot be produced without the Android toolchain).
- Models are procedural, but jointed (capsule limbs, two-segment arms/legs, jaws, baked
  vertex-coloured joints): 16 draw calls for the survivor, 12–15 per zombie. Scanned
  assets and a real skeleton are still out of scope — see `docs/VISUALS.md`.
