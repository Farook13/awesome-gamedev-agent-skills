using UnityEngine;
using ApocalypseZero.AI;

namespace ApocalypseZero.World
{
    /// <summary>
    /// Damages zombies standing on it. Reads ZombieAI.Alive instead of
    /// FindObjectsOfType so the scan allocates nothing per frame.
    /// </summary>
    public class SpikeTrap : MonoBehaviour
    {
        public float damagePerSecond = 15f;
        public float radius = 1.8f;
        public float lifetime = 300f;

        float age;

        void Update()
        {
            age += Time.deltaTime;
            if (age > lifetime) { Destroy(gameObject); return; }

            for (int i = ZombieAI.Alive.Count - 1; i >= 0; i--)
            {
                var z = ZombieAI.Alive[i];
                if (z == null) continue;
                if (Vector3.Distance(transform.position, z.transform.position) < radius)
                    z.TakeDamage(damagePerSecond * Time.deltaTime);
            }
        }
    }
}
