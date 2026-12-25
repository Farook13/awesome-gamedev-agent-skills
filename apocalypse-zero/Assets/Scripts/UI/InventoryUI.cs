using UnityEngine;
using ApocalypseZero.Core;
using ApocalypseZero.Player;

namespace ApocalypseZero.UI
{
    /// <summary>Inventory grid with item counts, use bandage/food, drop.</summary>
    public class InventoryUI : MonoBehaviour
    {
        TMPro.TextMeshProUGUI listLabel;

        void Start()
        {
            var panel = UIBuilder.Panel(transform, "InventoryPanel", new Vector2(0.5f, 0.5f), new Vector2(700f, 600f), new Color(0.05f, 0.07f, 0.1f, 0.92f));
            UIBuilder.Label(panel.transform, "INVENTORY", 36, new Vector2(0.5f, 0.92f));
            listLabel = UIBuilder.Label(panel.transform, "", 20, new Vector2(0.5f, 0.55f));
            UIBuilder.Button(panel.transform, "USE BANDAGE", new Vector2(0.3f, 0.15f), Vector2.zero, UseBandage);
            UIBuilder.Button(panel.transform, "EAT FOOD", new Vector2(0.7f, 0.15f), Vector2.zero, EatFood);
            UIBuilder.Button(panel.transform, "BACK", new Vector2(0.5f, 0.05f), Vector2.zero, () => UIManager.Instance.ShowHUD());
        }

        void OnEnable() => Refresh();

        void Refresh()
        {
            var inv = PlayerInventory.Instance;
            if (inv == null) { listLabel.text = "No inventory."; return; }
            string s = "";
            foreach (var kv in inv.Items)
            {
                string name = inv.Defs.TryGetValue(kv.Key, out var def) ? def.displayName : kv.Key;
                s += name + "  x" + kv.Value + "\n";
            }
            listLabel.text = string.IsNullOrEmpty(s) ? "(empty)" : s;
        }

        void UseBandage()
        {
            var inv = PlayerInventory.Instance;
            var health = PlayerHealth.Instance;
            if (inv != null && health != null && inv.Has("bandage"))
            {
                inv.RemoveItem("bandage");
                health.Heal(40f);
                Refresh();
            }
        }

        void EatFood()
        {
            var inv = PlayerInventory.Instance;
            var health = PlayerHealth.Instance;
            if (inv != null && health != null && inv.Has("food"))
            {
                inv.RemoveItem("food");
                health.Heal(20f);
                Refresh();
            }
        }
    }
}
