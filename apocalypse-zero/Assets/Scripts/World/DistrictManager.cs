using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Core;
using ApocalypseZero.Player;

namespace ApocalypseZero.World
{
    /// <summary>Tracks current district, clearing objectives and threat scaling.</summary>
    public class DistrictManager : MonoBehaviour
    {
        public string CurrentDistrictId { get; private set; }
        public int CurrentThreat { get; private set; } = 1;
        public int KillsInDistrict { get; private set; }
        public int KillsToClear = 15;

        CityGenerator city;
        readonly HashSet<string> clearedDistricts = new HashSet<string>();

        void Start()
        {
            city = FindAnyObjectByType<CityGenerator>();
            EventBus.OnZombieKilled += OnZombieKilled;
        }

        void OnDestroy()
        {
            EventBus.OnZombieKilled -= OnZombieKilled;
        }

        void OnZombieKilled()
        {
            RegisterKillInDistrict();
            if (CurrentDistrictId != null && IsDistrictCleared(KillsToClear)
                && !clearedDistricts.Contains(CurrentDistrictId))
            {
                clearedDistricts.Add(CurrentDistrictId);
                MarkCleared();
            }
        }

        void Update()
        {
            if (city == null) return;
            // Track the *player*, not this manager object (which sits at origin).
            var player = PlayerController.Instance;
            Vector3 pos = player != null ? player.transform.position : transform.position;
            var d = city.GetDistrictAt(pos);
            if (d != null && d.id != CurrentDistrictId)
            {
                CurrentDistrictId = d.id;
                CurrentThreat = d.threatLevel;
                KillsInDistrict = 0;
                Debug.Log("[DistrictManager] Entered " + d.displayName + " (threat " + d.threatLevel + ")");
            }
        }

        public void RegisterKillInDistrict() { KillsInDistrict++; }

        public bool IsDistrictCleared(int killsRequired = 15) => KillsInDistrict >= killsRequired;

        public void MarkCleared()
        {
            if (GameManager.Instance != null) GameManager.Instance.RegisterDistrictCleared();
            if (CurrentDistrictId != null) EventBus.RaiseDistrictCleared(CurrentDistrictId);
        }
    }
}
