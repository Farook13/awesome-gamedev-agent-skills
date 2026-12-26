#if UNITY_EDITOR
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
#if UNITY_2021_2_OR_NEWER
using UnityEditor.Build;   // NamedBuildTarget
#endif
using ApocalypseZero.Core;

namespace ApocalypseZero.Editor
{
    /// <summary>
    /// Editor tooling so the project needs no hand-authored scenes or assets:
    /// builds the Bootstrap scene, creates the URP pipeline, and exports the
    /// Android APK. Menu root: "Apocalypse Zero".
    /// </summary>
    public static class SceneBuilder
    {
        const string ScenePath = "Assets/Scenes/Bootstrap.unity";
        const string SettingsDir = "Assets/Settings";
        const string RendererPath = SettingsDir + "/UniversalRendererData.asset";
        const string PipelinePath = SettingsDir + "/UniversalRenderPipelineAsset.asset";

        [MenuItem("Apocalypse Zero/Build Bootstrap Scene")]
        public static void BuildBootstrapScene()
        {
            Directory.CreateDirectory("Assets/Scenes");
            var scene = UnityEditor.SceneManagement.EditorSceneManager.NewScene(
                UnityEditor.SceneManagement.NewSceneSetup.EmptyScene,
                UnityEditor.SceneManagement.NewSceneMode.Single);

            var root = new GameObject("Bootstrap");
            root.AddComponent<Bootstrap>();

            // A camera in the scene keeps the editor view sane before the
            // runtime camera exists; Bootstrap replaces it at play time.
            var camObj = new GameObject("SceneCamera");
            camObj.tag = "MainCamera";
            var cam = camObj.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.Skybox;
            camObj.AddComponent<AudioListener>();

            UnityEditor.SceneManagement.EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            AssetDatabase.SaveAssets();
            Debug.Log("[SceneBuilder] Bootstrap scene built at " + ScenePath);
        }

        /// <summary>
        /// Optional: switch the project to the Universal Render Pipeline. The
        /// game renders on the Built-in pipeline out of the box (Standard
        /// shader), which is what guarantees a fresh clone / CI build renders.
        /// </summary>
        [MenuItem("Apocalypse Zero/Setup URP (optional)")]
        public static void SetupURP()
        {
            Directory.CreateDirectory(SettingsDir);

            var rendererData = ScriptableObject.CreateInstance<UniversalRendererData>();
            AssetDatabase.CreateAsset(rendererData, RendererPath);

            var pipeline = UniversalRenderPipelineAsset.Create(rendererData);
            AssetDatabase.CreateAsset(pipeline, PipelinePath);

            GraphicsSettings.defaultRenderPipeline = pipeline;
            for (int i = 0; i < QualitySettings.names.Length; i++)
            {
                QualitySettings.SetQualityLevel(i, false);
                QualitySettings.renderPipeline = pipeline;
            }

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log("[SceneBuilder] URP pipeline created and assigned for all quality levels.");
        }

        /// <summary>
        /// One-click Android project configuration: switches the active build
        /// target and applies every player setting the game needs. Safe to run
        /// repeatedly; the APK builder calls it first.
        /// </summary>
        [MenuItem("Apocalypse Zero/Configure Android")]
        public static void ConfigureAndroid()
        {
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
            {
                Debug.Log("[SceneBuilder] Switching active build target to Android…");
                EditorUserBuildSettings.SwitchActiveBuildTarget(NamedBuildTarget.Android, BuildTarget.Android);
            }

            var android = NamedBuildTarget.Android;
            PlayerSettings.SetApplicationIdentifier(android, "com.apocalypsezero.game");
            PlayerSettings.SetScriptingBackend(android, ScriptingImplementation.IL2CPP);

            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel24;
            PlayerSettings.Android.targetSdkVersion = AndroidSdkVersions.AndroidApiLevelAuto;
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.forceInternetPermission = false;

            PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
            PlayerSettings.allowedAutorotateToLandscapeLeft = true;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.allowedAutorotateToPortrait = false;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;
            PlayerSettings.fullScreenMode = FullScreenMode.FullScreenWindow;
            PlayerSettings.resizableWindow = false;

            // Vulkan first, GLES3 as the fallback for older Adreno/Mali drivers.
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android,
                new[] { GraphicsDeviceType.Vulkan, GraphicsDeviceType.OpenGLES3 });
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);

            // Ship an APK (not an .aab) for direct installs, in release mode.
            EditorUserBuildSettings.buildAppBundle = false;
            EditorUserBuildSettings.development = false;
            EditorUserBuildSettings.allowDebugging = false;

            AssetDatabase.SaveAssets();
            Debug.Log("[SceneBuilder] Android configured: com.apocalypsezero.game, minSdk 24, "
                      + "target SDK automatic, ARM64 only, IL2CPP, landscape, Vulkan+GLES3.");
        }

        /// <summary>
        /// Headless entry point used by GitHub Actions (game-ci):
        /// configures Android, guarantees the Bootstrap scene is in the build
        /// list, exports the APK to build/Android/ and fails the process on error.
        /// </summary>
        public static void BuildAndroidCI()
        {
            ConfigureAndroid();

            if (!File.Exists(ScenePath)) BuildBootstrapScene();
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };

            Directory.CreateDirectory("build/Android");
            var options = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = "build/Android/APOCALYPSE_ZERO.apk",
                target = BuildTarget.Android,
                options = BuildOptions.None
            };

            BuildReport report = BuildPipeline.BuildPlayer(options);
            var summary = report.summary;
            Debug.Log("[SceneBuilder] CI build " + summary.result
                      + " size=" + (summary.totalSize / (1024 * 1024)) + "MB"
                      + " errors=" + summary.totalErrors);

            if (summary.result != BuildResult.Succeeded)
            {
                Debug.LogError("[SceneBuilder] CI build failed: " + summary.result);
                EditorApplication.Exit(1);
            }
            EditorApplication.Exit(0);
        }

        [MenuItem("Apocalypse Zero/Build Android APK")]
        public static void BuildAndroidAPK()
        {
            Directory.CreateDirectory("Builds");

            // Every Android setting the game needs, in one place.
            ConfigureAndroid();

            if (!File.Exists(ScenePath)) BuildBootstrapScene();

            var options = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = "Builds/APOCALYPSE_ZERO.apk",
                target = BuildTarget.Android,
                options = BuildOptions.None
            };
            BuildReport report = BuildPipeline.BuildPlayer(options);
            if (report.summary.result == BuildResult.Succeeded)
                Debug.Log("[SceneBuilder] APK built: " + options.locationPathName
                          + " (" + (report.summary.totalSize / (1024 * 1024)) + " MB)");
            else
                Debug.LogError("[SceneBuilder] Build failed: " + report.summary.result);
        }
    }
}
#endif
