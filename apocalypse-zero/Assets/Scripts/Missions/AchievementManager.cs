using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.Missions
{
    /// <summary>Achievements driven by game events (kills, levels, districts, missions).</summary>
    public class AchievementManager : MonoBehaviour
    {
        public static AchievementManager Instance { get; private set; }

        readonly HashSet<string> unlocked = new HashSet<string>();
        readonly Dictionary<string, AchievementDataEntry> defs = new Dictionary<string, AchievementDataEntry>();
        int kills;

        float dayCheckTimer;

        void Awake()
        {
            Instance = this;
            var list = DataLoader.Load<AchievementDataList>("achievements");
            foreach (var a in list.achievements) defs[a.id] = a;
            if (defs.Count == 0)
            {
                defs["first_blood"] = new AchievementDataEntry { id = "first_blood", displayName = "First Blood", description = "Kill your first zombie", trigger = "kills", targetValue = 1 };
                defs["slayer_100"] = new AchievementDataEntry { id = "slayer_100", displayName = "Zombie Slayer", description = "Kill 100 zombies", trigger = "kills", targetValue = 100 };
                defs["level_5"] = new AchievementDataEntry { id = "level_5", displayName = "Getting Stronger", description = "Reach level 5", trigger = "level", targetValue = 5 };
                defs["mission_complete"] = new AchievementDataEntry { id = "mission_complete", displayName = "Mission Complete", description = "Complete a mission", trigger = "mission", targetValue = 1 };
            }
            EventBus.OnLevelUp += OnLevelUp;
            EventBus.OnDistrictCleared += OnDistrictCleared;
        }

        void OnDestroy()
        {
            EventBus.OnLevelUp -= OnLevelUp;
            EventBus.OnDistrictCleared -= OnDistrictCleared;
        }

        void OnDistrictCleared(string _)
        {
            Check("districts", GameManager.Instance != null ? GameManager.Instance.DistrictsCleared : 0);
        }

        void Update()
        {
            // Day-based achievements: polling once a second is cheaper than an event.
            dayCheckTimer += Time.deltaTime;
            if (dayCheckTimer < 1f) return;
            dayCheckTimer = 0f;
            if (GameManager.Instance != null) Check("days", GameManager.Instance.Day);
        }

        public void OnZombieKilled()
        {
            // Cumulative across saves: the run counter lives in GameManager.
            kills = GameManager.Instance != null ? GameManager.Instance.ZombiesKilled : kills + 1;
            Check("kills", kills);
        }

        void OnLevelUp(int level) => Check("level", level);

        public void Unlock(string id)
        {
            if (unlocked.Contains(id)) return;
            unlocked.Add(id);
            EventBus.RaiseAchievement(id);
            Debug.Log("[Achievement] Unlocked: " + id);
        }

        void Check(string trigger, int value)
        {
            foreach (var kv in defs)
            {
                if (kv.Value.trigger == trigger && value >= kv.Value.targetValue)
                    Unlock(kv.Key);
            }
        }

        public bool IsUnlocked(string id) => unlocked.Contains(id);
        public IReadOnlyDictionary<string, AchievementDataEntry> All => defs;
        public List<string> Serialize() => new List<string>(unlocked);
        public void Deserialize(List<string> data)
        {
            unlocked.Clear();
            if (data != null) foreach (var id in data) unlocked.Add(id);
        }
    }
}
