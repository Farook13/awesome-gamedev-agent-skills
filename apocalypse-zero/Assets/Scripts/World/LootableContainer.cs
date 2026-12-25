using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Audio;
using ApocalypseZero.Player;

namespace ApocalypseZero.World
{
    /// <summary>
    /// Lootable container: grants 1-3 random items from the item table, then
    /// respawns its loot after a cooldown so districts stay worth revisiting.
    /// </summary>
    public class LootableContainer : MonoBehaviour
    {
        public float respawnSeconds = 120f;
        public float interactRange = 2.5f;

        float lootedAt = -1000f;
        bool looted;
        bool built;
        readonly List<string> lootIds = new List<string>();

        void Awake() { BuildMesh(); }

        void BuildMesh()
        {
            if (built) return;
            built = true;
            var box = GameObject.CreatePrimitive(PrimitiveType.Cube);
            box.transform.SetParent(transform, false);
            box.transform.localPosition = Vector3.up * 0.5f;
            box.transform.localScale = new Vector3(1.2f, 1f, 0.8f);
            var mat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            mat.color = new Color(0.5f, 0.4f, 0.2f);
            box.GetComponent<Renderer>().material = mat;
        }

        void Update()
        {
            if (looted && Time.time - lootedAt > respawnSeconds) looted = false;
        }

        public bool CanLoot() => !looted;

        public void Loot()
        {
            if (looted) return;
            var inv = PlayerInventory.Instance;
            if (inv == null) return;

            if (lootIds.Count == 0)
            {
                var defs = inv.Defs;
                foreach (var id in defs.Keys) lootIds.Add(id);
            }
            if (lootIds.Count == 0) return;

            looted = true;
            lootedAt = Time.time;
            int n = Random.Range(1, 4);
            for (int i = 0; i < n; i++)
                inv.AddItem(lootIds[Random.Range(0, lootIds.Count)], Random.Range(1, 4));
            if (AudioManager.Instance != null) AudioManager.Instance.PlayPickup();
        }
    }
}
