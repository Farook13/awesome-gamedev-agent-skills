# Release

## Status

Source-complete Unity 6 project. **No APK ships in this repository.**

An APK can only be produced by Unity with Android Build Support, and it must
be installed on a device before anyone claims it runs. The authoring sandbox
had no Unity, no Android SDK and no device, so nothing was compiled, built or
played here. Everything below is the exact procedure.

## Build an APK

GUI:
1. Unity 6000.3.30f1 with Android Build Support (SDK/NDK/OpenJDK).
2. Open the project, run **Apocalypse Zero > Setup URP** once.
3. (Optional) **Apocalypse Zero > Configure Android** — package id, min SDK 24,
   ARM64 only, IL2CPP, landscape, Vulkan+GLES3. The APK menu runs it anyway.
4. **Apocalypse Zero > Build Android APK** → `Builds/APOCALYPSE_ZERO.apk`.

Headless:

```bash
UNITY=/path/to/Unity ./Tools/build_android.sh
```

Install: `adb install -r Builds/APOCALYPSE_ZERO.apk`, then run the device
checklist in `docs/TESTING.md`.

## Release configuration

- Package `com.apocalypsezero.game`, min API 24, target API 34, IL2CPP.
- Landscape-only, 60 FPS target, Medium quality default.
- Bump the version in Player Settings before each release.
- Configure a keystore for store builds (not included).

## Honest scope notes

- **Local co-op is split-screen on one device**, not online. Online co-op
  would need Netcode for GameObjects plus a relay/backend; it is not
  implemented and not advertised as working.
- **Animation is procedural** (scripted limb/shake motion), not a mocap rig.
- **Audio is synthesized at runtime**; the WAVs in `Assets/Audio` are optional
  overrides.
- **NavMesh is not baked**; the AI ships with a steering fallback that needs
  no bake step.
- The city is procedural and repeated by design (12 districts, ~120 buildings).

## Future work

- Bake per-district NavMesh data and switch `ZombieAI` to full pathfinding.
- Online co-op (NGO + relay), Addressables content packs.
- Mobile Notifications for daily survival rewards.
- Authored character/zombie rigs with an animation state machine.
