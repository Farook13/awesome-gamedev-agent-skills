# Building for Android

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
