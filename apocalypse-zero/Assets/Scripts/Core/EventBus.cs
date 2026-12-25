using System;
using UnityEngine;

namespace ApocalypseZero.Core
{
    /// <summary>
    /// Tiny static event hub so systems can talk without hard references.
    /// </summary>
    public static class EventBus
    {
        public static event Action<string, int> OnItemCollected;
        public static event Action<int> OnXPChanged;
        public static event Action<int> OnLevelUp;
        public static event Action<string> OnAchievementUnlocked;
        public static event Action<string> OnDistrictCleared;
        public static event Action<string> OnMissionUpdated;
        public static event Action<string> OnPlayerDamaged;
        public static event Action OnPlayerDied;
        public static event Action OnZombieKilled;

        public static void RaiseItemCollected(string itemId, int count) => OnItemCollected?.Invoke(itemId, count);
        public static void RaiseXPChanged(int xp) => OnXPChanged?.Invoke(xp);
        public static void RaiseLevelUp(int level) => OnLevelUp?.Invoke(level);
        public static void RaiseAchievement(string id) => OnAchievementUnlocked?.Invoke(id);
        public static void RaiseDistrictCleared(string id) => OnDistrictCleared?.Invoke(id);
        public static void RaiseMissionUpdated(string text) => OnMissionUpdated?.Invoke(text);
        public static void RaisePlayerDamaged(string source) => OnPlayerDamaged?.Invoke(source);
        public static void RaisePlayerDied() => OnPlayerDied?.Invoke();
        public static void RaiseZombieKilled() => OnZombieKilled?.Invoke();
    }
}
