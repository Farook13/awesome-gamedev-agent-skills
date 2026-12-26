using UnityEngine;

namespace ApocalypseZero.Weapons
{
    /// <summary>ScriptableObject mirror of a weapons.json entry (optional authoring path).</summary>
    [CreateAssetMenu(menuName = "ApocalypseZero/WeaponData", fileName = "WeaponData")]
    public class WeaponData : ScriptableObject
    {
        public string id = "pistol";
        public string displayName = "Pistol";
        public string type = "hitscan";
        public float damage = 20f;
        public float range = 80f;
        public float fireRate = 4f;
        public int magazineSize = 12;
        public int reserveAmmo = 60;
        public float reloadTime = 1.2f;
        public float spread = 1f;
        public int pellets = 1;
        public float projectileSpeed = 40f;
        public float meleeArc = 100f;
        public string ammoType = "9mm";
        public int baseCost;
        public int maxUpgradeLevel = 5;

        public WeaponDataEntry ToEntry() => new WeaponDataEntry
        {
            id = id, displayName = displayName, type = type, damage = damage, range = range,
            fireRate = fireRate, magazineSize = magazineSize, reserveAmmo = reserveAmmo,
            reloadTime = reloadTime, spread = spread, pellets = pellets,
            projectileSpeed = projectileSpeed, meleeArc = meleeArc, ammoType = ammoType,
            baseCost = baseCost, maxUpgradeLevel = maxUpgradeLevel
        };
    }
}
