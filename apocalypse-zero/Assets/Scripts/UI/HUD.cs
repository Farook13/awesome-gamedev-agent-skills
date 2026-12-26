using UnityEngine;
using ApocalypseZero.Audio;
using ApocalypseZero.Core;
using ApocalypseZero.Player;

namespace ApocalypseZero.UI
{
    /// <summary>In-game HUD: health, XP/level, ammo, objective, district, minimap text.</summary>
    public class HUD : MonoBehaviour
    {
        TMPro.TextMeshProUGUI healthLabel;
        TMPro.TextMeshProUGUI xpLabel;
        TMPro.TextMeshProUGUI ammoLabel;
        TMPro.TextMeshProUGUI objectiveLabel;
        TMPro.TextMeshProUGUI districtLabel;
        TMPro.TextMeshProUGUI messageLabel;
        float messageTimer;
        UnityEngine.UI.Button respawnButton;
        ApocalypseZero.World.DistrictManager districtManager;

        void Start()
        {
            healthLabel = UIBuilder.Label(transform, "HP 100", 24, new Vector2(0.02f, 0.95f));
            healthLabel.alignment = TMPro.TextAlignmentOptions.TopLeft;
            xpLabel = UIBuilder.Label(transform, "Lv 1  XP 0", 20, new Vector2(0.02f, 0.90f));
            xpLabel.alignment = TMPro.TextAlignmentOptions.TopLeft;
            xpLabel.alignment = TMPro.TextAlignmentOptions.TopLeft;
            districtLabel = UIBuilder.Label(transform, "", 20, new Vector2(0.02f, 0.85f));
            districtLabel.alignment = TMPro.TextAlignmentOptions.TopLeft;
            objectiveLabel = UIBuilder.Label(transform, "", 22, new Vector2(0.5f, 0.95f));
            ammoLabel = UIBuilder.Label(transform, "", 28, new Vector2(0.98f, 0.08f));
            ammoLabel.alignment = TMPro.TextAlignmentOptions.BottomRight;
            messageLabel = UIBuilder.Label(transform, "", 26, new Vector2(0.5f, 0.75f));

            // Crosshair: a small semi-transparent dot at screen centre.
            var cross = UIBuilder.Panel(transform, "Crosshair", new Vector2(0.5f, 0.5f),
                new Vector2(6f, 6f), new Color(1f, 1f, 1f, 0.55f));
            cross.transform.SetAsLastSibling();

            // Pause button, because phones have no Escape key.
            UIBuilder.Button(transform, "II", new Vector2(0.97f, 0.93f), Vector2.zero,
                () => UIManager.Instance.ShowPause());

            // Respawn button: shown only while dead (works on touch and desktop).
            respawnButton = UIBuilder.Button(transform, "RESPAWN", new Vector2(0.5f, 0.45f), Vector2.zero, Respawn);
            respawnButton.gameObject.SetActive(false);

            EventBus.OnMissionUpdated += text => { objectiveLabel.text = text; ShowMessage(text); };
            EventBus.OnAchievementUnlocked += id => ShowMessage("Achievement: " + id);
            EventBus.OnLevelUp += level => { ShowMessage("Level up! Lv " + level); if (AudioManager.Instance != null) AudioManager.Instance.PlayLevelUp(); };
            EventBus.OnDistrictCleared += id => ShowMessage("District cleared: " + id);
            EventBus.OnPlayerDied += () => ShowMessage("YOU DIED — press R to respawn");
        }

        void Update()
        {
            if (healthLabel == null) return;    // Start has not run yet
            var health = PlayerHealth.Instance;
            if (health != null) healthLabel.text = "HP " + Mathf.CeilToInt(health.Current) + "/" + Mathf.CeilToInt(health.maxHealth);
            var stats = PlayerStats.Instance;
            if (stats != null)
            {
                string skillHint = stats.SkillPoints > 0
                    ? (MobilePlatform.IsMobile ? "  skills: " + stats.SkillPoints + " pt" : "  [K] skills: " + stats.SkillPoints + " pt")
                    : "";
                xpLabel.text = "Lv " + stats.Level + "  XP " + stats.XP + "/" + stats.XPToNextLevel + skillHint;
                xpLabel.color = stats.SkillPoints > 0 ? new Color(1f, 0.9f, 0.4f) : Color.white;
            }
            var weapon = PlayerController.Instance != null ? PlayerController.Instance.CurrentWeapon : null;
            if (weapon != null && weapon.Data != null)
                string switchHint = MobilePlatform.IsMobile ? "" : "  [1-5]";
                ammoLabel.text = weapon.Data.type == "melee"
                    ? weapon.Data.displayName + switchHint
                    : weapon.Data.displayName + "  " + weapon.MagazineAmmo + " / " + weapon.ReserveAmmo + switchHint;
            // Cached: a per-frame FindObjectOfType would allocate every frame.
            if (districtManager == null) districtManager = FindAnyObjectByType<ApocalypseZero.World.DistrictManager>();
            if (districtManager != null && districtManager.CurrentDistrictId != null)
                districtLabel.text = districtManager.CurrentDistrictId + "  Threat " + districtManager.CurrentThreat;
            if (messageTimer > 0f) { messageTimer -= Time.deltaTime; if (messageTimer <= 0f) messageLabel.text = ""; }

            bool dead = PlayerHealth.Instance != null && PlayerHealth.Instance.IsDead;
            if (respawnButton != null && respawnButton.gameObject.activeSelf != dead)
                respawnButton.gameObject.SetActive(dead);

            if (Input.GetKeyDown(KeyCode.I)) UIManager.Instance.ShowInventory();
            if (Input.GetKeyDown(KeyCode.C)) UIManager.Instance.ShowCrafting();
            if (Input.GetKeyDown(KeyCode.K)) UIManager.Instance.ShowSkills();
            if (Input.GetKeyDown(KeyCode.R) && dead) Respawn();
            // Esc is handled once, centrally, in UIManager (no double toggle).
        }

        void Respawn()
        {
            if (PlayerHealth.Instance == null || !PlayerHealth.Instance.IsDead) return;
            PlayerHealth.Instance.Revive();
            ShowMessage("Respawned");
        }

        public void ShowMessage(string text)
        {
            if (messageLabel == null) return;   // HUD not built yet (still in lobby)
            messageLabel.text = text;
            messageTimer = 3f;
        }
    }
}
