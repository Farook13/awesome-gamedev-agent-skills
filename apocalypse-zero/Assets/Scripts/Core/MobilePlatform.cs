using UnityEngine;

namespace ApocalypseZero.Core
{
    /// <summary>
    /// Android/mobile host setup, applied once at boot:
    /// frame cap, vsync off (we cap manually), screen never sleeps, landscape
    /// auto-rotation, sensible quality for the device's RAM and a reduced
    /// internal render resolution on weaker phones.
    /// </summary>
    public class MobilePlatform : MonoBehaviour
    {
        public static bool IsMobile =>
            Application.isMobilePlatform || SystemInfo.deviceType == DeviceType.Handheld;

        [Header("Frame budget")]
        public int targetFps = 60;

        [Tooltip("Internal render resolution used when the device has < 3 GB RAM.")]
        [Range(0.5f, 1f)] public float weakDeviceRenderScale = 0.8f;

        [Header("Quality")]
        [Tooltip("RAM (MB) below which the device is treated as low-end.")]
        public int weakDeviceRamMb = 3072;

        void Awake()
        {
            if (!IsMobile) return;

            Application.targetFrameRate = targetFps;
            // With a manual frame cap, vsync would halve the rate on 60 Hz panels
            // whenever a frame misses its budget.
            QualitySettings.vSyncCount = 0;
            Screen.sleepTimeout = SleepTimeout.NeverSleep;

            Screen.orientation = ScreenOrientation.AutoRotation;
            Screen.autorotateToLandscapeLeft = true;
            Screen.autorotateToLandscapeRight = true;
            Screen.autorotateToPortrait = false;
            Screen.autorotateToPortraitUpsideDown = false;

            ApplyDeviceDefaults();
        }

        void ApplyDeviceDefaults()
        {
            int ramMb = SystemInfo.systemMemorySize;
            bool weak = ramMb > 0 && ramMb < weakDeviceRamMb;
            bool hasSave = SaveSystem.HasSave() || SaveSystem.HasSave(true);

            var settings = SettingsManager.Instance;
            if (settings != null && !hasSave)
            {
                // Only touch quality on a fresh install: a returning player's
                // chosen setting must win.
                settings.Data.qualityLevel = weak ? 0 : 1;
                settings.Apply(settings.Data);
            }

            if (weak && weakDeviceRenderScale < 0.999f)
            {
                // Render fewer pixels, upscale to the panel: the single biggest
                // win on low-end GPUs.
                ScalableBufferManager.ResizeBuffers(weakDeviceRenderScale, weakDeviceRenderScale);
            }

            Debug.Log("[MobilePlatform] device=" + SystemInfo.deviceModel
                      + " ram=" + ramMb + "MB weak=" + weak
                      + " quality=" + (settings != null ? settings.Data.qualityLevel : -1)
                      + " renderScale=" + (weak ? weakDeviceRenderScale : 1f));
        }
    }
}
