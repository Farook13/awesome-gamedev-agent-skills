using System;
using System.Collections;
using UnityEngine;
using ApocalypseZero.Player;
using ApocalypseZero.Missions;
using ApocalypseZero.Audio;

namespace ApocalypseZero.Core
{
    public enum GameMode { Campaign, Survival, Exploration, LocalCoop }

    /// <summary>
    /// Central game state: current mode, pause, time scale, district progression.
    /// One instance lives for the whole session (created by Bootstrap).
    /// </summary>
    public class GameManager : MonoBehaviour
    {
        public static GameManager Instance { get; private set; }

        [Header("Session")]
        public GameMode CurrentMode = GameMode.Campaign;
        public bool IsPaused { get; private set; }
        public bool IsLobbyOpen = true;

        [Header("Progression")]
        public int Day = 1;
        public float SurvivalTime;
        public int ZombiesKilled;
        public int DistrictsCleared;

        public event Action<bool> OnPauseChanged;
        public event Action<GameMode> OnModeChanged;

        void Awake()
        {
            if (Instance != null && Instance != this) { Destroy(gameObject); return; }
            Instance = this;
            DontDestroyOnLoad(gameObject);
        }

        public void SetMode(GameMode mode)
        {
            CurrentMode = mode;
            OnModeChanged?.Invoke(mode);
            Debug.Log("[GameManager] Mode set to " + mode);
        }

        public void SetPaused(bool paused)
        {
            IsPaused = paused;
            Time.timeScale = paused ? 0f : 1f;
            OnPauseChanged?.Invoke(paused);
        }

        public void RegisterKill() { ZombiesKilled++; }
        /// <summary>Counter only; DistrictManager raises the event with the real id.</summary>
        public void RegisterDistrictCleared() { DistrictsCleared++; }

        /// <summary>Wipes all session progression (used by "New Game").</summary>
        public void ResetProgress()
        {
            Day = 1;
            SurvivalTime = 0f;
            ZombiesKilled = 0;
            DistrictsCleared = 0;
            if (PlayerStats.Instance != null) PlayerStats.Instance.Deserialize(1, 0, new System.Collections.Generic.List<string>());
            if (PlayerInventory.Instance != null) PlayerInventory.Instance.Deserialize(new System.Collections.Generic.List<ItemStackData>());
            if (PlayerHealth.Instance != null) PlayerHealth.Instance.SetHealth(PlayerHealth.Instance.maxHealth);
            if (PlayerController.Instance != null)
                PlayerController.Instance.transform.position = new Vector3(0f, 2f, 0f);
            SetPaused(false);
            Debug.Log("[GameManager] Progress reset for a new game.");
        }

        /// <summary>
        /// Android can kill a backgrounded app at any moment. Autosave on pause
        /// so a phone call or home-button press never costs a run.
        /// </summary>
        void OnApplicationPause(bool paused)
        {
            if (!paused) return;
            if (IsLobbyOpen) return;
            SaveSystem.Save(BuildSaveData(), true);
            Debug.Log("[GameManager] Autosaved on app pause.");
        }

        void OnApplicationQuit()
        {
            if (!IsLobbyOpen) SaveSystem.Save(BuildSaveData(), true);
        }

        float autosaveTimer;

        void Update()
        {
            if (IsPaused || IsLobbyOpen) return;
            SurvivalTime += Time.deltaTime;
            // Autosave every 90s of play so a crash never loses a whole run.
            autosaveTimer += Time.deltaTime;
            if (autosaveTimer >= 90f)
            {
                autosaveTimer = 0f;
                SaveSystem.Save(BuildSaveData(), true);
            }
        }

        public SaveData BuildSaveData()
        {
            var stats = PlayerStats.Instance;
            var inv = PlayerInventory.Instance;
            var data = new SaveData
            {
                version = SaveSystem.CurrentVersion,
                day = Day,
                survivalTime = SurvivalTime,
                zombiesKilled = ZombiesKilled,
                districtsCleared = DistrictsCleared,
                mode = CurrentMode.ToString(),
                playerLevel = stats != null ? stats.Level : 1,
                playerXP = stats != null ? stats.XP : 0,
                playerHealth = 100f,
                playerPosition = Vector3.zero,
                inventory = inv != null ? inv.Serialize() : new System.Collections.Generic.List<ItemStackData>(),
                unlockedSkills = stats != null ? stats.SerializeSkills() : new System.Collections.Generic.List<string>(),
                unlockedAchievements = AchievementManager.Instance != null ? AchievementManager.Instance.Serialize() : new System.Collections.Generic.List<string>(),
                settings = SettingsManager.Instance != null ? SettingsManager.Instance.ToData() : new SettingsData(),
                savedAtUtc = DateTime.UtcNow.ToString("o")
            };
            if (PlayerController.Instance != null)
            {
                data.playerPosition = PlayerController.Instance.transform.position;
                var h = PlayerController.Instance.GetComponent<PlayerHealth>();
                if (h != null) data.playerHealth = h.Current;
            }
            return data;
        }

        public void ApplySaveData(SaveData data)
        {
            if (data == null) return;
            Day = Mathf.Max(1, data.day);
            SurvivalTime = data.survivalTime;
            ZombiesKilled = data.zombiesKilled;
            DistrictsCleared = data.districtsCleared;
            if (Enum.TryParse<GameMode>(data.mode, out var mode)) SetMode(mode);
            if (PlayerStats.Instance != null) PlayerStats.Instance.Deserialize(data.playerLevel, data.playerXP, data.unlockedSkills);
            if (PlayerInventory.Instance != null) PlayerInventory.Instance.Deserialize(data.inventory);
            if (AchievementManager.Instance != null) AchievementManager.Instance.Deserialize(data.unlockedAchievements);
            if (SettingsManager.Instance != null && data.settings != null) SettingsManager.Instance.Apply(data.settings);
            if (PlayerController.Instance != null)
            {
                PlayerController.Instance.transform.position = data.playerPosition;
                var h = PlayerController.Instance.GetComponent<PlayerHealth>();
                if (h != null) h.SetHealth(data.playerHealth);
            }
        }
    }
}
