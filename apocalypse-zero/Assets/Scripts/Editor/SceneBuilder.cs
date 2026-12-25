#if UNITY_EDITOR
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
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
            Debug.Log("[SceneBuilder] Bootstrap scene built at " + ScenePath);
        }

        [MenuItem("Apocalypse Zero/Setup URP")]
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

        [MenuItem("Apocalypse Zero/Build Android APK")]
        public static void BuildAndroidAPK()
        {
            Directory.CreateDirectory("Builds");

            // NamedBuildTarget is the current API in Unity 6 (BuildTargetGroup is obsolete).
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, "com.apocalypsezero.game");
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel24;
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.allowedAutorotateToPortrait = false;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;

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
