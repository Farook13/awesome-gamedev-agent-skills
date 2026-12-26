using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.World
{
    public enum WeatherType { Clear, Fog, Rain, Storm }

    /// <summary>Dynamic weather: fog density, rain particles, wind audio hooks.</summary>
    public class WeatherSystem : MonoBehaviour
    {
        [Header("Weather")]
        public WeatherType Current = WeatherType.Clear;
        public float changeInterval = 90f;

        ParticleSystem rain;
        float timer;

        void Awake()
        {
            BuildRain();
        }

        void BuildRain()
        {
            var go = new GameObject("Rain");
            rain = go.AddComponent<ParticleSystem>();
            var main = rain.main;
            main.loop = true;
            main.playOnAwake = false;
            main.startLifetime = 1.2f;
            main.startSpeed = 1.5f;          // emitted slowly…
            main.gravityModifier = 2.5f;     // …then gravity makes it fall
            main.maxParticles = 800;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            var emission = rain.emission;
            emission.rateOverTime = 300f;
            var shape = rain.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = new Vector3(60f, 1f, 60f);
            var renderer = go.GetComponent<ParticleSystemRenderer>();
            // Particles/Unlit when URP is active, otherwise the built-in unlit
            // shader (which is guaranteed to exist in a player build).
            var rainShader = Shader.Find("Universal Render Pipeline/Particles/Unlit")
                             ?? ApocalypseZero.Core.MaterialFactory.UnlitShader;
            renderer.material = new Material(rainShader);
            ApocalypseZero.Core.MaterialFactory.MakeTransparent(renderer.material);
            renderer.material.color = new Color(0.6f, 0.7f, 0.9f, 0.5f);
            renderer.renderMode = ParticleSystemRenderMode.Stretch;
            renderer.lengthScale = 0.5f;
        }

        void Update()
        {
            if (GameManager.Instance != null && (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen)) return;

            // Keep the rain volume over the player so it never "runs out".
            if (rain != null && rain.gameObject.activeSelf)
            {
                var cam = Camera.main;
                if (cam != null) rain.transform.position = cam.transform.position + Vector3.up * 18f;
            }

            timer -= Time.deltaTime;
            if (timer <= 0f)
            {
                timer = changeInterval;
                int roll = Random.Range(0, 100);
                Current = roll < 50 ? WeatherType.Clear : roll < 70 ? WeatherType.Fog : roll < 90 ? WeatherType.Rain : WeatherType.Storm;
                Apply();
            }
        }

        void Apply()
        {
            switch (Current)
            {
                case WeatherType.Clear:
                    RenderSettings.fogDensity = 0.004f;
                    rain.gameObject.SetActive(false);
                    break;
                case WeatherType.Fog:
                    RenderSettings.fogDensity = 0.02f;
                    rain.gameObject.SetActive(false);
                    break;
                case WeatherType.Rain:
                    RenderSettings.fogDensity = 0.008f;
                    rain.gameObject.SetActive(true);
                    rain.transform.position = Camera.main != null ? Camera.main.transform.position + Vector3.up * 20f : Vector3.up * 20f;
                    break;
                case WeatherType.Storm:
                    RenderSettings.fogDensity = 0.012f;
                    rain.gameObject.SetActive(true);
                    rain.transform.position = Camera.main != null ? Camera.main.transform.position + Vector3.up * 20f : Vector3.up * 20f;
                    break;
            }
            Debug.Log("[WeatherSystem] Weather -> " + Current);
        }
    }
}
