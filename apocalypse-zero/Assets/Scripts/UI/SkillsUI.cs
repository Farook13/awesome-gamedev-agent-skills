using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Core;
using ApocalypseZero.Player;
using ApocalypseZero.Audio;

namespace ApocalypseZero.UI
{
    /// <summary>
    /// Skill tree screen: lists every skill from skills.json with its branch,
    /// level requirement and effect, and spends skill points to unlock it.
    /// Opened with K from the HUD or from the pause menu.
    /// </summary>
    public class SkillsUI : MonoBehaviour
    {
        TMPro.TextMeshProUGUI header;
        TMPro.TextMeshProUGUI message;
        GameObject listRoot;
        readonly List<UnityEngine.UI.Button> buttons = new List<UnityEngine.UI.Button>();
        readonly List<string> order = new List<string>();

        void Start()
        {
            var panel = UIBuilder.Panel(transform, "SkillsPanel", new Vector2(0.5f, 0.5f),
                new Vector2(900f, 760f), new Color(0.05f, 0.07f, 0.1f, 0.94f));
            header = UIBuilder.Label(panel.transform, "SKILLS", 36, new Vector2(0.5f, 0.94f), new Vector2(0f, -20f));
            message = UIBuilder.Label(panel.transform, "", 20, new Vector2(0.5f, 0.86f), new Vector2(0f, -10f));
            listRoot = new GameObject("SkillList");
            listRoot.transform.SetParent(panel.transform, false);
            var listRt = listRoot.AddComponent<RectTransform>();
            listRt.anchorMin = new Vector2(0f, 0.12f);
            listRt.anchorMax = new Vector2(1f, 0.84f);
            listRt.offsetMin = Vector2.zero;
            listRt.offsetMax = Vector2.zero;
            UIBuilder.Button(panel.transform, "BACK", new Vector2(0.5f, 0.06f), Vector2.zero,
                () => UIManager.Instance.Back());
            Rebuild();
        }

        void OnEnable() { Rebuild(); }

        void Rebuild()
        {
            if (listRoot == null) return;
            foreach (Transform child in listRoot.transform) Destroy(child.gameObject);
            buttons.Clear();
            order.Clear();

            var stats = PlayerStats.Instance;
            if (stats == null)
            {
                header.text = "SKILLS";
                message.text = "No player yet";
                return;
            }

            header.text = "SKILLS   Lv " + stats.Level + "   Points " + stats.SkillPoints;

            int index = 0;
            foreach (var pair in stats.AllSkills)
            {
                order.Add(pair.Key);
                var def = pair.Value;
                bool unlocked = stats.IsUnlocked(def.id);
                bool affordable = stats.CanUnlock(def.id);

                float y = -index * 74f;
                var row = new GameObject("Skill_" + def.id);
                row.transform.SetParent(listRoot.transform, false);
                var rt = row.AddComponent<RectTransform>();
                rt.anchorMin = new Vector2(0.5f, 1f);
                rt.anchorMax = new Vector2(0.5f, 1f);
                rt.anchoredPosition = new Vector2(0f, y - 20f);
                rt.sizeDelta = new Vector2(820f, 64f);

                var img = row.AddComponent<UnityEngine.UI.Image>();
                img.color = unlocked ? new Color(0.16f, 0.34f, 0.2f, 0.85f)
                                     : new Color(0.12f, 0.16f, 0.24f, 0.85f);

                var label = UIBuilder.Label(row.transform,
                    def.displayName + "  [" + def.branch + "]  Lv " + def.requiredLevel + " — " + def.description,
                    18, new Vector2(0.02f, 0.5f));
                label.alignment = TMPro.TextAlignmentOptions.Left;
                label.rectTransform.anchorMin = new Vector2(0f, 0f);
                label.rectTransform.anchorMax = new Vector2(0.72f, 1f);
                label.rectTransform.offsetMin = new Vector2(16f, 0f);
                label.rectTransform.offsetMax = new Vector2(0f, 0f);

                string id = def.id;
                if (unlocked)
                {
                    var owned = UIBuilder.Label(row.transform, "OWNED", 18, new Vector2(0.88f, 0.5f));
                    owned.alignment = TMPro.TextAlignmentOptions.Center;
                    owned.rectTransform.anchorMin = new Vector2(0.74f, 0f);
                    owned.rectTransform.anchorMax = new Vector2(1f, 1f);
                    owned.rectTransform.offsetMin = Vector2.zero;
                    owned.rectTransform.offsetMax = Vector2.zero;
                }
                else
                {
                    var btn = UIBuilder.Button(row.transform, affordable ? "UNLOCK" : "LOCKED",
                        new Vector2(0.88f, 0.5f), Vector2.zero, () => Buy(id));
                    btn.interactable = affordable;
                    var rt2 = btn.GetComponent<RectTransform>();
                    rt2.sizeDelta = new Vector2(140f, 48f);
                    buttons.Add(btn);
                }
                index++;
            }
            message.text = stats.SkillPoints > 0
                ? "Spend " + stats.SkillPoints + " skill point(s)"
                : "Earn levels by killing zombies to gain skill points";
        }

        void Buy(string skillId)
        {
            var stats = PlayerStats.Instance;
            if (stats == null) return;
            if (stats.UnlockSkill(skillId))
            {
                if (AudioManager.Instance != null) AudioManager.Instance.PlayLevelUp();
                Rebuild();
            }
            else
            {
                message.text = "Cannot unlock yet: need the level requirement and a skill point";
            }
        }
    }
}
