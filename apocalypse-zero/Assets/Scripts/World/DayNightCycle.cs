using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.World
{
    /// <summary>Full day/night cycle: sun/moon, sky color, fog, zombie aggression at night.</summary>
    public class DayNightCycle : MonoBehaviour
    {
        [Header("Cycle")]
        public float dayLengthSeconds = 600f; // 10 min day
        public float timeOfDay = 0.35f;       // 0..1 (0 = midnight)
        public float nightAggression = 1.3f;

        Light sun;
        Light moon;
        float aggressionMultiplier = 1f;

        void Awake()
        {
            var sunObj = new GameObject("Sun");
            sun = sunObj.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.intensity = 1.2f;
            var moonObj = new GameObject("Moon");
            moon = moonObj.AddComponent<Light>();
            moon.type = LightType.Directional;
            moon.intensity = 0.25f;
            moon.color = new Color(0.6f, 0.7f, 1f);
        }

        public bool IsNight => timeOfDay < 0.25f || timeOfDay > 0.75f;
        public float AggressionMultiplier => IsNight ? nightAggression : 1f;

        void Update()
        {
            if (GameManager.Instance != null && (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen)) return;
            float previous = timeOfDay;
            timeOfDay = (timeOfDay + Time.deltaTime / dayLengthSeconds) % 1f;
            if (timeOfDay < previous && GameManager.Instance != null)
            {
                // Wrapped past midnight: a new in-game day for HUD/missions/save.
                GameManager.Instance.Day++;
            }
            float sunAngle = timeOfDay * 360f - 90f;
            sun.transform.rotation = Quaternion.Euler(sunAngle, -30f, 0f);
            moon.transform.rotation = Quaternion.Euler(sunAngle + 180f, 150f, 0f);

            float dayFactor = Mathf.Clamp01(Mathf.Sin(timeOfDay * Mathf.PI * 2f - Mathf.PI / 2f) * 0.5f + 0.5f);
            sun.intensity = Mathf.Lerp(0.05f, 1.3f, dayFactor);
            moon.intensity = Mathf.Lerp(0.3f, 0.05f, dayFactor);
            RenderSettings.ambientLight = Color.Lerp(new Color(0.08f, 0.1f, 0.16f), new Color(0.55f, 0.6f, 0.7f), dayFactor);
            RenderSettings.fogColor = Color.Lerp(new Color(0.05f, 0.06f, 0.1f), new Color(0.6f, 0.65f, 0.75f), dayFactor);
            RenderSettings.fogDensity = Mathf.Lerp(0.012f, 0.004f, dayFactor);
            aggressionMultiplier = IsNight ? nightAggression : 1f;
        }
    }
}
