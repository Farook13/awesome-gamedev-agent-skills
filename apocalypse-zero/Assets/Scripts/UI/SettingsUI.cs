using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.UI
{
    /// <summary>Graphics/audio/input settings with save.</summary>
    public class SettingsUI : MonoBehaviour
    {
        TMPro.TextMeshProUGUI qualityLabel;
        TMPro.TextMeshProUGUI volumeLabel;

        void Start()
        {
            var panel = UIBuilder.Panel(transform, "SettingsPanel", new Vector2(0.5f, 0.5f), new Vector2(650f, 600f), new Color(0.05f, 0.07f, 0.1f, 0.92f));
            UIBuilder.Label(panel.transform, "SETTINGS", 36, new Vector2(0.5f, 0.92f));
            qualityLabel = UIBuilder.Label(panel.transform, "", 22, new Vector2(0.5f, 0.78f));
            volumeLabel = UIBuilder.Label(panel.transform, "", 22, new Vector2(0.5f, 0.66f));
            UIBuilder.Button(panel.transform, "QUALITY: CYCLE", new Vector2(0.5f, 0.55f), Vector2.zero, CycleQuality);
            UIBuilder.Button(panel.transform, "VOLUME: CYCLE", new Vector2(0.5f, 0.43f), Vector2.zero, CycleVolume);
            UIBuilder.Button(panel.transform, "SAVE SETTINGS", new Vector2(0.5f, 0.31f), Vector2.zero, Save);
            UIBuilder.Button(panel.transform, "BACK", new Vector2(0.5f, 0.19f), Vector2.zero, () => UIManager.Instance.Back());
            Refresh();
        }

        void Refresh()
        {
            var d = SettingsManager.Instance != null ? SettingsManager.Instance.Data : new SettingsData();
            string[] q = { "Low", "Medium", "High" };
            qualityLabel.text = "Quality: " + q[Mathf.Clamp(d.qualityLevel, 0, 2)];
            volumeLabel.text = "Master volume: " + Mathf.RoundToInt(d.masterVolume * 100f) + "%";
        }

        void CycleQuality()
        {
            if (SettingsManager.Instance == null) return;
            var d = SettingsManager.Instance.Data;
            d.qualityLevel = (d.qualityLevel + 1) % 3;
            SettingsManager.Instance.Apply(d);
            Refresh();
        }

        void CycleVolume()
        {
            if (SettingsManager.Instance == null) return;
            var d = SettingsManager.Instance.Data;
            d.masterVolume = d.masterVolume >= 1f ? 0.2f : d.masterVolume + 0.2f;
            SettingsManager.Instance.Apply(d);
            Refresh();
        }

        void Save()
        {
            if (SettingsManager.Instance != null) SettingsManager.Instance.SaveNow();
            Refresh();
        }
    }
}
