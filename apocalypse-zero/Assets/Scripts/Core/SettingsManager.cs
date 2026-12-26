using UnityEngine;
using ApocalypseZero.Audio;

namespace ApocalypseZero.Core
{
    /// <summary>Runtime graphics/audio/input settings, persisted in the save file.</summary>
    public class SettingsManager : MonoBehaviour
    {
        public static SettingsManager Instance { get; private set; }
        public SettingsData Data = new SettingsData();

        void Awake()
        {
            if (Instance != null && Instance != this) { Destroy(gameObject); return; }
            Instance = this;
            DontDestroyOnLoad(gameObject);
            Apply(Data);
        }

        public SettingsData ToData() => Data;

        public void Apply(SettingsData d)
        {
            if (d == null) return;
            Data = d;
            ApplyQuality();
            ApplyAudio();
            ApplyFrameRate();
        }

        void ApplyQuality()
        {
            int q = Mathf.Clamp(Data.qualityLevel, 0, 2);
            QualitySettings.SetQualityLevel(q, true);
            // Pixel light / shadow distance scaling for mobile tiers.
            if (q == 0) { QualitySettings.shadowDistance = 40f; QualitySettings.pixelLightCount = 0; }
            else if (q == 1) { QualitySettings.shadowDistance = 80f; QualitySettings.pixelLightCount = 1; }
            else { QualitySettings.shadowDistance = 150f; QualitySettings.pixelLightCount = 2; }
        }

        void ApplyAudio()
        {
            AudioListener.volume = Data.masterVolume;
            if (AudioManager.Instance != null) AudioManager.Instance.ApplyVolumes(Data);
        }

        void ApplyFrameRate()
        {
            int cap = Data.frameRateCap <= 0 ? 60 : Data.frameRateCap;
            Application.targetFrameRate = cap;
            QualitySettings.vSyncCount = 1;
        }

        public void SaveNow()
        {
            if (GameManager.Instance != null) SaveSystem.Save(GameManager.Instance.BuildSaveData());
        }
    }
}
