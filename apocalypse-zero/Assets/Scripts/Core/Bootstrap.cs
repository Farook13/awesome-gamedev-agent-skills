using UnityEngine;
using ApocalypseZero.Core;
using ApocalypseZero.World;
using ApocalypseZero.Player;
using ApocalypseZero.AI;
using ApocalypseZero.UI;
using ApocalypseZero.Audio;
using ApocalypseZero.Missions;

namespace ApocalypseZero.Core
{
    /// <summary>
    /// Single entry point. Builds the whole game at runtime so the project
    /// needs no fragile hand-authored scenes: managers, city, player,
    /// spawners, UI, audio. Attach to the Bootstrap scene's root object.
    /// </summary>
    public class Bootstrap : MonoBehaviour
    {
        /// <summary>
        /// Boots the game from any scene (including an empty one). The project
        /// ships a Bootstrap scene, but this guarantees Play mode works even if
        /// the scene asset is replaced, re-imported or opened empty.
        /// </summary>
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void AutoBoot()
        {
            if (FindAnyObjectByType<Bootstrap>() != null) return;
            if (FindAnyObjectByType<GameManager>() != null) return;
            var go = new GameObject("ApocalypseZero_Bootstrap");
            go.AddComponent<Bootstrap>();
            Debug.Log("[Bootstrap] Auto-booted from runtime initializer.");
        }

        [Header("World")]
        public int seed = 1337;
        public bool buildCityOnStart = true;

        void Awake()
        {
            Application.targetFrameRate = 60;
            Screen.orientation = ScreenOrientation.Landscape;
            BuildManagers();
            BuildPlatform();
            if (buildCityOnStart) BuildWorld();
            BuildPlayerAndAI();
            BuildUIAndAudio();
            StartCoroutine(DelayedLoad());
        }

        System.Collections.IEnumerator DelayedLoad()
        {
            yield return null;
            var save = SaveSystem.Load();
            if (save == null) save = SaveSystem.Load(true);   // fall back to the autosave
            if (save != null && GameManager.Instance != null)
            {
                GameManager.Instance.ApplySaveData(save);
                Debug.Log("[Bootstrap] Save loaded.");
            }
            else if (PlayerInventory.Instance != null)
            {
                PlayerInventory.Instance.GiveStartingKit();
                Debug.Log("[Bootstrap] New game loadout granted.");
            }
            if (UIManager.Instance != null) UIManager.Instance.ShowLobby();
        }

        void BuildManagers()
        {
            var gm = new GameObject("GameManager").AddComponent<GameManager>();
            new GameObject("SettingsManager").AddComponent<SettingsManager>();
            new GameObject("ObjectPool").AddComponent<ObjectPool>();
            new GameObject("AchievementManager").AddComponent<AchievementManager>();
            new GameObject("MissionManager").AddComponent<MissionManager>();
            new GameObject("AudioManager").AddComponent<AudioManager>();
        }

        void BuildPlatform()
        {
            // Frame cap / orientation / quality defaults / render scale on phones.
            new GameObject("MobilePlatform").AddComponent<MobilePlatform>();
            new GameObject("PerformanceGuard").AddComponent<PerformanceGuard>();
        }

        void BuildWorld()
        {
            var city = new GameObject("CityGenerator").AddComponent<CityGenerator>();
            city.Seed = seed;
            // Mobile budget: fewer buildings on phones, fewer still on low RAM.
            if (MobilePlatform.IsMobile)
                city.buildingsPerDistrict = SystemInfo.systemMemorySize < 3072 ? 6 : 8;
            city.Build();
            new GameObject("DayNightCycle").AddComponent<DayNightCycle>();
            new GameObject("WeatherSystem").AddComponent<WeatherSystem>();
            new GameObject("LootManager").AddComponent<LootManager>();
            new GameObject("DistrictManager").AddComponent<DistrictManager>();
            new GameObject("BaseBuilding").AddComponent<BaseBuilding>();
        }

        void BuildPlayerAndAI()
        {
            var player = new GameObject("Player");
            player.AddComponent<CharacterController>();
            player.AddComponent<PlayerController>();
            player.AddComponent<PlayerHealth>();
            player.AddComponent<PlayerStats>();
            player.AddComponent<PlayerInventory>();
            player.AddComponent<ThirdPersonCamera>();
            // Touch HUD only on phones/tablets; on desktop the on-screen
            // joystick would just cover the view.
            if (Application.isMobilePlatform || SystemInfo.deviceType == DeviceType.Handheld)
                player.AddComponent<TouchControls>();
            player.transform.position = new Vector3(0f, 2f, 0f);

            var spawner = new GameObject("ZombieSpawner").AddComponent<ZombieSpawner>();
            // 40 alive is fine on desktop; phones get a smaller crowd budget.
            if (MobilePlatform.IsMobile)
                spawner.maxAlive = SystemInfo.systemMemorySize < 3072 ? 22 : 30;
            spawner.BuildZombiePrefabs();
        }

        void BuildUIAndAudio()
        {
            new GameObject("UIManager").AddComponent<UIManager>();
            if (AudioManager.Instance != null) AudioManager.Instance.Initialize();
        }
    }
}
