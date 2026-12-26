using UnityEngine;

namespace ApocalypseZero.Core
{
    /// <summary>
    /// Mobile safety net: measures real frame rate during gameplay and drops
    /// the quality tier once if the device cannot hold the target. Only ever
    /// lowers (no oscillation) and only on handhelds, so the editor keeps the
    /// quality you selected.
    /// </summary>
    public class PerformanceGuard : MonoBehaviour
    {
        [Header("Sampling")]
        public float sampleSeconds = 5f;
        public float lowFpsThreshold = 40f;

        [Tooltip("Stop lowering once this tier is reached (0 = Low).")]
        public int minQualityLevel = 0;

        float elapsed;
        int frames;
        bool alreadyLowered;
        bool active;

        void Start()
        {
            active = MobilePlatform.IsMobile;
        }

        void Update()
        {
            if (!active) return;

            // Paused/lobby frames say nothing about gameplay cost.
            if (GameManager.Instance != null &&
                (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen))
            {
                elapsed = 0f;
                frames = 0;
                return;
            }

            elapsed += Time.unscaledDeltaTime;
            frames++;
            if (elapsed < sampleSeconds) return;

            float fps = frames / elapsed;
            elapsed = 0f;
            frames = 0;

            if (fps >= lowFpsThreshold || alreadyLowered) return;

            var settings = SettingsManager.Instance;
            if (settings == null || settings.Data.qualityLevel <= minQualityLevel) return;

            alreadyLowered = true;
            settings.Data.qualityLevel = Mathf.Max(minQualityLevel, settings.Data.qualityLevel - 1);
            settings.Apply(settings.Data);
            Debug.Log("[PerformanceGuard] " + Mathf.RoundToInt(fps) + " fps -> quality "
                      + settings.Data.qualityLevel);

            if (ApocalypseZero.UI.UIManager.Instance != null && ApocalypseZero.UI.UIManager.Instance.HUD != null)
                ApocalypseZero.UI.UIManager.Instance.HUD.ShowMessage("Performance: quality lowered to keep the frame rate");
        }
    }
}
