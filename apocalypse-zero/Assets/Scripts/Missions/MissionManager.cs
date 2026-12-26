using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.Missions
{
    public enum MissionType { Campaign, Survival, Exploration, LocalCoop }

    /// <summary>
    /// Mission/objective system for all four modes.
    /// Campaign: clear districts in order. Survival: waves + day counter.
    /// Exploration: visit POIs. LocalCoop: shared objectives, 2nd player.
    /// </summary>
    public class MissionManager : MonoBehaviour
    {
        public static MissionManager Instance { get; private set; }

        public MissionType ActiveMission { get; private set; } = MissionType.Campaign;
        public string CurrentObjective { get; private set; } = "";
        public int ObjectiveProgress { get; private set; }
        public int ObjectiveTarget { get; private set; } = 1;
        public bool IsComplete { get; private set; }

        int survivalDay = 1;
        float survivalTimer;
        readonly HashSet<string> visitedPOIs = new HashSet<string>();

        void Awake()
        {
            Instance = this;
            EventBus.OnDistrictCleared += OnDistrictCleared;
            EventBus.OnPlayerDied += OnPlayerDied;
        }

        public void StartMission(MissionType type)
        {
            ActiveMission = type;
            IsComplete = false;
            visitedPOIs.Clear();
            survivalDay = 1;
            survivalTimer = 0f;
            ObjectiveProgress = 0;
            switch (type)
            {
                case MissionType.Campaign:
                    CurrentObjective = "Clear 3 districts (kill 15 zombies each)";
                    ObjectiveTarget = 3;
                    break;
                case MissionType.Survival:
                    CurrentObjective = "Survive as many days as possible";
                    ObjectiveTarget = 1;
                    break;
                case MissionType.Exploration:
                    CurrentObjective = "Visit 6 points of interest";
                    ObjectiveTarget = 6;
                    break;
                case MissionType.LocalCoop:
                    CurrentObjective = "Co-op: clear 2 districts together";
                    ObjectiveTarget = 2;
                    break;
            }
            EventBus.RaiseMissionUpdated(CurrentObjective);
            Debug.Log("[MissionManager] Started " + type);
        }

        ApocalypseZero.World.CityGenerator city;

        void Update()
        {
            if (GameManager.Instance == null) return;
            if (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen) return;
            if (ActiveMission == MissionType.Survival)
            {
                survivalTimer += Time.deltaTime;
                if (survivalTimer > 120f)
                {
                    survivalTimer = 0f;
                    survivalDay++;
                    GameManager.Instance.Day = survivalDay;
                    CurrentObjective = "Survive — Day " + survivalDay;
                    EventBus.RaiseMissionUpdated(CurrentObjective);
                }
            }
            if (ActiveMission == MissionType.Exploration)
            {
                // POI visit check: safehouse + district centers.
                if (city == null) city = FindAnyObjectByType<ApocalypseZero.World.CityGenerator>();
                var player = ApocalypseZero.Player.PlayerController.Instance;
                if (city != null && player != null)
                {
                    foreach (var d in city.Districts)
                    {
                        Vector3 c = new Vector3(d.center.x, 0f, d.center.y);
                        if (Vector3.Distance(player.transform.position, c) < 10f && !visitedPOIs.Contains(d.id))
                        {
                            visitedPOIs.Add(d.id);
                            ObjectiveProgress = visitedPOIs.Count;
                            EventBus.RaiseMissionUpdated("Explored " + ObjectiveProgress + "/" + ObjectiveTarget + ": " + d.displayName);
                            if (ObjectiveProgress >= ObjectiveTarget) Complete();
                        }
                    }
                }
            }
        }

        void OnDistrictCleared(string districtId)
        {
            if (ActiveMission == MissionType.Campaign || ActiveMission == MissionType.LocalCoop)
            {
                ObjectiveProgress++;
                EventBus.RaiseMissionUpdated("Districts cleared: " + ObjectiveProgress + "/" + ObjectiveTarget);
                if (ObjectiveProgress >= ObjectiveTarget) Complete();
            }
        }

        void OnPlayerDied()
        {
            if (ActiveMission == MissionType.Survival)
            {
                CurrentObjective = "You survived " + survivalDay + " day(s). Press Restart.";
                EventBus.RaiseMissionUpdated(CurrentObjective);
            }
        }

        void Complete()
        {
            IsComplete = true;
            CurrentObjective = "Mission complete!";
            EventBus.RaiseMissionUpdated(CurrentObjective);
            if (AchievementManager.Instance != null) AchievementManager.Instance.Unlock("mission_complete");
        }

        public void Restart() => StartMission(ActiveMission);
    }
}
