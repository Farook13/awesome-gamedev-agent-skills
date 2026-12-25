using UnityEngine;
using ApocalypseZero.AI;
using ApocalypseZero.Audio;

namespace ApocalypseZero.World
{
    /// <summary>
    /// Auto-turret: acquires the nearest living zombie from ZombieAI.Alive,
    /// rotates its barrel and fires on an interval. Also expires so a
    /// defended safehouse does not accumulate turrets forever.
    /// </summary>
    public class AutoTurret : MonoBehaviour
    {
        public float range = 20f;
        public float damage = 15f;
        public float fireInterval = 0.8f;
        public float lifetime = 240f;

        float timer;
        float age;
        GameObject barrel;

        public void BuildMesh()
        {
            var mat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            mat.color = new Color(0.3f, 0.3f, 0.35f);

            var baseMesh = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            baseMesh.transform.SetParent(transform, false);
            baseMesh.transform.localScale = new Vector3(0.6f, 0.8f, 0.6f);
            baseMesh.transform.localPosition = Vector3.up * 0.4f;
            baseMesh.GetComponent<Renderer>().material = mat;

            barrel = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            barrel.transform.SetParent(transform, false);
            barrel.transform.localPosition = new Vector3(0f, 1f, 0.3f);
            barrel.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            barrel.transform.localScale = new Vector3(0.08f, 0.8f, 0.08f);
            barrel.GetComponent<Renderer>().material = mat;
        }

        void Update()
        {
            age += Time.deltaTime;
            if (age > lifetime) { Destroy(gameObject); return; }

            timer -= Time.deltaTime;
            if (timer > 0f) return;

            ZombieAI nearest = null;
            float best = range;
            for (int i = 0; i < ZombieAI.Alive.Count; i++)
            {
                var z = ZombieAI.Alive[i];
                if (z == null || z.State == ZombieState.Dead) continue;
                float d = Vector3.Distance(transform.position, z.transform.position);
                if (d < best) { best = d; nearest = z; }
            }
            if (nearest == null) return;

            transform.LookAt(new Vector3(nearest.transform.position.x, transform.position.y, nearest.transform.position.z));
            timer = fireInterval;
            nearest.TakeDamage(damage);
            if (AudioManager.Instance != null) AudioManager.Instance.PlayGunshot("turret");
        }
    }
}
