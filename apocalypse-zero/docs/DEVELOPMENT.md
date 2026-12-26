# Development

## Requirements
- Unity **6000.3.30f1** (see `ProjectSettings/ProjectVersion.txt`)
- Android Build Support: SDK, NDK, OpenJDK (for APK builds)
- Packages in `Packages/manifest.json`: URP 17.3.0, Input System 1.14.0,
  AI Navigation 2.0.10, TextMeshPro 4.2.1, Addressables 2.8.1,
  Mobile Notifications 2.4.0, Test Framework 1.6.0

## First import
1. Open the project in Unity, wait for import + domain reload.
2. **Apocalypse Zero > Setup URP** — creates URP assets in `Assets/Settings`.
3. **Apocalypse Zero > Build Bootstrap Scene** — (re)creates the scene if needed.
4. Open `Assets/Scenes/Bootstrap.unity`, press Play.

## Editing data
Edit `Assets/Data/*.json`, then copy the file to `Assets/Resources/Data/`
(same name) so `Resources.Load` finds it in builds. `DataLoader` also reads
`Assets/Data` directly in the Editor as a fallback.

## Scripts
- One MonoBehaviour/ScriptableObject per file; file name == class name.
- Every asset needs a `.meta` with a unique 32-hex GUID (generated for this
  repo; Unity regenerates on import if missing).
- New scenes: prefer runtime building via `Bootstrap` over hand-authored YAML.

## Building Android
- **Apocalypse Zero > Build Android APK** → `Builds/APOCALYPSE_ZERO.apk`
- Or File > Build Settings > Android > Build.
- Package: `com.apocalypsezero.game`, min API 24, target API 34, IL2CPP.
