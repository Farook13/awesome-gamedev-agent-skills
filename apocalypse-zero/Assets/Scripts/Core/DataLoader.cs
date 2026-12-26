using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace ApocalypseZero.Core
{
    /// <summary>
    /// Loads game data (weapons, zombies, items, recipes, districts, skills,
    /// achievements, vehicles) from JSON files under Assets/Data.
    /// JSON keeps data editable without fragile .asset YAML and lets the
    /// Python test-suite validate reachability offline.
    /// </summary>
    public static class DataLoader
    {
        static readonly Dictionary<string, string> Cache = new Dictionary<string, string>();

        public static string LoadJson(string fileNameWithoutExtension)
        {
            if (Cache.TryGetValue(fileNameWithoutExtension, out var cached)) return cached;
            string json = null;
            var resource = Resources.Load<TextAsset>("Data/" + fileNameWithoutExtension);
            if (resource != null) json = resource.text;
            if (string.IsNullOrEmpty(json))
            {
                string path = Path.Combine(Application.dataPath, "Data", fileNameWithoutExtension + ".json");
                if (File.Exists(path)) json = File.ReadAllText(path);
            }
            if (string.IsNullOrEmpty(json))
                Debug.LogWarning("[DataLoader] Missing data file: " + fileNameWithoutExtension + ".json");
            Cache[fileNameWithoutExtension] = json;
            return json;
        }

        public static T Load<T>(string fileNameWithoutExtension) where T : new()
        {
            string json = LoadJson(fileNameWithoutExtension);
            if (string.IsNullOrEmpty(json)) return new T();
            try { return JsonUtility.FromJson<T>(json); }
            catch (Exception e) { Debug.LogError("[DataLoader] Parse failed for " + fileNameWithoutExtension + ": " + e.Message); return new T(); }
        }

        public static void ClearCache() => Cache.Clear();
    }

    // ---- Data DTOs (mirror Assets/Data/*.json) ----

    [Serializable] public class WeaponDataList { public List<WeaponDataEntry> weapons = new List<WeaponDataEntry>(); }
    [Serializable] public class WeaponDataEntry
    {
        public string id; public string displayName; public string type; // hitscan, melee, projectile
        public float damage; public float range; public float fireRate; public int magazineSize;
        public int reserveAmmo; public float reloadTime; public float spread; public int pellets = 1;
        public float projectileSpeed; public float meleeArc; public string ammoType = "9mm";
        public int baseCost; public int maxUpgradeLevel = 5;
    }

    [Serializable] public class ZombieDataList { public List<ZombieDataEntry> zombies = new List<ZombieDataEntry>(); }
    [Serializable] public class ZombieDataEntry
    {
        public string id; public string displayName; public float health; public float speed;
        public float damage; public float attackRange; public float sightRange; public float hearingRange;
        public float attackCooldown; public int xpReward; public float scale = 1f; public string tint = "#6a7a5a";
    }

    [Serializable] public class ItemDataList { public List<ItemDataEntry> items = new List<ItemDataEntry>(); }
    [Serializable] public class ItemDataEntry
    {
        public string id; public string displayName; public string category; // resource, ammo, medical, food, tool, material
        public int maxStack = 99; public int value; public string description = "";
    }

    [Serializable] public class RecipeDataList { public List<RecipeDataEntry> recipes = new List<RecipeDataEntry>(); }
    [Serializable] public class RecipeDataEntry
    {
        public string id; public string displayName; public string resultItemId; public int resultCount = 1;
        public List<ItemStackData> ingredients = new List<ItemStackData>();
        public string requiredStation = "none"; public float craftTime = 2f;
    }

    [Serializable] public class DistrictDataList { public List<DistrictDataEntry> districts = new List<DistrictDataEntry>(); }
    [Serializable] public class DistrictDataEntry
    {
        public string id; public string displayName; public int index; public Vector2 center;
        public float radius; public int threatLevel; public string biome = "downtown";
    }

    [Serializable] public class SkillDataList { public List<SkillDataEntry> skills = new List<SkillDataEntry>(); }
    [Serializable] public class SkillDataEntry
    {
        public string id; public string displayName; public string branch; public int requiredLevel;
        public string description; public float damageBonus; public float healthBonus; public float speedBonus;
    }

    [Serializable] public class AchievementDataList { public List<AchievementDataEntry> achievements = new List<AchievementDataEntry>(); }
    [Serializable] public class AchievementDataEntry
    {
        public string id; public string displayName; public string description;
        public string trigger; public int targetValue;
    }

    [Serializable] public class VehicleDataList { public List<VehicleDataEntry> vehicles = new List<VehicleDataEntry>(); }
    [Serializable] public class VehicleDataEntry
    {
        public string id; public string displayName; public float maxSpeed; public float acceleration;
        public float turnRate; public float health; public int seats = 2;
    }
}
