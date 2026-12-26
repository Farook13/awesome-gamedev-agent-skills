using UnityEngine;
using ApocalypseZero.AI;

namespace ApocalypseZero.Weapons
{
    /// <summary>Simple pooled-friendly projectile with sphere-cast movement.</summary>
    public class Projectile : MonoBehaviour
    {
        public float damage = 20f;
        public float speed = 40f;
        public float life = 2f;
        public Transform owner;
        float age;

        void Update()
        {
            age += Time.deltaTime;
            if (age > life) { Destroy(gameObject); return; }
            Vector3 step = transform.forward * speed * Time.deltaTime;
            if (Physics.Raycast(transform.position, transform.forward, out var hit, step.magnitude))
            {
                if (owner != null && hit.collider.transform.root == owner.root)
                {
                    transform.position += step;      // ignore the shooter
                    return;
                }
                var zombie = hit.collider.GetComponentInParent<ZombieAI>();
                if (zombie != null) zombie.TakeDamage(damage);
                Destroy(gameObject);
                return;
            }
            transform.position += step;
        }
    }
}
