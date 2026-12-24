// Wild Frontier — Unity port: Game manager (20 levels, waves, lives, save via PlayerPrefs/JSON)
using UnityEngine; using System.Collections.Generic;
public class GameManager : MonoBehaviour {
  public int lives=3, coins, unlockedLevel=1;
  public static GameManager I;
  void Awake(){ I=this; DontDestroyOnLoad(gameObject); }
  public void StartLevel(int n){ /* load scene Level_n, spawn waves per config */ }
  public void LevelComplete(int reward){ coins+=reward; unlockedLevel=Mathf.Max(unlockedLevel,Mathf.Min(20,unlockedLevel+1)); Save(); }
  public void Save(){ PlayerPrefs.SetInt("coins",coins); PlayerPrefs.SetInt("unlocked",unlockedLevel); PlayerPrefs.Save(); }
}
