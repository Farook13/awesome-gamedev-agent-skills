using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Audio;
using ApocalypseZero.Core;
using ApocalypseZero.Player;

namespace ApocalypseZero.World
{
    /// <summary>Spawns loot pickups and lootable containers; handles drops from zombies.</summary>
    public class LootManager : MonoBehaviour
    {
        public static LootManager Instance { get; private set; }

        readonly List<string> lootTable = new List<string> { "scrap", "bandage", "9mm", "food", "scrap", "bandage" };

        void Awake()
        {
            Instance = this;
            var list = DataLoader.Load<ItemDataList>("items");
            if (list.items.Count > 0)
            {
                lootTable.Clear();
                foreach (var i in list.items) lootTable.Add(i.id);
            }
        }

        public void DropLoot(Vector3 position)
        {
            if (lootTable.Count == 0) return;
            string itemId = lootTable[Random.Range(0, lootTable.Count)];
            SpawnPickup(position, itemId, Random.Range(1, 4));
        }

        public void SpawnPickup(Vector3 position, string itemId, int count)
        {
            var go = new GameObject("Pickup_" + itemId);
            go.transform.position = position + Vector3.up * 0.5f;
            var pickup = go.AddComponent<LootPickup>();
            pickup.itemId = itemId;
            pickup.count = count;
            var mesh = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            mesh.transform.SetParent(go.transform, false);
            mesh.transform.localScale = Vector3.one * 0.3f;
            var mat = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Unlit/Color"));
            mat.color = Color.green;
            mesh.GetComponent<Renderer>().material = mat;
            var col = go.AddComponent<SphereCollider>();
            col.isTrigger = true;
            col.radius = 1.2f;
        }

        /// <summary>Nearest unlooted container to the player, or null. Used by the interact key.</summary>
        public LootableContainer FindNearbyContainer(Vector3 position, float range)
        {
            LootableContainer best = null;
            float bestDist = range;
            var containers = FindObjectsByType<LootableContainer>(FindObjectsSortMode.None);
            for (int i = 0; i < containers.Length; i++)
            {
                var c = containers[i];
                if (c == null || !c.CanLoot()) continue;
                float d = Vector3.Distance(position, c.transform.position);
                if (d < bestDist) { bestDist = d; best = c; }
            }
            return best;
        }
    }
}
