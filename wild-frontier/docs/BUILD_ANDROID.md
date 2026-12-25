# Building for Android

## Option 0 — let GitHub build it (nothing to install) ✅ **already working**

A workflow in `.github/workflows/android-apk.yml` builds a real, signed-for-testing APK on
GitHub's runners (JDK 17 + Android SDK 34 are preinstalled there) and publishes it as a
GitHub Release asset.

**Download the current build:**
👉 https://github.com/Farook13/awesome-gamedev-agent-skills/releases

Look for the latest `Wild Frontier — Android build apk-…` pre-release and take the `.apk`
file (~6.4 MB).

**Install on the phone**
1. Download the `.apk` on the Android device (Chrome).
2. Tap the download → Chrome may warn about unknown sources → *Settings → Install anyway*
   (or *Allow from this source*).
3. Open **Wild Frontier** from the app drawer. It launches landscape, fullscreen, and the
   touch HUD appears automatically.

**Trigger a new build**
- Push any change under `wild-frontier/` (builds verify but don't publish), **or**
- Commit with `[apk]` in the message, **or**
- Actions tab → *Android APK* → **Run workflow** (checkbox for the release AAB).

**Signing secrets for a Play-Store AAB** (optional, repo → Settings → Secrets → Actions):

| Secret | Value |
|---|---|
| `KEYSTORE_BASE64` | `base64 -w0 wf-release.keystore` |
| `KEYSTORE_PASSWORD` | keystore password |
| `KEY_ALIAS` | `wildfrontier` |
| `KEY_PASSWORD` | key password |

With those set and "release" enabled, the workflow also produces
`app-release.aab` (upload to Play Console) and a release-signed APK.

What the build applies automatically (`scripts/patch-android.mjs`):
`screenOrientation="sensorLandscape"`, `configChanges` (no restart on rotate),
`hardwareAccelerated`, `usesCleartextTraffic` (LAN `ws://` co-op), fullscreen theme,
`largeHeap`, and the generated launcher icons.

---

## Option A — PWA (works today, no toolchain)

1. Host the `wild-frontier` folder on any HTTPS static host
   (Netlify drop, Vercel, GitHub Pages, Cloudflare Pages).
2. Open the URL in **Chrome on Android**.
3. Menu → **Add to Home screen** → launch from the icon.
4. It runs fullscreen, landscape, offline after the first load (all assets are local:
   `vendor/three.module.min.js`, no CDN).

This is the same build as desktop, so the campaign, touch controls and save system are
identical.

## Option B — Capacitor APK / AAB

Prerequisites on **your** machine (not available in the dev sandbox):
Android Studio (SDK 34, build-tools), JDK 17, Node 18+.

```bash
cd wild-frontier
npm install
npm i -D @capacitor/cli @capacitor/core @capacitor/android
npx cap init "Wild Frontier" com.wildfrontier.zombie --web-dir .
npx cap add android
npx cap sync android
```

`capacitor.config.json` essentials:
```json
{
  "appId": "com.wildfrontier.zombie",
  "appName": "Wild Frontier",
  "webDir": ".",
  "android": {
    "allowMixedContent": true
  },
  "server": { "androidScheme": "https" }
}
```

Landscape + fullscreen — in `android/app/src/main/AndroidManifest.xml`:
```xml
<activity
    android:name=".MainActivity"
    android:screenOrientation="sensorLandscape"
    android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"
    android:exported="true"
    android:theme="@style/AppTheme.NoActionBarLaunch">
```

Debug APK for testing:
```bash
cd android && ./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Release AAB for Play Store (needs a keystore):
```bash
keytool -genkey -v -keystore wf-release.keystore -alias wildfrontier \
        -keyalg RSA -keysize 2048 -validity 10000
cd android
./gradlew bundleRelease \
  -Pandroid.injected.signing.store.file=../wf-release.keystore \
  -Pandroid.injected.signing.store.password=*** \
  -Pandroid.injected.signing.key.alias=wildfrontier \
  -Pandroid.injected.signing.key.password=***
# android/app/build/outputs/bundle/release/app-release.aab
```
Play Console also wants `targetSdk 34` and an adaptive icon — both are set by the
default Capacitor template.

## Performance notes for mid-range phones

- Default graphics preset is **Medium** on touch devices (auto-detected).
- Dynamic resolution scaling is on by default: if FPS drops below ~40 the renderer
  steps pixel ratio down to 0.62, and back up when it recovers.
- Ultra sets pixel ratio up to 1.9 for flagships; Low drops shadows entirely.
- Particle counts, rain density and shadow maps all scale with the preset.

## Multiplayer on device

A phone cannot reach `ws://localhost:8080` — that would be the phone itself. Deploy
`server.js` (see `DEPLOY_MULTIPLAYER.md`) and enter its `wss://` URL in the game's
MULTIPLAYER screen. On a LAN you can use `ws://<your-pc-ip>:8080`.
