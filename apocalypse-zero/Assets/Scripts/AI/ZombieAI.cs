using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.World;
using ApocalypseZero.Audio;
using UnityEngine.AI;
using ApocalypseZero.Core;
using ApocalypseZero.Player;

namespace ApocalypseZero.AI
{
    public enum ZombieState { Idle, Patrol, Chase, Attack, Search, Dead }

    /// <summary>
    /// Zombie agent: perceive (sight/hearing) -> decide (FSM) -> path/steer -> animate.
    /// Uses NavMeshAgent when a NavMesh exists, otherwise direct steering with
    /// separation so the game still works before NavMesh baking.
    /// </summary>
    [RequireComponent(typeof(NavMeshAgent))]
    [RequireComponent(typeof(CharacterController))]
    public class ZombieAI : MonoBehaviour
    {
        /// <summary>
        /// Registry of living zombies. Systems that need "all zombies" (traps,
        /// turrets, separation steering, spawner caps) read this instead of
        /// FindObjectsOfType, which allocates and costs O(n) per call per frame.
        /// </summary>
        public static readonly List<ZombieAI> Alive = new List<ZombieAI>();

        [Header("Type")]
        public ZombieDataEntry Data;
        public ZombieState State { get; private set; } = ZombieState.Idle;

        [Header("Perception")]
        public float sightRange = 25f;
        public float hearingRange = 12f;
        public float fovDegrees = 120f;

        [Header("Combat")]
        public float health = 50f;
        public float damage = 10f;
        public float attackRange = 2f;
        public float attackCooldown = 1.2f;
        public int xpReward = 10;

        Transform target;
        NavMeshAgent agent;
        CharacterController cc;
        Vector3 lastKnownPosition;
        float lastSeenTime = -100f;
        float attackTimer;
        float repathTimer;
        float wanderTimer;
        Vector3 wanderTarget;
        GameObject body;
        float walkPhase;
        float separationRadius = 1.2f;
        ZombieSpawner spawner;
        bool registered;
        const float Gravity = -20f;
        float verticalVelocity;

        // Shared across every zombie: per-instance materials would cost a
        // material each (2 per zombie x up to 40 alive) for no visual gain.
        static Material sharedBodyMat;
        static Material sharedEyeMat;
        MaterialPropertyBlock tintBlock;

        void Awake()
        {
            agent = GetComponent<NavMeshAgent>();
            cc = GetComponent<CharacterController>();
            // No baked NavMesh / no agent component is a supported configuration:
            // MoveToward falls back to steering, so never assume either exists.
            if (agent != null) agent.enabled = false;
            BuildBody();
        }

        void OnEnable()
        {
            if (!registered) { Alive.Add(this); registered = true; }
            State = ZombieState.Idle;
        }

        void OnDisable()
        {
            if (registered) { Alive.Remove(this); registered = false; }
        }

        void Start()
        {
            if (Data != null) ApplyData(Data);
            spawner = GetComponentInParent<ZombieSpawner>();
            if (spawner == null) spawner = Object.FindAnyObjectByType<ZombieSpawner>();
            AcquireTarget();
            wanderTarget = transform.position;
        }

        /// <summary>Player 1 is the target; refresh lazily so respawns/co-op work.</summary>
        void AcquireTarget()
        {
            if (target != null) return;
            var player = PlayerController.Instance;
            if (player != null) target = player.transform;
        }

        public void ApplyData(ZombieDataEntry d)
        {
            Data = d;
            health = d.health;
            damage = d.damage;
            sightRange = d.sightRange;
            hearingRange = d.hearingRange;
            attackRange = d.attackRange;
            attackCooldown = d.attackCooldown;
            xpReward = d.xpReward;
            transform.localScale = Vector3.one * d.scale;
            if (body != null)
            {
                var rend = body.GetComponentInChildren<Renderer>();
                if (rend != null && ColorUtility.TryParseHtmlString(d.tint, out var c))
                {
                    // Per-zombie tint without instantiating a material per zombie.
                    if (tintBlock == null) tintBlock = new MaterialPropertyBlock();
                    tintBlock.SetColor("_BaseColor", c);   // URP Lit
                    tintBlock.SetColor("_Color", c);       // Standard fallback
                    rend.SetPropertyBlock(tintBlock);
                }
            }
        }

        void BuildBody()
        {
            body = new GameObject("Body");
            body.transform.SetParent(transform, false);
            if (sharedBodyMat == null)
            {
                sharedBodyMat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
                sharedBodyMat.color = new Color(0.4f, 0.5f, 0.35f);
                sharedEyeMat = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Unlit/Color"));
                sharedEyeMat.color = Color.red;
            }
            var mat = sharedBodyMat;
            var torso = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            torso.transform.SetParent(body.transform, false);
            torso.transform.localPosition = new Vector3(0f, 1.0f, 0f);
            torso.transform.localScale = new Vector3(0.6f, 1f, 0.4f);
            torso.GetComponent<Renderer>().material = mat;
            var head = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            head.transform.SetParent(body.transform, false);
            head.transform.localPosition = new Vector3(0f, 1.65f, 0f);
            head.transform.localScale = new Vector3(0.34f, 0.38f, 0.34f);
            var eyeMat = sharedEyeMat;
            // Glowing eyes: two small unlit spheres.
            for (int i = -1; i <= 1; i += 2)
            {
                var eye = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                eye.transform.SetParent(body.transform, false);
                eye.transform.localPosition = new Vector3(0.08f * i, 1.68f, 0.16f);
                eye.transform.localScale = new Vector3(0.05f, 0.05f, 0.05f);
                eye.GetComponent<Renderer>().material = eyeMat;
            }
            // Arms reaching forward (classic zombie silhouette).
            for (int i = -1; i <= 1; i += 2)
            {
                var arm = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                arm.transform.SetParent(body.transform, false);
                arm.transform.localPosition = new Vector3(0.35f * i, 1.25f, 0.35f);
                arm.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                arm.transform.localScale = new Vector3(0.09f, 0.6f, 0.09f);
                arm.GetComponent<Renderer>().material = mat;
            }
        }

        void Update()
        {
            if (State == ZombieState.Dead) return;
            if (GameManager.Instance != null && (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen)) return;
            AcquireTarget();
            Perceive();
            Decide();
            Act();
            Animate();
        }

        void Perceive()
        {
            if (target == null) return;
            Vector3 toTarget = target.position - transform.position;
            float dist = toTarget.magnitude;
            bool inSight = dist < sightRange;
            if (inSight)
            {
                Vector3 forward = transform.forward;
                float angle = Vector3.Angle(forward, toTarget.normalized);
                if (angle > fovDegrees * 0.5f && dist > 3f) inSight = false;
                // Line of sight (cheap raycast, staggered by frame is overkill here).
                if (inSight && Physics.Raycast(transform.position + Vector3.up * 1.5f, toTarget.normalized, out var hit, dist))
                {
                    if (hit.collider != null && hit.collider.transform != target && !hit.collider.isTrigger)
                        inSight = false;
                }
            }
            bool inHearing = dist < hearingRange;
            if (inSight || inHearing)
            {
                lastKnownPosition = target.position;
                lastSeenTime = Time.time;
            }
        }

        void Decide()
        {
            float dist = target != null ? Vector3.Distance(transform.position, target.position) : 999f;
            bool hasTarget = (Time.time - lastSeenTime) < 4f;
            switch (State)
            {
                case ZombieState.Idle:
                    if (hasTarget) State = ZombieState.Chase;
                    else if (wanderTimer <= 0f) { State = ZombieState.Patrol; wanderTimer = 6f; }
                    break;
                case ZombieState.Patrol:
                    wanderTimer -= Time.deltaTime;
                    if (hasTarget) State = ZombieState.Chase;
                    else if (wanderTimer <= 0f) State = ZombieState.Idle;
                    break;
                case ZombieState.Chase:
                    if (dist < attackRange) State = ZombieState.Attack;
                    else if (!hasTarget) State = ZombieState.Search;
                    break;
                case ZombieState.Attack:
                    if (dist > attackRange * 1.5f) State = hasTarget ? ZombieState.Chase : ZombieState.Search;
                    break;
                case ZombieState.Search:
                    if (hasTarget) State = ZombieState.Chase;
                    else if (Vector3.Distance(transform.position, lastKnownPosition) < 2f) State = ZombieState.Patrol;
                    break;
            }
        }

        void Act()
        {
            attackTimer -= Time.deltaTime;
            repathTimer -= Time.deltaTime;
            Vector3 dest = transform.position;
            bool hasDest = false;
            switch (State)
            {
                case ZombieState.Idle: break;
                case ZombieState.Patrol:
                    if (Vector3.Distance(transform.position, wanderTarget) < 2f || wanderTimer <= 0f)
                        wanderTarget = transform.position + new Vector3(Random.Range(-15f, 15f), 0f, Random.Range(-15f, 15f));
                    dest = wanderTarget; hasDest = true; break;
                case ZombieState.Chase:
                    dest = lastKnownPosition; hasDest = true; break;
                case ZombieState.Search:
                    dest = lastKnownPosition; hasDest = true; break;
                case ZombieState.Attack:
                    FaceTarget();
                    if (attackTimer <= 0f && target != null)
                    {
                        attackTimer = attackCooldown;
                        var ph = target.GetComponent<PlayerHealth>();
                        if (ph != null) ph.TakeDamage(damage, Data != null ? Data.id : "zombie");
                        if (AudioManager.Instance != null) AudioManager.Instance.PlayZombieAttack();
                    }
                    break;
            }
            if (hasDest) MoveToward(dest);
        }

        void MoveToward(Vector3 dest)
        {
            Vector3 toDest = dest - transform.position;
            toDest.y = 0f;
            float dist = toDest.magnitude;
            if (dist < 0.5f) return;
            float speed = Data != null ? Data.speed : 3f;
            if (State == ZombieState.Attack) speed *= 0.3f;

            // Prefer NavMesh when available.
            if (agent != null && agent.isOnNavMesh && agent.enabled)
            {
                if (repathTimer <= 0f)
                {
                    agent.SetDestination(dest);
                    repathTimer = 0.5f;
                }
                agent.speed = speed;
                return;
            }

            // Fallback steering: seek + separation + simple obstacle slide.
            Vector3 desired = toDest.normalized * speed;
            Vector3 separation = Vector3.zero;
            for (int i = 0; i < Alive.Count; i++)
            {
                var other = Alive[i];
                if (other == null || other == this || other.State == ZombieState.Dead) continue;
                Vector3 away = transform.position - other.transform.position;
                float d = away.magnitude;
                if (d > 0.01f && d < separationRadius) separation += away.normalized * (1f - d / separationRadius) * speed;
            }
            Vector3 move = desired + separation;
            // Face movement direction.
            if (move.sqrMagnitude > 0.01f)
            {
                Quaternion look = Quaternion.LookRotation(move.normalized);
                transform.rotation = Quaternion.Slerp(transform.rotation, look, 8f * Time.deltaTime);
            }
            if (cc != null)
            {
                // Zombies spawn above ground and CharacterController has no
                // built-in gravity, so apply it here or they would hover.
                if (cc.isGrounded && verticalVelocity < 0f) verticalVelocity = -2f;
                verticalVelocity += Gravity * Time.deltaTime;
                Vector3 velocity = move + Vector3.up * verticalVelocity;
                cc.Move(velocity * Time.deltaTime);
                // Stuck detection: if barely moved, nudge sideways.
                if (dist > 1f && new Vector3(cc.velocity.x, 0f, cc.velocity.z).magnitude < 0.2f)
                    cc.Move(transform.right * Time.deltaTime * 1.5f);
            }
            else
            {
                transform.position += move * Time.deltaTime;
            }
        }

        void FaceTarget()
        {
            if (target == null) return;
            Vector3 dir = target.position - transform.position;
            dir.y = 0f;
            if (dir.sqrMagnitude > 0.01f)
                transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), 10f * Time.deltaTime);
        }

        void Animate()
        {
            // Procedural shambling: bob + sway + arm reach pulse.
            float speed = Data != null ? Data.speed : 3f;
            walkPhase += Time.deltaTime * speed * 1.6f;
            if (body != null)
            {
                body.transform.localPosition = new Vector3(Mathf.Sin(walkPhase) * 0.05f, Mathf.Abs(Mathf.Sin(walkPhase)) * 0.05f, 0f);
                body.transform.localRotation = Quaternion.Euler(8f + Mathf.Sin(walkPhase) * 4f, Mathf.Sin(walkPhase * 0.5f) * 8f, Mathf.Sin(walkPhase) * 6f);
            }
        }

        public void TakeDamage(float amount)
        {
            if (State == ZombieState.Dead) return;
            health -= amount;
            // Getting shot alerts the zombie.
            if (target != null) { lastKnownPosition = target.position; lastSeenTime = Time.time; if (State == ZombieState.Idle || State == ZombieState.Patrol) State = ZombieState.Chase; }
            if (health <= 0f) Die();
        }

        void Die()
        {
            State = ZombieState.Dead;
            if (registered) { Alive.Remove(this); registered = false; }
            if (GameManager.Instance != null) GameManager.Instance.RegisterKill();
            EventBus.RaiseZombieKilled();
            if (PlayerStats.Instance != null) PlayerStats.Instance.AddXP(xpReward);
            if (AchievementManager.Instance != null) AchievementManager.Instance.OnZombieKilled();
            if (AudioManager.Instance != null) AudioManager.Instance.PlayZombieDeath();
            // Drop loot chance.
            if (Random.value < 0.35f && LootManager.Instance != null) LootManager.Instance.DropLoot(transform.position);
            StartCoroutine(DeathRoutine());
        }

        IEnumerator DeathRoutine()
        {
            // Fall over, then return to pool / destroy.
            float t = 0f;
            Quaternion start = body.transform.localRotation;
            while (t < 0.4f)
            {
                t += Time.deltaTime;
                body.transform.localRotation = Quaternion.Slerp(start, Quaternion.Euler(90f, 0f, 0f), t / 0.4f);
                yield return null;
            }
            yield return new WaitForSeconds(2f);
            if (spawner != null) spawner.DespawnZombie(gameObject);
            else Destroy(gameObject);
        }

        public void ReviveForPool()
        {
            if (!registered) { Alive.Add(this); registered = true; }
            verticalVelocity = 0f;
            health = Data != null ? Data.health : 50f;
            State = ZombieState.Idle;
            lastSeenTime = -100f;
            if (body != null) body.transform.localRotation = Quaternion.identity;
        }
    }
}
