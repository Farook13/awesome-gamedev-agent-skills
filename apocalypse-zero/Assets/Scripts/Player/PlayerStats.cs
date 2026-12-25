using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.Player
{
    /// <summary>XP, levels and skill points. Skills modify damage/health/speed.</summary>
    public class PlayerStats : MonoBehaviour
    {
        public static PlayerStats Instance { get; private set; }

        public int Level { get; private set; } = 1;
        public int XP { get; private set; }
        public int XPToNextLevel { get; private set; } = 100;
        public int SkillPoints { get; private set; }

        readonly HashSet<string> unlocked = new HashSet<string>();
        readonly Dictionary<string, SkillDataEntry> skillDefs = new Dictionary<string, SkillDataEntry>();

        public float DamageBonus { get; private set; }
        public float HealthBonus { get; private set; }
        public float SpeedBonus { get; private set; } = 1f;

        void Awake()
        {
            Instance = this;
            LoadSkillDefs();
        }

        void LoadSkillDefs()
        {
            var list = DataLoader.Load<SkillDataList>("skills");
            foreach (var s in list.skills) skillDefs[s.id] = s;
        }

        public void AddXP(int amount)
        {
            XP += amount;
            EventBus.RaiseXPChanged(XP);
            while (XP >= XPToNextLevel)
            {
                XP -= XPToNextLevel;
                Level++;
                SkillPoints++;
                XPToNextLevel = Mathf.RoundToInt(100f * Mathf.Pow(1.25f, Level - 1));
                EventBus.RaiseLevelUp(Level);
                Debug.Log("[PlayerStats] Level up -> " + Level);
            }
        }

        public bool CanUnlock(string skillId)
        {
            if (unlocked.Contains(skillId)) return false;
            if (!skillDefs.TryGetValue(skillId, out var def)) return false;
            return Level >= def.requiredLevel && SkillPoints > 0;
        }

        public bool UnlockSkill(string skillId)
        {
            if (!CanUnlock(skillId)) return false;
            SkillPoints--;
            unlocked.Add(skillId);
            var def = skillDefs[skillId];
            DamageBonus += def.damageBonus;
            HealthBonus += def.healthBonus;
            SpeedBonus += def.speedBonus;
            var health = GetComponent<PlayerHealth>();
            if (health != null && def.healthBonus != 0f) health.ApplyMaxHealthBonus(def.healthBonus);
            var pc = GetComponent<PlayerController>();
            if (pc != null && def.speedBonus != 0f) pc.ApplySpeedBonus(SpeedBonus);
            Debug.Log("[PlayerStats] Unlocked skill: " + skillId);
            return true;
        }

        public bool IsUnlocked(string id) => unlocked.Contains(id);
        public IReadOnlyDictionary<string, SkillDataEntry> AllSkills => skillDefs;

        public List<string> SerializeSkills() => new List<string>(unlocked);

        public void Deserialize(int level, int xp, List<string> skills)
        {
            Level = Mathf.Max(1, level);
            XP = Mathf.Max(0, xp);
            XPToNextLevel = Mathf.RoundToInt(100f * Mathf.Pow(1.25f, Level - 1));
            unlocked.Clear();
            DamageBonus = 0f; HealthBonus = 0f; SpeedBonus = 1f;
            SkillPoints = Mathf.Max(0, Level - 1 - (skills != null ? skills.Count : 0));
            if (skills != null)
            {
                foreach (var id in skills)
                {
                    if (skillDefs.TryGetValue(id, out var def))
                    {
                        unlocked.Add(id);
                        DamageBonus += def.damageBonus;
                        HealthBonus += def.healthBonus;
                        SpeedBonus += def.speedBonus;
                    }
                }
            }
            var health = GetComponent<PlayerHealth>();
            if (health != null && HealthBonus != 0f) health.ApplyMaxHealthBonus(HealthBonus);
        }
    }
}
