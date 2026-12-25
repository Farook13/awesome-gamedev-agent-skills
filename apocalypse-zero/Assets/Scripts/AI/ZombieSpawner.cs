using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Player;
using ApocalypseZero.Core;

namespace ApocalypseZero.AI
{
    /// <summary>
    /// District-aware zombie spawning with pooling and a global alive cap
    /// tuned for Android. Threat level scales count + type mix.
    /// </summary>
    public class ZombieSpawner : MonoBehaviour
    {
        [Header("Limits")]
        public int maxAlive = 40;
        public float spawnInterval = 1.5f;
        public float spawnRadius = 60f;

        readonly List<ZombieDataEntry> types = new List<ZombieDataEntry>();
        readonly List<GameObject> alive = new List<GameObject>();
        ObjectPool pool;
        float timer;

        void Awake()
        {
            var list = DataLoader.Load<ZombieDataList>("zombies");
            types.AddRange(list.zombies);
            if (types.Count == 0)
            {
                types.Add(new ZombieDataEntry { id = "walker", displayName = "Walker", health = 50f, speed = 2.5f, damage = 8f, attackRange = 2f, sightRange = 25f, hearingRange = 12f, attackCooldown = 1.2f, xpReward = 10, scale = 1f, tint = "#6a7a5a" });
                types.Add(new ZombieDataEntry { id = "runner", displayName = "Runner", health = 35f, speed = 5.5f, damage = 12f, attackRange = 2f, sightRange = 35f, hearingRange = 18f, attackCooldown = 0.9f, xpReward = 20, scale = 0.95f, tint = "#8a7a4a" });
                types.Add(new ZombieDataEntry { id = "brute", displayName = "Brute", health = 180f, speed = 2f, damage = 25f, attackRange = 2.5f, sightRange = 20f, hearingRange = 10f, attackCooldown = 1.8f, xpReward = 50, scale = 1.4f, tint = "#5a4a6a" });
            }
            pool = FindObjectOfType<ObjectPool>();
            if (pool == null) pool = new GameObject("ObjectPool").AddComponent<ObjectPool>();
        }

        public void BuildZombiePrefabs()
        {
            // Build one prefab per type from a base zombie GameObject.
            foreach (var t in types)
            {
                var go = new GameObject("Zombie_" + t.id);
                go.AddComponent<CharacterController>();
                go.AddComponent<UnityEngine.AI.NavMeshAgent>();
                var ai = go.AddComponent<ZombieAI>();
                ai.Data = t;
                go.SetActive(false);
                pool.RegisterPrefab("zombie_" + t.id, go);
            }
            pool.Prewarm("zombie_walker", 10);
        }

        void Update()
        {
            if (GameManager.Instance != null && (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen)) return;
            timer -= Time.deltaTime;
            if (timer <= 0f)
            {
                timer = spawnInterval;
                if (alive.Count < maxAlive) SpawnOne();
            }
            // Clean dead refs.
            for (int i = alive.Count - 1; i >= 0; i--)
                if (alive[i] == null) alive.RemoveAt(i);
        }

        void SpawnOne()
        {
            if (types.Count == 0) return;
            // Threat scales with day + survival time.
            int threat = 1;
            if (GameManager.Instance != null) threat = 1 + GameManager.Instance.Day / 2;
            var type = PickType(threat);
            Vector3 center = PlayerController.Instance != null ? PlayerController.Instance.transform.position : Vector3.zero;
            Vector3 pos = center + new Vector3(Random.Range(-spawnRadius, spawnRadius), 2f, Random.Range(-spawnRadius, spawnRadius));
            // Keep zombies off the player's exact position.
            if (Vector3.Distance(pos, center) < 12f) pos += (pos - center).normalized * 12f;
            var go = pool.Spawn("zombie_" + type.id, pos, Quaternion.identity);
            if (go == null) return;
            var ai = go.GetComponent<ZombieAI>();
            if (ai != null) { ai.ApplyData(type); ai.ReviveForPool(); }
            alive.Add(go);
        }

        ZombieDataEntry PickType(int threat)
        {
            // Higher threat -> more runners/brutes.
            float roll = Random.value;
            if (threat >= 3 && roll < 0.15f) return types[types.Count - 1]; // brute
            if (threat >= 2 && roll < 0.4f && types.Count > 1) return types[1]; // runner
            return types[0];
        }

        public void DespawnZombie(GameObject go)
        {
            alive.Remove(go);
            var ai = go.GetComponent<ZombieAI>();
            string key = "zombie_" + (ai != null && ai.Data != null ? ai.Data.id : "walker");
            pool.Despawn(key, go);
        }

        public int AliveCount => alive.Count;
    }
}
