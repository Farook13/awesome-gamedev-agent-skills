// Wild Frontier — Unity port: Modular zombie AI (wander/chase/attack/search)
// Attach to each zombie prefab. Types: Normal, Fast, Heavy, Armored, Exploding, Mutated, Boss.
using UnityEngine;
using UnityEngine.AI;
public class ZombieAI : MonoBehaviour {
  public enum ZType { Normal, Fast, Heavy, Armored, Exploding, Mutated, Boss }
  public ZType type; public float hp=60, speed=2.2f, damage=10, sightRange=22f;
  NavMeshAgent agent; Transform player; float attackCd;
  void Awake(){ agent=GetComponent<NavMeshAgent>(); player=GameObject.FindWithTag("Player").transform;
    switch(type){ case ZType.Fast: hp=40; speed=4.5f; break; case ZType.Heavy: hp=180; speed=1.6f; damage=25; break;
      case ZType.Armored: hp=150; break; case ZType.Exploding: hp=50; speed=3.2f; damage=40; break;
      case ZType.Mutated: hp=120; speed=3f; break; case ZType.Boss: hp=2500; speed=2.4f; damage=35; break; } }
  void Update(){
    float dist=Vector3.Distance(transform.position,player.position);
    if(dist<sightRange) agent.SetDestination(player.position); // chase
    else if(agent.remainingDistance<1f) agent.SetDestination(transform.position+Random.insideUnitSphere*10f); // wander/search
    attackCd-=Time.deltaTime;
    if(dist<1.8f&&attackCd<=0){ attackCd=1f; player.GetComponent<PlayerHealth>()?.TakeDamage(damage); }
  }
  public void TakeDamage(float d){ hp-=d; if(hp<=0) Die(); }
  void Die(){ if(type==ZType.Exploding) Explosion(); Destroy(gameObject); }
  void Explosion(){ /* spawn particle + AoE damage in full build */ }
}
