using System.Collections.Generic;
using UnityEngine;

namespace ApocalypseZero.Core
{
    /// <summary>Simple pooled spawner to avoid GC spikes on Android.</summary>
    public class ObjectPool : MonoBehaviour
    {
        readonly Dictionary<string, Queue<GameObject>> pools = new Dictionary<string, Queue<GameObject>>();
        readonly Dictionary<string, GameObject> prefabs = new Dictionary<string, GameObject>();

        public void RegisterPrefab(string key, GameObject prefab)
        {
            if (prefab == null) return;
            prefabs[key] = prefab;
            if (!pools.ContainsKey(key)) pools[key] = new Queue<GameObject>();
        }

        public GameObject Spawn(string key, Vector3 position, Quaternion rotation)
        {
            GameObject obj = null;
            if (pools.TryGetValue(key, out var q) && q.Count > 0) obj = q.Dequeue();
            if (obj == null)
            {
                if (!prefabs.TryGetValue(key, out var prefab))
                {
                    Debug.LogWarning("[ObjectPool] No prefab registered for '" + key + "'");
                    return null;
                }
                obj = Instantiate(prefab);
            }
            obj.transform.position = position;
            obj.transform.rotation = rotation;
            obj.SetActive(true);
            return obj;
        }

        public void Despawn(string key, GameObject obj)
        {
            if (obj == null) return;
            obj.SetActive(false);
            if (!pools.TryGetValue(key, out var q)) { q = new Queue<GameObject>(); pools[key] = q; }
            q.Enqueue(obj);
        }

        public void Prewarm(string key, int count)
        {
            if (!prefabs.TryGetValue(key, out var prefab)) return;
            if (!pools.TryGetValue(key, out var q)) { q = new Queue<GameObject>(); pools[key] = q; }
            for (int i = 0; i < count; i++)
            {
                var obj = Instantiate(prefab);
                obj.SetActive(false);
                q.Enqueue(obj);
            }
        }
    }
}
