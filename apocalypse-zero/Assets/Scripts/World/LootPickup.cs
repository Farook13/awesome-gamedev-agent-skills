using UnityEngine;
using ApocalypseZero.Audio;
using ApocalypseZero.Player;

namespace ApocalypseZero.World
{
    /// <summary>A world item pickup: rotates, bobs, and is collected on proximity.</summary>
    public class LootPickup : MonoBehaviour
    {
        public string itemId = "scrap";
        public int count = 1;
        public float spinSpeed = 90f;
        public float pickupRadius = 1.5f;
        public float lifetime = 120f;

        float age;
        float bobPhase;

        void Update()
        {
            age += Time.deltaTime;
            if (age > lifetime) { Destroy(gameObject); return; }

            transform.Rotate(Vector3.up, spinSpeed * Time.deltaTime, Space.World);
            bobPhase += Time.deltaTime * 2f;
            transform.position += Vector3.up * (Mathf.Sin(bobPhase) * 0.002f);

            var player = PlayerController.Instance;
            if (player == null) return;
            if (Vector3.Distance(player.transform.position, transform.position) < pickupRadius)
                Collect();
        }

        public void Collect()
        {
            if (PlayerInventory.Instance != null && PlayerInventory.Instance.AddItem(itemId, count))
            {
                if (AudioManager.Instance != null) AudioManager.Instance.PlayPickup();
                Destroy(gameObject);
            }
        }
    }
}
