using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace ApocalypseZero.Core
{
    /// <summary>Plain-data save DTO. Versioned so old saves can be migrated.</summary>
    [Serializable]
    public class SaveData
    {
        public int version = 1;
        public int day = 1;
        public float survivalTime;
        public int zombiesKilled;
        public int districtsCleared;
        public string mode = "Campaign";
        public int playerLevel = 1;
        public int playerXP;
        public float playerHealth = 100f;
        public Vector3 playerPosition;
        public List<ItemStackData> inventory = new List<ItemStackData>();
        public List<string> unlockedSkills = new List<string>();
        public List<string> unlockedAchievements = new List<string>();
        public SettingsData settings = new SettingsData();
        public string savedAtUtc = "";
    }

    [Serializable]
    public class ItemStackData
    {
        public string itemId;
        public int count;
        public ItemStackData() { }
        public ItemStackData(string id, int c) { itemId = id; count = c; }
    }

    [Serializable]
    public class SettingsData
    {
        public int qualityLevel = 1;      // 0 Low, 1 Medium, 2 High
        public float masterVolume = 0.8f;
        public float musicVolume = 0.6f;
        public float sfxVolume = 0.9f;
        public bool touchControlsEnabled = true;
        public bool invertY;
        public float mouseSensitivity = 1f;
        public float touchSensitivity = 1f;
        public int frameRateCap = 60;
    }

    /// <summary>
    /// Versioned JSON saves with atomic temp+rename writes and .bak fallback.
    /// Main slot + separate autosave slot. Never throws to callers.
    /// </summary>
    public static class SaveSystem
    {
        public const int CurrentVersion = 1;
        const string MainFile = "apocalypse_zero_save.json";
        const string AutoFile = "apocalypse_zero_autosave.json";

        static string Dir => Path.Combine(Application.persistentDataPath, "ApocalypseZero");
        static string MainPath => Path.Combine(Dir, MainFile);
        static string AutoPath => Path.Combine(Dir, AutoFile);

        public static void Save(SaveData data, bool autosave = false)
        {
            try
            {
                Directory.CreateDirectory(Dir);
                data.version = CurrentVersion;
                data.savedAtUtc = DateTime.UtcNow.ToString("o");
                string json = JsonUtility.ToJson(data, true);
                string path = autosave ? AutoPath : MainPath;
                string tmp = path + ".tmp";
                File.WriteAllText(tmp, json);
                if (File.Exists(path))
                {
                    string bak = path + ".bak";
                    if (File.Exists(bak)) File.Delete(bak);
                    File.Move(path, bak);
                }
                File.Move(tmp, path);
                Debug.Log("[SaveSystem] Saved to " + path);
            }
            catch (Exception e)
            {
                Debug.LogError("[SaveSystem] Save failed: " + e.Message);
            }
        }

        public static SaveData Load(bool autosave = false)
        {
            string path = autosave ? AutoPath : MainPath;
            var data = TryRead(path);
            if (data == null)
            {
                string bak = path + ".bak";
                if (File.Exists(bak))
                {
                    Debug.LogWarning("[SaveSystem] Main save unreadable, falling back to .bak");
                    data = TryRead(bak);
                }
            }
            if (data == null) return null;
            Migrate(data);
            return data;
        }

        static SaveData TryRead(string path)
        {
            try
            {
                if (!File.Exists(path)) return null;
                string json = File.ReadAllText(path);
                if (string.IsNullOrWhiteSpace(json)) return null;
                return JsonUtility.FromJson<SaveData>(json);
            }
            catch (Exception e)
            {
                Debug.LogWarning("[SaveSystem] Could not read " + path + ": " + e.Message);
                return null;
            }
        }

        public static bool HasSave(bool autosave = false) => File.Exists(autosave ? AutoPath : MainPath);

        public static void Delete(bool autosave = false)
        {
            try
            {
                string path = autosave ? AutoPath : MainPath;
                if (File.Exists(path)) File.Delete(path);
                if (File.Exists(path + ".bak")) File.Delete(path + ".bak");
            }
            catch (Exception e) { Debug.LogWarning("[SaveSystem] Delete failed: " + e.Message); }
        }

        static void Migrate(SaveData data)
        {
            // v0 -> v1: ensure collections exist (JsonUtility leaves nulls for missing fields).
            if (data.inventory == null) data.inventory = new List<ItemStackData>();
            if (data.unlockedSkills == null) data.unlockedSkills = new List<string>();
            if (data.unlockedAchievements == null) data.unlockedAchievements = new List<string>();
            if (data.settings == null) data.settings = new SettingsData();
            if (string.IsNullOrEmpty(data.mode)) data.mode = "Campaign";

            // Sanity clamps: a hand-edited or truncated save must never produce NaN/invalid state.
            data.day = Mathf.Max(1, data.day);
            data.playerLevel = Mathf.Max(1, data.playerLevel);
            data.playerXP = Mathf.Max(0, data.playerXP);
            data.playerHealth = Mathf.Max(1f, data.playerHealth);
            data.zombiesKilled = Mathf.Max(0, data.zombiesKilled);
            data.districtsCleared = Mathf.Max(0, data.districtsCleared);
            data.survivalTime = Mathf.Max(0f, data.survivalTime);
            data.settings.qualityLevel = Mathf.Clamp(data.settings.qualityLevel, 0, 2);
            data.settings.frameRateCap = Mathf.Clamp(data.settings.frameRateCap, 30, 120);
            data.settings.masterVolume = Mathf.Clamp01(data.settings.masterVolume);
            data.settings.musicVolume = Mathf.Clamp01(data.settings.musicVolume);
            data.settings.sfxVolume = Mathf.Clamp01(data.settings.sfxVolume);
            data.settings.mouseSensitivity = Mathf.Clamp(data.settings.mouseSensitivity, 0.2f, 3f);
            data.settings.touchSensitivity = Mathf.Clamp(data.settings.touchSensitivity, 0.2f, 3f);

            // Drop inventory entries whose item no longer exists or has an invalid count.
            for (int i = data.inventory.Count - 1; i >= 0; i--)
            {
                var stack = data.inventory[i];
                if (stack == null || string.IsNullOrEmpty(stack.itemId) || stack.count <= 0)
                    data.inventory.RemoveAt(i);
            }

            data.version = CurrentVersion;
        }
    }
}
