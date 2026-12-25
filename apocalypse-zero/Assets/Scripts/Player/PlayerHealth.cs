using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.Player
{
    public class PlayerHealth : MonoBehaviour
    {
        public static PlayerHealth Instance { get; private set; }

        [Header("Health")]
        public float maxHealth = 100f;
        public float Current { get; private set; } = 100f;
        public float regenPerSecond = 1.5f;
        public float regenDelay = 5f;
        public bool IsDead { get; private set; }

        float lastDamageTime = -100f;
        public event System.Action<float, float> OnHealthChanged;

        void Awake()
        {
            Instance = this;
            Current = maxHealth;
        }

        void OnDestroy()
        {
            if (Instance == this) Instance = null;
        }

        void Update()
        {
            if (IsDead) return;
            if (Time.time - lastDamageTime > regenDelay && Current < maxHealth)
            {
                Current = Mathf.Min(maxHealth, Current + regenPerSecond * Time.deltaTime);
                OnHealthChanged?.Invoke(Current, maxHealth);
            }
        }

        public void TakeDamage(float amount, string source = "zombie")
        {
            if (IsDead || amount <= 0) return;
            Current = Mathf.Max(0f, Current - amount);
            lastDamageTime = Time.time;
            OnHealthChanged?.Invoke(Current, maxHealth);
            EventBus.RaisePlayerDamaged(source);
            if (Current <= 0f)
            {
                IsDead = true;
                EventBus.RaisePlayerDied();
                Debug.Log("[PlayerHealth] Player died from " + source);
            }
        }

        public void Heal(float amount)
        {
            if (IsDead) return;
            Current = Mathf.Min(maxHealth, Current + amount);
            OnHealthChanged?.Invoke(Current, maxHealth);
        }

        public void SetHealth(float value)
        {
            Current = Mathf.Clamp(value, 0f, maxHealth);
            IsDead = Current <= 0f;
            OnHealthChanged?.Invoke(Current, maxHealth);
        }

        [Tooltip("Where the player reappears after dying (the safehouse by default).")]
        public Vector3 respawnPoint = new Vector3(0f, 2f, 0f);

        public void Revive(float fraction = 0.5f)
        {
            IsDead = false;
            Current = maxHealth * fraction;
            lastDamageTime = Time.time;
            if (PlayerController.Instance != null)
            {
                var cc = PlayerController.Instance.GetComponent<CharacterController>();
                bool wasEnabled = cc != null && cc.enabled;
                if (cc != null) cc.enabled = false;      // CharacterController ignores direct teleports
                PlayerController.Instance.transform.position = respawnPoint;
                if (cc != null) cc.enabled = wasEnabled;
            }
            OnHealthChanged?.Invoke(Current, maxHealth);
        }

        public void ApplyMaxHealthBonus(float bonus)
        {
            maxHealth += bonus;
            Current = Mathf.Min(Current + bonus, maxHealth);
            OnHealthChanged?.Invoke(Current, maxHealth);
        }
    }
}
