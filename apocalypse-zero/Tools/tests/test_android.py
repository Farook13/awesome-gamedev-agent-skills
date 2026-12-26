#!/usr/bin/env python3
"""Checks that the project is configured as an Android game.

Verifies project/player settings, packages, the editor build tooling and the
mobile runtime layer (touch buttons, safe area, platform setup). Runs without
Unity:  python3 Tools/tests/test_android.py
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
failures = []
checks = 0


def check(cond, msg):
    global checks
    checks += 1
    if not cond:
        failures.append(msg)


def read(rel):
    path = ROOT / rel
    check(path.exists(), f"missing file: {rel}")
    return path.read_text(encoding="utf-8") if path.exists() else ""


# ---- editor version + Unity 6 ----
version = read("ProjectSettings/ProjectVersion.txt")
check("6000." in version, "ProjectVersion.txt must target Unity 6000.x")
# A made-up changeset here makes Unity Hub / the CI image resolver fetch nothing.
check(re.search(r"m_EditorVersionWithRevision: \d+\.\d+\.\d+[a-z]\d+ \([0-9a-f]{12}\)", version),
      "ProjectVersion.txt needs a real 12-hex changeset on the revision line")

# ---- required packages ----
manifest = json.loads(read("Packages/manifest.json"))
deps = manifest.get("dependencies", {})
for pkg, why in (
    ("com.unity.render-pipelines.universal", "URP rendering"),
    ("com.unity.inputsystem", "Input System"),
    ("com.unity.ai.navigation", "NavMesh surface/agents"),
    ("com.unity.textmeshpro", "runtime UI text"),
):
    check(any(pkg in k for k in deps), f"manifest.json is missing {pkg} ({why})")

# ---- player settings: Android target + identifiers ----
ps = read("ProjectSettings/ProjectSettings.asset")
check(re.search(r"m_DefaultBuildTarget:\s*13", ps),
      "PlayerSettings must default to Android (BuildTarget 13)")
check(re.search(r"Android:\s*com\.apocalypsezero\.game", ps),
      "Android bundle identifier must be com.apocalypsezero.game")
check(re.search(r"AndroidMinSdkVersion:\s*24", ps), "Android min SDK must be 24 (Android 7.0)")
check(re.search(r"AndroidTargetArchitectures:\s*2", ps),
      "Android target architectures must be ARM64 only (value 2)")
check(re.search(r"activeInputHandler:\s*2", ps),
      "activeInputHandler must be 2 (both) so legacy Input + touch work")
check(re.search(r"scriptingBackend:\s*\n\s*Android:\s*1", ps),
      "Android scripting backend must be IL2CPP (value 1)")

# ---- editor tooling ----
sb = read("Assets/Scripts/Editor/SceneBuilder.cs")
check('MenuItem("Apocalypse Zero/Configure Android")' in sb,
      "SceneBuilder must expose 'Apocalypse Zero/Configure Android'")
check('MenuItem("Apocalypse Zero/Build Android APK")' in sb,
      "SceneBuilder must expose 'Apocalypse Zero/Build Android APK'")
check("Apocalypse Zero/Setup URP" in sb, "SceneBuilder must expose 'Apocalypse Zero/Setup URP'")
check("public static void BuildAndroidCI()" in sb,
      "SceneBuilder must expose the CI build entry point BuildAndroidCI()")

# ---- CI APK workflow ----
wf_path = ROOT.parent / ".github" / "workflows" / "android-apk.yml"
check(wf_path.exists(), "missing .github/workflows/android-apk.yml (cloud APK build)")
if wf_path.exists():
    wf = wf_path.read_text()
    for needle, why in (
        ("game-ci/unity-builder", "uses the game-ci Unity builder"),
        ("targetPlatform: Android", "targets Android"),
        ("buildMethod: ApocalypseZero.Editor.SceneBuilder.BuildAndroidCI", "calls the project build entry point"),
        ("secrets.UNITY_LICENSE", "accepts a Unity licence secret"),
        ("actions/upload-artifact", "uploads the APK artifact"),
        ("apocalypse-zero/build/", "collects the APK from the CI output path"),
        ("allowDirtyBuild", "tolerates modified assets injected by the builder"),
    ):
        check(needle in wf, f"android-apk.yml must {why} ({needle})")
    check("Check Unity licence secrets" in wf,
          "android-apk.yml must fail fast when the licence secrets are missing")
    check("UNITY_EMAIL" in wf and "UNITY_PASSWORD" in wf,
          "a Personal licence needs UNITY_EMAIL + UNITY_PASSWORD, not just UNITY_LICENSE")

# ---- phone-only licensing: the .alf must be producible by CI ----
alf_path = ROOT.parent / ".github" / "workflows" / "unity-licence-file.yml"
check(alf_path.exists(), "missing .github/workflows/unity-licence-file.yml (.alf for phone-only licensing)")
if alf_path.exists():
    alf = alf_path.read_text()
    check("-createManualActivationFile" in alf,
          "the .alf workflow must run the editor with -createManualActivationFile")
    check("UNITY-alf" in alf, "the .alf workflow must publish the file as the UNITY-alf artifact")
    check("unityci/editor" in alf, "the .alf must be requested inside the same image the APK build uses")

# ---- the CI playbook must match reality, not an earlier guess ----
ci_doc = read("docs/CI_APK.md")
check("UNITY_EMAIL" in ci_doc,
      "docs/CI_APK.md must tell the user to set UNITY_EMAIL for a Personal licence")
check("Sign out of Unity Hub" in ci_doc,
      "docs/CI_APK.md must say to sign out of Unity Hub so the seat is free")
check("-android-3" not in ci_doc,
      "docs/CI_APK.md must not point at the stale game-ci image suffix -3 (current is -4)")

# ---- scene must be in the build list, or a build ships zero scenes ----
ebs = read("ProjectSettings/EditorBuildSettings.asset")
check("Assets/Scenes/Bootstrap.unity" in ebs, "EditorBuildSettings must include the Bootstrap scene")
check("enabled: 1" in ebs, "the Bootstrap scene must be enabled in the build list")
check("BuildAndroidCI" in sb and "EditorBuildSettings.scenes" in sb,
      "the CI build entry point must register the scene before building")

# ---- rendering must not depend on URP-only runtime shader lookups ----
mf = read("Assets/Scripts/Core/MaterialFactory.cs")
check("currentRenderPipeline" in mf, "MaterialFactory must pick shaders for the active pipeline")
check("MakeTransparent" in mf, "MaterialFactory must implement transparency explicitly")
leftover = []
for cs in (ROOT / "Assets" / "Scripts").rglob("*.cs"):
    text = cs.read_text(encoding="utf-8")
    if ".transparent =" in text or ".transparent=" in text:
        leftover.append(cs.name)
check(not leftover, f"Material has no .transparent property; still used in {leftover}")
check("NamedBuildTarget.Android" in sb, "build tooling must use NamedBuildTarget.Android (Unity 6 API)")
check("AndroidArchitecture.ARM64" in sb, "build tooling must enable ARM64")
check("ScriptingImplementation.IL2CPP" in sb, "build tooling must select IL2CPP")
check("AndroidSdkVersions.AndroidApiLevel24" in sb, "build tooling must set min SDK 24")
check("UIOrientation.LandscapeLeft" in sb, "build tooling must lock landscape")
check("GraphicsDeviceType.Vulkan" in sb and "GraphicsDeviceType.OpenGLES3" in sb,
      "build tooling must request Vulkan + GLES3 graphics APIs")
check(re.search(r"BuildAndroidAPK\(\)\s*\{[^}]*ConfigureAndroid\(\)", sb, re.S),
      "BuildAndroidAPK must call ConfigureAndroid() first")
check("BuildPipeline.BuildPlayer" in sb, "build tooling must export an APK")

# ---- headless build script ----
script = read("Tools/build_android.sh")
check("ApocalypseZero.Editor.SceneBuilder.BuildAndroidAPK" in script,
      "Tools/build_android.sh must call the real editor method")
check("-executeMethod" in script and "-batchmode" in script,
      "Tools/build_android.sh must run Unity in batch mode")

# ---- mobile runtime layer ----
mobile = read("Assets/Scripts/Core/MobilePlatform.cs")
for needle, why in (
    ("SleepTimeout.NeverSleep", "screen must not sleep mid-run"),
    ("ScreenOrientation.AutoRotation", "landscape auto-rotation"),
    ("autorotateToPortrait = false", "portrait must stay disabled"),
    ("targetFrameRate", "frame cap"),
    ("ScalableBufferManager.ResizeBuffers", "render scale for weak GPUs"),
    ("Application.isMobilePlatform", "mobile detection"),
):
    check(needle in mobile, f"MobilePlatform.cs must handle {why} ({needle})")

guard = read("Assets/Scripts/Core/PerformanceGuard.cs")
check("lowFpsThreshold" in guard and "qualityLevel" in guard,
      "PerformanceGuard must lower quality when FPS drops")

bootstrap = read("Assets/Scripts/Core/Bootstrap.cs")
check("AddComponent<MobilePlatform>()" in bootstrap, "Bootstrap must create MobilePlatform")
check("AddComponent<PerformanceGuard>()" in bootstrap, "Bootstrap must create PerformanceGuard")

# ---- safe area + touch UI ----
safe = read("Assets/Scripts/UI/SafeAreaFitter.cs")
check("Screen.safeArea" in safe, "SafeAreaFitter must use Screen.safeArea")
ui_manager = read("Assets/Scripts/UI/UIManager.cs")
check("AddComponent<SafeAreaFitter>()" in ui_manager, "UIManager must apply the safe area")
check("ScaleWithScreenSize" in ui_manager, "UI canvas must scale with screen size")

touch = read("Assets/Scripts/Player/TouchControls.cs")
for button in ("FIRE", "JUMP", "RUN", "CROUCH", "USE", "BAG", "CRAFT", "BUILD", "PLACE"):
    check(f'"{button}"' in touch, f"touch HUD must provide a {button} button for phones")
check("ShowInventory" in touch and "ShowCrafting" in touch,
      "touch HUD must open inventory and crafting")
check("ToggleBuildMode" in touch and "PlaceSelected" in touch,
      "touch HUD must drive base building")
base = read("Assets/Scripts/World/BaseBuilding.cs")
check("public void ToggleBuildMode()" in base and "public bool PlaceSelected()" in base,
      "BaseBuilding must expose ToggleBuildMode/PlaceSelected for touch")

# ---- launcher icon ----
icon_path = ROOT / "Assets/Textures/AppIcon.png"
check(icon_path.exists(), "missing launcher icon: Assets/Textures/AppIcon.png")
if icon_path.exists():
    raw = icon_path.read_bytes()
    check(raw[:8] == b"\x89PNG\r\n\x1a\n", "launcher icon must be a PNG")
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        import struct as _struct
        w, h = _struct.unpack(">II", raw[16:24])
        check(w == h and w >= 512, f"launcher icon must be square and >= 512px (got {w}x{h})")
    check(pathlib.Path(str(icon_path) + ".meta").exists(), "launcher icon needs a .meta file")

# ---- docs + ignore rules ----
guide = read("docs/ANDROID_GUIDE.md")
for step in ("Configure Android", "Build Android APK", "adb install", "USB debugging", "AppIcon"):
    check(step in guide, f"docs/ANDROID_GUIDE.md must cover '{step}'")
ignore = read(".gitignore")
check("Builds/" in ignore or "[Bb]uilds/" in ignore, ".gitignore must ignore build output")
check("*.apk" in ignore, ".gitignore must ignore APKs")

print(f"\n{checks - len(failures)}/{checks} Android checks passed")
if failures:
    print(f"\n{len(failures)} FAILURE(S):")
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("OK: project is configured as an Android game")
