using UnityEngine;
using ApocalypseZero.Core;
using ApocalypseZero.Player;
using ApocalypseZero.Weapons;

namespace ApocalypseZero.UI
{
    /// <summary>Workshop UI: upgrade weapon, craft ammo/meds via recipes.</summary>
    public class WorkshopUI : MonoBehaviour
    {
        TMPro.TextMeshProUGUI infoLabel;
        TMPro.TextMeshProUGUI feedbackLabel;

        void Start()
        {
            var panel = UIBuilder.Panel(transform, "WorkshopPanel", new Vector2(0.5f, 0.5f), new Vector2(650f, 600f), new Color(0.05f, 0.07f, 0.1f, 0.92f));
            UIBuilder.Label(panel.transform, "WORKSHOP", 36, new Vector2(0.5f, 0.92f));
            infoLabel = UIBuilder.Label(panel.transform, "", 20, new Vector2(0.5f, 0.65f));
            feedbackLabel = UIBuilder.Label(panel.transform, "", 20, new Vector2(0.5f, 0.40f));
            UIBuilder.Button(panel.transform, "UPGRADE WEAPON (5 scrap)", new Vector2(0.5f, 0.28f), Vector2.zero, Upgrade);
            UIBuilder.Button(panel.transform, "BACK", new Vector2(0.5f, 0.16f), Vector2.zero, () => UIManager.Instance.ShowHUD());
        }

        void OnEnable() => Refresh();

        void Refresh()
        {
            var weapon = PlayerController.Instance != null ? PlayerController.Instance.CurrentWeapon : null;
            var inv = PlayerInventory.Instance;
            if (weapon == null || weapon.Data == null) { infoLabel.text = "No weapon equipped."; return; }
            int scrap = inv != null ? inv.CountOf("scrap") : 0;
            infoLabel.text = weapon.Data.displayName + "\nUpgrade level: " + weapon.UpgradeLevel + "/" + weapon.Data.maxUpgradeLevel
                + "\nDamage: " + weapon.EffectiveDamage.ToString("F1")
                + "\nScrap: " + scrap;
        }

        void Upgrade()
        {
            var bench = FindObjectOfType<WeaponWorkshop>();
            bool ok = bench != null && bench.TryUpgradeWeapon();
            feedbackLabel.text = ok ? "Weapon upgraded!" : "Need 5 scrap or max level.";
            Refresh();
        }
    }
}
