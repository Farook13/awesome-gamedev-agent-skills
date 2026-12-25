using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Audio;
using ApocalypseZero.Core;
using ApocalypseZero.AI;
using ApocalypseZero.Player;

namespace ApocalypseZero.Weapons
{
    /// <summary>
    /// Hitscan / melee / projectile weapon with magazine, reserve ammo,
    /// reload, spread, pellets and workshop upgrade levels.
    /// </summary>
    public class Weapon : MonoBehaviour
    {
        [Header("Current")]
        public WeaponDataEntry Data;
        public int UpgradeLevel;
        public int MagazineAmmo;

        // Reserve ammo lives in the inventory: shooting is only sustainable if
        // you loot or craft ammunition, which is what the ammo items are for.
        public int ReserveAmmo => AmmoInInventory;

        public int AmmoInInventory
        {
            get
            {
                var inv = PlayerInventory.Instance;
                if (inv == null || Data == null) return 0;
                if (string.IsNullOrEmpty(Data.ammoType) || Data.ammoType == "none") return 0;
                return inv.CountOf(Data.ammoType);
            }
        }
        public bool IsReloading { get; private set; }

        float nextFireTime;
        float reloadEndTime;
        Light muzzleLight;
        float muzzleUntil;
        Material impactMaterial;
        readonly Dictionary<string, WeaponDataEntry> defs = new Dictionary<string, WeaponDataEntry>();
        readonly Dictionary<string, int> magazines = new Dictionary<string, int>();

        void Awake()
        {
            LoadDefs();
            Equip("pistol");
        }

        void LoadDefs()
        {
            var list = DataLoader.Load<WeaponDataList>("weapons");
            foreach (var w in list.weapons) defs[w.id] = w;
            if (defs.Count == 0)
            {
                defs["pistol"] = new WeaponDataEntry { id = "pistol", displayName = "Pistol", type = "hitscan", damage = 22f, range = 90f, fireRate = 4f, magazineSize = 12, reserveAmmo = 72, reloadTime = 1.1f, spread = 1.2f, pellets = 1, ammoType = "9mm" };
                defs["shotgun"] = new WeaponDataEntry { id = "shotgun", displayName = "Shotgun", type = "hitscan", damage = 12f, range = 35f, fireRate = 1.2f, magazineSize = 6, reserveAmmo = 24, reloadTime = 2f, spread = 6f, pellets = 6, ammoType = "shells" };
                defs["bat"] = new WeaponDataEntry { id = "bat", displayName = "Baseball Bat", type = "melee", damage = 30f, range = 2.5f, fireRate = 1.5f, magazineSize = 0, reserveAmmo = 0, reloadTime = 0f, spread = 0f, pellets = 1, meleeArc = 120f };
            }
        }

        public void Equip(string weaponId)
        {
            if (!defs.TryGetValue(weaponId, out var d)) { Debug.LogWarning("[Weapon] Unknown weapon: " + weaponId); return; }
            // Remember the magazine of the weapon we are leaving so switching
            // back and forth is not a free reload.
            if (Data != null) magazines[Data.id] = MagazineAmmo;

            Data = d;
            MagazineAmmo = magazines.TryGetValue(d.id, out var stored) ? stored : d.magazineSize;
            IsReloading = false;
            Debug.Log("[Weapon] Equipped " + d.displayName);
        }

        public bool HasDefinition(string weaponId) => defs.ContainsKey(weaponId);

        public float EffectiveDamage
        {
            get
            {
                float dmg = Data != null ? Data.damage : 10f;
                dmg *= 1f + UpgradeLevel * 0.15f;
                if (PlayerStats.Instance != null) dmg *= 1f + PlayerStats.Instance.DamageBonus;
                return dmg;
            }
        }

        public void TryFire()
        {
            if (Data == null || IsReloading) return;
            if (Time.time < nextFireTime) return;
            if (Data.type != "melee" && MagazineAmmo <= 0)
            {
                if (ReserveAmmo > 0) Reload();
                else Notify("Out of " + Data.ammoType + " — loot or craft more");
                return;
            }
            nextFireTime = Time.time + 1f / Mathf.Max(0.1f, Data.fireRate);
            if (Data.type == "melee") MeleeAttack();
            else if (Data.type == "projectile") FireProjectile();
            else FireHitscan();
            if (Data.type != "melee") MagazineAmmo--;
            if (AudioManager.Instance != null) AudioManager.Instance.PlayGunshot(Data.id);
        }

        /// <summary>
        /// The camera this weapon aims through. In split-screen, Camera.main is
        /// only player 1, so always prefer the owner's own camera.
        /// </summary>
        Camera AimCamera
        {
            get
            {
                var tpc = GetComponentInParent<ApocalypseZero.Player.ThirdPersonCamera>();
                if (tpc != null && tpc.Cam != null) return tpc.Cam;
                return Camera.main;
            }
        }

        readonly RaycastHit[] hitBuffer = new RaycastHit[8];

        /// <summary>
        /// Nearest hit that is not the shooter's own body. A plain Raycast from
        /// the chest would hit the player's own CharacterController and the
        /// bullet would explode in the player's face.
        /// </summary>
        bool RaycastIgnoringSelf(Vector3 origin, Vector3 direction, float range, out RaycastHit best)
        {
            best = default;
            int count = Physics.RaycastNonAlloc(origin, direction, hitBuffer, range, ~0, QueryTriggerInteraction.Ignore);
            bool found = false;
            float nearest = float.MaxValue;
            for (int i = 0; i < count; i++)
            {
                var h = hitBuffer[i];
                if (h.collider == null) continue;
                if (h.collider.transform.root == transform.root) continue; // self / own vehicle
                if (h.distance < nearest) { nearest = h.distance; best = h; found = true; }
            }
            return found;
        }

        /// <summary>Ray origin: the character's chest, never the camera (no wall-shooting).</summary>
        Vector3 MuzzleOrigin(float forwardOffset)
        {
            return transform.position + Vector3.up * 1.4f + transform.forward * forwardOffset;
        }

        void FireHitscan()
        {
            var cam = AimCamera;
            Vector3 origin = MuzzleOrigin(0.4f);
            Vector3 forward = cam != null ? cam.transform.forward : transform.forward;
            for (int p = 0; p < Data.pellets; p++)
            {
                Vector3 dir = forward + new Vector3(Random.Range(-Data.spread, Data.spread), Random.Range(-Data.spread, Data.spread), 0f) * 0.01f;
                dir.Normalize();
                if (RaycastIgnoringSelf(origin, dir, Data.range, out var hit))
                {
                    var zombie = hit.collider.GetComponentInParent<ZombieAI>();
                    if (zombie != null) zombie.TakeDamage(EffectiveDamage);
                    else if (hit.collider.GetComponentInParent<PlayerHealth>() != null) { /* friendly fire off */ }
                    SpawnImpact(hit.point);
                }
            }
            MuzzleFlash();
        }

        void FireProjectile()
        {
            var cam = AimCamera;
            Vector3 origin = MuzzleOrigin(0.6f);
            Vector3 forward = cam != null ? cam.transform.forward : transform.forward;
            var go = new GameObject("Projectile");
            go.transform.position = origin + forward * 1f;
            go.transform.rotation = Quaternion.LookRotation(forward);
            var proj = go.AddComponent<Projectile>();
            proj.owner = transform;
            proj.damage = EffectiveDamage;
            proj.speed = Data.projectileSpeed;
            proj.life = Data.range / Data.projectileSpeed;
            var mesh = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            mesh.transform.SetParent(go.transform, false);
            mesh.transform.localScale = Vector3.one * 0.15f;
            var mat = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Unlit/Color"));
            mat.color = Color.yellow;
            mesh.GetComponent<Renderer>().material = mat;
            Destroy(go, proj.life + 0.5f);
        }

        void MeleeAttack()
        {
            Vector3 origin = transform.position + Vector3.up * 1.2f;
            Vector3 forward = transform.forward;
            for (int i = 0; i < ZombieAI.Alive.Count; i++)
            {
                var z = ZombieAI.Alive[i];
                if (z == null || z.State == ZombieState.Dead) continue;
                Vector3 to = z.transform.position - origin;
                float dist = to.magnitude;
                if (dist > Data.range) continue;
                float angle = Vector3.Angle(forward, to.normalized);
                if (angle <= Data.meleeArc * 0.5f) z.TakeDamage(EffectiveDamage);
            }
            if (AudioManager.Instance != null) AudioManager.Instance.PlayMelee();
        }

        public void Reload()
        {
            if (Data == null || IsReloading || Data.type == "melee") return;
            if (MagazineAmmo >= Data.magazineSize) return;
            if (ReserveAmmo <= 0) { Notify("No " + Data.ammoType + " left"); return; }
            IsReloading = true;
            reloadEndTime = Time.time + Data.reloadTime;
            StartCoroutine(ReloadRoutine());
        }

        System.Collections.IEnumerator ReloadRoutine()
        {
            yield return new WaitForSeconds(Data.reloadTime);
            int need = Data.magazineSize - MagazineAmmo;
            int take = Mathf.Min(need, AmmoInInventory);
            if (take > 0 && PlayerInventory.Instance != null)
                PlayerInventory.Instance.RemoveItem(Data.ammoType, take);
            MagazineAmmo += take;
            IsReloading = false;
        }

        public void AddAmmo(string ammoType, int count)
        {
            if (PlayerInventory.Instance != null && !string.IsNullOrEmpty(ammoType) && ammoType != "none")
                PlayerInventory.Instance.AddItem(ammoType, count);
        }

        static void Notify(string text)
        {
            if (ApocalypseZero.UI.UIManager.Instance != null && ApocalypseZero.UI.UIManager.Instance.HUD != null)
                ApocalypseZero.UI.UIManager.Instance.HUD.ShowMessage(text);
        }

        public bool Upgrade()
        {
            if (Data == null || UpgradeLevel >= Data.maxUpgradeLevel) return false;
            UpgradeLevel++;
            return true;
        }

        public int UpgradeCost => Data != null ? Data.baseCost + UpgradeLevel * 50 : 0;

        /// <summary>
        /// Reuses one point light instead of creating/destroying a Light per
        /// shot: creating a Light per bullet is a measurable Android hit.
        /// </summary>
        void MuzzleFlash()
        {
            if (muzzleLight == null)
            {
                var lightGo = new GameObject("MuzzleLight");
                lightGo.transform.SetParent(transform, false);
                lightGo.transform.localPosition = new Vector3(0f, 1.4f, 0.6f);
                muzzleLight = lightGo.AddComponent<Light>();
                muzzleLight.type = LightType.Point;
                muzzleLight.intensity = 2f;
                muzzleLight.range = 6f;
                muzzleLight.color = new Color(1f, 0.8f, 0.4f);
                muzzleLight.shadows = LightShadows.None;
            }
            muzzleLight.enabled = true;
            muzzleUntil = Time.time + 0.05f;
        }

        void Update()
        {
            if (muzzleLight != null && muzzleLight.enabled && Time.time > muzzleUntil)
                muzzleLight.enabled = false;
        }

        void SpawnImpact(Vector3 point)
        {
            if (impactMaterial == null)
            {
                impactMaterial = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Unlit/Color"));
                impactMaterial.color = new Color(1f, 0.6f, 0.2f);
            }
            var go = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            go.transform.position = point;
            go.transform.localScale = Vector3.one * 0.08f;
            go.GetComponent<Renderer>().material = impactMaterial;
            Destroy(go, 0.15f);
        }
    }
}
