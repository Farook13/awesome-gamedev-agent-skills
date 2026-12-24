// Wild Frontier — Unity port: Weapon system (6 weapons, reload, switch, upgrades)
using UnityEngine;
public class WeaponSystem : MonoBehaviour {
  [System.Serializable] public class Weapon { public string name; public float damage, fireRate; public int magSize; public bool auto; public int price; }
  public Weapon[] weapons; public int current; int ammo; float lastShot; bool reloading;
  void Start(){ ammo=weapons[current].magSize; }
  void Update(){ if(Input.GetMouseButton(0)) TryShoot(); if(Input.GetKeyDown(KeyCode.R)) Reload(); if(Input.GetKeyDown(KeyCode.Q)) Switch((current+1)%weapons.Length); }
  void TryShoot(){ var w=weapons[current]; if(reloading||Time.time-lastShot<w.fireRate) return;
    if(ammo<=0){ Reload(); return; } lastShot=Time.time; ammo--;
    // Raycast hit + muzzle flash + recoil in full build
  }
  void Reload(){ reloading=true; Invoke(nameof(FinishReload),1.4f); }
  void FinishReload(){ ammo=weapons[current].magSize; reloading=false; }
  void Switch(int i){ current=i; ammo=weapons[i].magSize; }
}
