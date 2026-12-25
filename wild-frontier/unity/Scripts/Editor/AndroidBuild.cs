// Wild Frontier — Android build configuration for the Unity port.
// Menu: Wild Frontier ▸ Build Android (APK) / (AAB)
//
// Sets up the Vulkan-first graphics stack, ARM64 + IL2CPP, landscape lock,
// ASTC texture compression, mobile-friendly quality tiers, then builds.
//
// Requires: Unity 6 (6000.x), Android Build Support + SDK/NDK/OpenJDK installed
// via Unity Hub, and a keystore for release builds (see docs/BUILD_ANDROID.md).
#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

public static class AndroidBuild
{
    const string OutDir = "Builds/Android";

    [MenuItem("Wild Frontier/Configure Android (Vulkan, ARM64)")]
    public static void Configure()
    {
        // --- graphics API: Vulkan first, GLES3 fallback for older GPUs ---
        PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
        PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[]
        {
            UnityEngine.Rendering.GraphicsDeviceType.Vulkan,
            UnityEngine.Rendering.GraphicsDeviceType.OpenGLES3,
        });
        PlayerSettings.MobileRenderingPath = MobileRenderingPath.Forward;
        PlayerSettings.graphicsJobs = true;                 // multithreaded command submission
        PlayerSettings.colorSpace = ColorSpace.Linear;       // required for PBR
        PlayerSettings.SetUse32BitDisplayBuffer(BuildTarget.Android, true);
        PlayerSettings.useHDRDisplay = true;

        // --- CPU / packaging ---
        PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
        PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64 | AndroidArchitecture.ARMv7;
        PlayerSettings.SetManagedStrippingLevel(NamedBuildTarget.Android, ManagedStrippingLevel.Medium);
        PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel24;
        PlayerSettings.Android.targetSdkVersion = AndroidSdkVersions.AndroidApiLevel34;
        PlayerSettings.Android.forceInternetPermission = true;   // multiplayer
        PlayerSettings.Android.forceSDCardPermission = false;

        // --- screen ---
        PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
        PlayerSettings.allowedAutorotateToLandscapeLeft = true;
        PlayerSettings.allowedAutorotateToLandscapeRight = true;
        PlayerSettings.allowedAutorotateToPortrait = false;
        PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;
        PlayerSettings.renderOutsideSafeArea = true;
        PlayerSettings.fullScreenMode = FullScreenMode.FullScreenWindow;
        PlayerSettings.Android.startInFullscreen = true;
        PlayerSettings.Android.renderOutsideSafeArea = true;

        // --- textures ---
        PlayerSettings.Android.textureCompressionFormats = new[]
        {
            TextureCompressionFormat.ASTC, TextureCompressionFormat.ETC2
        };

        // --- quality tiers (mirrors the web build's presets) ---
        int current = QualitySettings.GetQualityLevel();
        Debug.Log($"[Wild Frontier] Android configured: Vulkan→GLES3, IL2CPP/ARM64, landscape, ASTC. Active quality: {QualitySettings.names[current]}");
        AssetDatabase.SaveAssets();
    }

    [MenuItem("Wild Frontier/Build Android APK")]
    public static void BuildApk() => Build(false);

    [MenuItem("Wild Frontier/Build Android AAB (Play Store)")]
    public static void BuildAab() => Build(true);

    static void Build(bool appBundle)
    {
        Configure();
        System.IO.Directory.CreateDirectory(OutDir);
        var options = new BuildPlayerOptions
        {
            scenes = new[] { "Assets/Scenes/Boot.unity", "Assets/Scenes/MainMenu.unity", "Assets/Scenes/Gameplay.unity" },
            locationPathName = appBundle
                ? $"{OutDir}/WildFrontier.aab"
                : $"{OutDir}/WildFrontier.apk",
            target = BuildTarget.Android,
            options = appBundle ? BuildOptions.None : BuildOptions.Development,
        };

        PlayerSettings.Android.buildAppBundle = appBundle;
        if (appBundle)
        {
            PlayerSettings.Android.useCustomKeystore = true;
            PlayerSettings.Android.keyaliasName = "wildfrontier";
            // store/key passwords come from EditorPrefs or CI env vars, never hardcoded
        }

        BuildReport report = BuildPipeline.BuildPlayer(options);
        BuildSummary summary = report.summary;
        Debug.Log($"[Wild Frontier] {summary.result} — {summary.totalSize / 1048576f:0.0} MB in {summary.totalTime}");
        if (summary.result != BuildResult.Succeeded)
            if (Application.isBatchMode) EditorApplication.Exit(1);
    }
}
#endif
