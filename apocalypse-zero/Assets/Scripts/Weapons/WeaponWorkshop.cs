using UnityEngine;
using ApocalypseZero.Core;
using ApocalypseZero.Player;

namespace ApocalypseZero.Weapons
{
    /// <summary>
    /// Workbench: upgrade current weapon, craft ammo/meds. Placed in the world
    /// by CityGenerator; interact via PlayerController.TryInteract (F / USE).
    /// </summary>
    public class WeaponWorkshop : MonoBehaviour
    {
        [Header("Costs")]
        public int scrapPerUpgrade = 5;

        void Awake()
        {
            BuildBench();
        }

        void BuildBench()
        {
            var top = GameObject.CreatePrimitive(PrimitiveType.Cube);
            top.transform.SetParent(transform, false);
            top.transform.localPosition = new Vector3(0f, 0.9f, 0f);
            top.transform.localScale = new Vector3(2f, 0.15f, 1f);
            var mat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            mat.color = new Color(0.45f, 0.35f, 0.2f);
            top.GetComponent<Renderer>().material = mat;
            for (int i = -1; i <= 1; i += 2)
            {
                var leg = GameObject.CreatePrimitive(PrimitiveType.Cube);
                leg.transform.SetParent(transform, false);
                leg.transform.localPosition = new Vector3(0.8f * i, 0.45f, 0f);
                leg.transform.localScale = new Vector3(0.12f, 0.9f, 0.9f);
                leg.GetComponent<Renderer>().material = mat;
            }
            // Tool glow so players spot it.
            var glow = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            glow.transform.SetParent(transform, false);
            glow.transform.localPosition = new Vector3(0f, 1.3f, 0f);
            glow.transform.localScale = Vector3.one * 0.15f;
            var glowMat = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Unlit/Color"));
            glowMat.color = Color.cyan;
            glow.GetComponent<Renderer>().material = glowMat;
        }

        public bool TryUpgradeWeapon()
        {
            var weapon = PlayerController.Instance != null ? PlayerController.Instance.CurrentWeapon : null;
            var inv = PlayerInventory.Instance;
            if (weapon == null || inv == null) return false;
            if (!inv.Has("scrap", scrapPerUpgrade)) return false;
            if (!weapon.Upgrade()) return false;
            inv.RemoveItem("scrap", scrapPerUpgrade);
            Debug.Log("[Workshop] Weapon upgraded to level " + weapon.UpgradeLevel);
            return true;
        }
    }
}
