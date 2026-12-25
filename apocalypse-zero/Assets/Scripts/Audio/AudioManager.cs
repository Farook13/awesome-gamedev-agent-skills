using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.Audio
{
    /// <summary>
    /// Procedural audio: all SFX are synthesized at runtime (no binary assets
    /// needed) — gunshots, zombie groans, pickups, UI, ambient wind.
    /// Optional WAV files in Assets/Audio override the synth when present.
    /// </summary>
    public class AudioManager : MonoBehaviour
    {
        public static AudioManager Instance { get; private set; }

        AudioSource sfxSource;
        AudioSource ambientSource;
        AudioSource musicSource;

        // Clips are synthesized once at startup: generating a clip per shot
        // (as the first version did) allocates on every trigger pull.
        AudioClip shotClip;
        AudioClip shotgunClip;
        AudioClip meleeClip;
        AudioClip pickupClip;
        AudioClip attackClip;
        AudioClip deathClip;
        AudioClip uiClip;
        AudioClip levelUpClip;

        public void Initialize()
        {
            if (sfxSource == null)
            {
                sfxSource = gameObject.AddComponent<AudioSource>();
                sfxSource.playOnAwake = false;
            }
            if (ambientSource == null)
            {
                ambientSource = gameObject.AddComponent<AudioSource>();
                ambientSource.loop = true;
                ambientSource.playOnAwake = false;
            }
            if (musicSource == null)
            {
                musicSource = gameObject.AddComponent<AudioSource>();
                musicSource.loop = true;
                musicSource.playOnAwake = false;
            }
            if (shotClip == null) BuildClips();
            StartAmbient();
            // Settings may have been applied before these sources existed.
            if (SettingsManager.Instance != null) ApplyVolumes(SettingsManager.Instance.Data);
        }

        public void ApplyVolumes(SettingsData d)
        {
            if (sfxSource != null) sfxSource.volume = d.sfxVolume;
            if (ambientSource != null) ambientSource.volume = d.musicVolume * 0.7f;
            if (musicSource != null) musicSource.volume = d.musicVolume;
        }

        void StartAmbient()
        {
            var clip = SynthWind(4f);
            if (clip != null) { ambientSource.clip = clip; ambientSource.Play(); }
        }

        // ---- Synthesized SFX ----

        void BuildClips()
        {
            shotClip = SynthNoiseBurst(0.12f, 0.6f);
            shotgunClip = SynthNoiseBurst(0.18f, 0.9f);
            meleeClip = SynthNoiseBurst(0.08f, 0.3f);
            pickupClip = SynthTone(880f, 0.08f, 0.4f);
            attackClip = SynthGroan(0.3f);
            deathClip = SynthGroan(0.5f);
            uiClip = SynthTone(1200f, 0.04f, 0.3f);
            levelUpClip = SynthTone(660f, 0.25f, 0.5f);
        }

        public void PlayGunshot(string weaponId)
        {
            PlaySynth(weaponId == "shotgun" ? shotgunClip : shotClip, 0.8f);
        }

        public void PlayMelee() => PlaySynth(meleeClip, 0.5f);
        public void PlayPickup() => PlaySynth(pickupClip, 0.5f);
        public void PlayZombieAttack() => PlaySynth(attackClip, 0.4f);
        public void PlayZombieDeath() => PlaySynth(deathClip, 0.5f);
        public void PlayUIClick() => PlaySynth(uiClip, 0.4f);
        public void PlayLevelUp() => PlaySynth(levelUpClip, 0.6f);

        void PlaySynth(AudioClip clip, float volume)
        {
            if (clip == null || sfxSource == null) return;
            sfxSource.PlayOneShot(clip, volume);
        }

        AudioClip SynthNoiseBurst(float duration, float intensity)
        {
            int rate = 22050;
            int samples = Mathf.RoundToInt(duration * rate);
            var clip = AudioClip.Create("noise", samples, 1, rate, false);
            var data = new float[samples];
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)samples;
                data[i] = (Random.Range(-1f, 1f)) * intensity * (1f - t) * (1f - t);
            }
            clip.SetData(data, 0);
            return clip;
        }

        AudioClip SynthTone(float freq, float duration, float intensity)
        {
            int rate = 22050;
            int samples = Mathf.RoundToInt(duration * rate);
            var clip = AudioClip.Create("tone", samples, 1, rate, false);
            var data = new float[samples];
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)rate;
                data[i] = Mathf.Sin(2f * Mathf.PI * freq * t) * intensity * (1f - t / duration);
            }
            clip.SetData(data, 0);
            return clip;
        }

        AudioClip SynthGroan(float duration)
        {
            int rate = 22050;
            int samples = Mathf.RoundToInt(duration * rate);
            var clip = AudioClip.Create("groan", samples, 1, rate, false);
            var data = new float[samples];
            float freq = Random.Range(80f, 140f);
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)rate;
                float wobble = 1f + 0.3f * Mathf.Sin(2f * Mathf.PI * 8f * t);
                data[i] = Mathf.Sin(2f * Mathf.PI * freq * wobble * t) * 0.5f * Mathf.Sin(Mathf.PI * (i / (float)samples));
            }
            clip.SetData(data, 0);
            return clip;
        }

        AudioClip SynthWind(float duration)
        {
            int rate = 22050;
            int samples = Mathf.RoundToInt(duration * rate);
            var clip = AudioClip.Create("wind", samples, 1, rate, false);
            var data = new float[samples];
            float smoothed = 0f;
            for (int i = 0; i < samples; i++)
            {
                smoothed = smoothed * 0.98f + Random.Range(-1f, 1f) * 0.02f;
                data[i] = Mathf.Clamp(smoothed * 8f, -1f, 1f);
            }
            clip.SetData(data, 0);
            return clip;
        }
    }
}
