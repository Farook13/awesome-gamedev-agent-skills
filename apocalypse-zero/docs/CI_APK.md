# Get the APK built in the cloud (no Unity on your PC)

The repo ships a GitHub Actions workflow that builds the Android APK for you:
**`.github/workflows/android-apk.yml`**. You add your Unity licence as a
repository secret once, press a button, and download a ready-to-install
`APOCALYPSE_ZERO.apk`.

Why this exists: Unity cannot run in the environment where the game's code was
written (no Unity install, no Android SDK, and those downloads are unreachable
there), so the only honest way to get a real APK is to let a machine with Unity
build it. GitHub's runners, driven by
[game-ci](https://game.ci), are that machine.

---

## 1. What the workflow does

1. Checks out the repo and caches `apocalypse-zero/Library` (keeps reruns fast).
2. Starts `game-ci/unity-builder` with target **Android**.
3. Calls the project's own build entry point
   `ApocalypseZero.Editor.SceneBuilder.BuildAndroidCI`, which:
   - applies the Android configuration (package `com.apocalypsezero.game`,
     min SDK 24, **ARM64 only**, **IL2CPP**, landscape, Vulkan + GLES3),
   - puts `Assets/Scenes/Bootstrap.unity` in the build list,
   - exports **`build/Android/APOCALYPSE_ZERO.apk`**,
   - exits non-zero if the build fails, so CI turns red instead of shipping a
     broken artifact.
4. Uploads the APK as the artifact **`APOCALYPSE_ZERO-apk`**.

A green run on a cold cache takes roughly 20–40 minutes (IL2CPP is slow);
cached reruns are much faster.

---

## 2. Add your Unity licence (one time)

Go to **GitHub → your fork → Settings → Secrets and variables → Actions →
New repository secret**.

### Personal / free licence — three secrets

A Personal licence in CI is a **`.ulf` file plus the Unity account that owns
it**. `game-ci/unity-builder` reads the serial out of the `.ulf` and logs in
with your email/password, so setting only `UNITY_LICENSE` fails at activation
with `License activation strategy could not be determined`. Set all three:

| Secret | Value |
|---|---|
| `UNITY_LICENSE` | the **entire** `Unity_lic.ulf` file contents (it is XML) |
| `UNITY_EMAIL` | the Unity account email that activated the licence |
| `UNITY_PASSWORD` | that account's password |

How to get the `.ulf` (this is the "activate a free personal licence" step —
it needs Unity Hub, not a full editor install):

1. Install **Unity Hub** and sign in with the account you want CI to build with.
2. **Preferences → Licenses → Add → Get a free personal license.**
   *Do not skip this button* — a licence can show as active in Hub while no
   `.ulf` file exists yet.
3. Grab the file:
   - Windows `C:\ProgramData\Unity\Unity_lic.ulf`
   - macOS `/Library/Application Support/Unity/Unity_lic.ulf`
   - Linux `~/.local/share/unity3d/Unity/Unity_lic.ulf`
4. Paste its full contents into the `UNITY_LICENSE` secret.
5. **Sign out of Unity Hub** afterwards (Hub 3.7+ has no "Return license"
   button; signing out gives the seat back so CI does not collide with it).

Reference: <https://game.ci/docs/github/activation>

### Plus / Pro licence — three secrets

| Secret | Value |
|---|---|
| `UNITY_EMAIL` | your Unity account email |
| `UNITY_PASSWORD` | your Unity account password |
| `UNITY_SERIAL` | your serial key (`XX-XXXX-XXXX-XXXX-XXXX-XXXX`) |

Do **not** put credentials anywhere else — the workflow reads only these
secrets, and they are never printed.

---

## 3. Run it

**Actions → Android APK → Run workflow → Run workflow** (branch: the one holding
the game, e.g. `arena/…`). Same thing from a terminal:

```bash
gh workflow run "Android APK" --ref <branch-with-the-game>
gh run watch
```

The job refuses to start Unity if the licence secrets are missing, so a
misconfigured repo fails in seconds with a message naming the missing secret
instead of burning 150 minutes.

It also runs automatically when you push a tag like `v1.0.0`:

```bash
git tag v1.0.0
git push origin v1.0.0
```

### Download and install

1. Open the finished run → **Artifacts → APOCALYPSE_ZERO-apk** → download the
   ZIP.
2. Unzip → `APOCALYPSE_ZERO.apk`.
3. Install it:
   - **Phone over USB:** `adb install -r APOCALYPSE_ZERO.apk`
   - **No cable:** copy the APK to the phone (Drive / Telegram / email) and tap
     it, allowing "install unknown apps".

The artifact is signed with CI's debug keystore, which is fine for installing
and playing. For Play Store upload you need your own keystore (§6).

---

## 4. Choosing the Unity version

By default the workflow uses `unityVersion: auto`, i.e. whatever
`apocalypse-zero/ProjectSettings/ProjectVersion.txt` says (`6000.3.30f1`).

Verified at the time of writing: game-ci **does** publish a Linux Android image
for this exact patch — `unityci/editor:ubuntu-6000.3.30f1-android-4` (8.8 GB,
published 2026-12-03) — so the pinned version needs no override.

If a future patch bump outruns game-ci, the job fails early with a "version not
found" / "unable to find image" error. Fix it in one of two ways:

- Run the workflow with the **`unity_version`** input set to a version game-ci
  publishes (they track LTS releases, see
  <https://game.ci/docs/docker/versions>), or
- Change `ProjectSettings/ProjectVersion.txt` (both lines) to that version and
  commit. Any `6000.x` editor opens the project.

---

## 5. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Missing Unity License File and no Serial was found` (seen on the first run of this workflow) | No `UNITY_LICENSE` secret yet — that is the whole §2 step, nothing is wrong with the game. |
| `License activation strategy could not be determined` | `UNITY_LICENSE` is set but `UNITY_EMAIL`/`UNITY_PASSWORD` are missing. A Personal licence needs all three (§2). |
| `No valid Unity license` / `License is not valid` | `UNITY_LICENSE` truncated, or exported for another account. Re-do §2 and paste the full `.ulf`. |
| `Unable to find image 'unityci/editor:…'` | That Unity patch has no CI image — see §4. |
| Job times out at 150 min | Cold cache + IL2CPP on a slow runner. Re-run (the Library cache now exists), or build locally (§7). |
| `Build failed with 1 error` in the Unity log | Open the run → expand **Build APK** → search for `error CS`. That is a real compile error in the project: fix it, or send me the log line. |
| APK installs but the screen is black / pink | The project builds on the Built-in pipeline by default (Standard shader), so this would indicate a broken material or a stripped shader — send the `adb logcat -s Unity` output. Do **not** run *Setup URP* before building unless you keep the URP asset in the build. |
| `Artifact not found` | The build method wrote nothing — check the Unity log for the exit reason. |
| `App not installed` on the phone | Uninstall the previous copy (different signing key) and free storage. |

---

## 6. Signed release (Play Store)

The default job produces an installable APK signed with a debug key. For a
store build you need your own keystore:

1. Create one locally (Unity: *Player Settings → Publishing Settings → Create
   new keystore*, or `keytool -genkeypair`).
2. Base64-encode it: `base64 -w0 user.keystore > keystore.b64`.
3. Add secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`,
   `ANDROID_KEYALIAS_NAME`, `ANDROID_KEYALIAS_PASS`.
4. In the workflow, pass them to `game-ci/unity-builder`:

   ```yaml
   with:
     targetPlatform: Android
     androidExportType: androidAppBundle   # .aab for Play Store
     androidKeystoreName: user.keystore
     androidKeystoreBase64: ${{ secrets.ANDROID_KEYSTORE_BASE64 }}
     androidKeystorePass: ${{ secrets.ANDROID_KEYSTORE_PASS }}
     androidKeyaliasName: ${{ secrets.ANDROID_KEYALIAS_NAME }}
     androidKeyaliasPass: ${{ secrets.ANDROID_KEYALIAS_PASS }}
   ```

Keep that keystore forever — Play Store updates must be signed with the same key.

---

## 7. Equivalent local builds

If you would rather build on your own machine:

```bash
# with Unity installed (any OS)
UNITY=/path/to/Unity ./Tools/build_android.sh

# or with Docker, mirroring CI
docker run --rm -v "$PWD":/project -w /project \
  unityci/editor:ubuntu-6000.3.30f1-android-4 \
  unity-editor -batchmode -nographics -quit \
  -projectPath /project/apocalypse-zero \
  -executeMethod ApocalypseZero.Editor.SceneBuilder.BuildAndroidCI \
  -logFile - 
```

Or in the editor: **Apocalypse Zero → Build Android APK**.

Full manual path, including Unity installation and phone setup:
[`ANDROID_GUIDE.md`](ANDROID_GUIDE.md).
