using UnityEngine;
using ApocalypseZero.Audio;
using ApocalypseZero.Core;
using ApocalypseZero.Player;

namespace ApocalypseZero.Vehicles
{
    /// <summary>
    /// Arcade drivable car: WASD/arrows + touch, run-over zombies, health,
    /// fuel-free (arcade) with damage from collisions. Enter/exit via F/USE.
    /// </summary>
    [RequireComponent(typeof(Rigidbody))]
    public class VehicleController : MonoBehaviour
    {
        [Header("Stats")]
        public float maxSpeed = 18f;
        public float acceleration = 10f;
        public float turnRate = 70f;
        public float health = 200f;
        public float CurrentHealth { get; private set; }
        public bool IsOccupied { get; private set; }
        public bool IsWrecked => CurrentHealth <= 0f;

        Rigidbody rb;
        PlayerController driver;
        float throttle;
        float steering;
        GameObject[] wheels = new GameObject[4];
        float wheelSpin;
        float enteredAt;

        void Awake()
        {
            rb = GetComponent<Rigidbody>();
            rb.mass = 1200f;
            rb.centerOfMass = new Vector3(0f, -0.3f, 0f);
            // Parked cars stay put until a player gets in (Enter() unfreezes).
            rb.isKinematic = true;
            CurrentHealth = health;
        }

        public void BuildCarMesh()
        {
            // Detailed car: body + cabin + 4 wheels + lights.
            var mat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            mat.color = new Color(0.6f, 0.15f, 0.15f);
            var body = GameObject.CreatePrimitive(PrimitiveType.Cube);
            body.transform.SetParent(transform, false);
            body.transform.localPosition = new Vector3(0f, 0.55f, 0f);
            body.transform.localScale = new Vector3(1.8f, 0.5f, 4.2f);
            body.GetComponent<Renderer>().material = mat;
            var cabin = GameObject.CreatePrimitive(PrimitiveType.Cube);
            cabin.transform.SetParent(transform, false);
            cabin.transform.localPosition = new Vector3(0f, 1.05f, -0.2f);
            cabin.transform.localScale = new Vector3(1.6f, 0.5f, 2f);
            var glass = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            glass.color = new Color(0.1f, 0.15f, 0.2f);
            cabin.GetComponent<Renderer>().material = glass;
            // Headlights.
            for (int i = -1; i <= 1; i += 2)
            {
                var light = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                light.transform.SetParent(transform, false);
                light.transform.localPosition = new Vector3(0.6f * i, 0.6f, 2.1f);
                light.transform.localScale = Vector3.one * 0.18f;
                var lm = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Unlit/Color"));
                lm.color = new Color(1f, 0.95f, 0.7f);
                light.GetComponent<Renderer>().material = lm;
            }
            // Wheels.
            Vector3[] positions = {
                new Vector3(-0.9f, 0.35f, 1.4f), new Vector3(0.9f, 0.35f, 1.4f),
                new Vector3(-0.9f, 0.35f, -1.4f), new Vector3(0.9f, 0.35f, -1.4f)
            };
            var wheelMat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            wheelMat.color = Color.black;
            for (int i = 0; i < 4; i++)
            {
                var wheel = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                wheel.transform.SetParent(transform, false);
                wheel.transform.localPosition = positions[i];
                wheel.transform.localRotation = Quaternion.Euler(0f, 0f, 90f);
                wheel.transform.localScale = new Vector3(0.7f, 0.3f, 0.7f);
                wheel.GetComponent<Renderer>().material = wheelMat;
                wheels[i] = wheel;
            }
            var col = gameObject.AddComponent<BoxCollider>();
            col.size = new Vector3(1.9f, 1.2f, 4.3f);
            col.center = new Vector3(0f, 0.6f, 0f);
        }

        void Update()
        {
            if (!IsOccupied || IsWrecked) return;
            if (GameManager.Instance != null && (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen)) return;

            if (driver != null && driver.playerIndex == 1)
            {
                // Local co-op player 2 drives with the arrow keys.
                throttle = 0f;
                steering = 0f;
                if (Input.GetKey(KeyCode.UpArrow)) throttle += 1f;
                if (Input.GetKey(KeyCode.DownArrow)) throttle -= 1f;
                if (Input.GetKey(KeyCode.LeftArrow)) steering -= 1f;
                if (Input.GetKey(KeyCode.RightArrow)) steering += 1f;
            }
            else
            {
                throttle = Input.GetAxis("Vertical");
                steering = Input.GetAxis("Horizontal");
                var touch = driver != null ? driver.GetComponent<TouchControls>() : null;
                if (touch != null && touch.MoveVector.sqrMagnitude > 0.05f)
                {
                    throttle = touch.MoveVector.y;
                    steering = touch.MoveVector.x;
                }
            }

            // The same key that entered the car must not instantly exit it.
            bool exitPressed = driver != null && driver.playerIndex == 1
                ? Input.GetKeyDown(KeyCode.Period)
                : Input.GetKeyDown(KeyCode.F);
            if (exitPressed && Time.time - enteredAt > 0.35f) Exit();
        }

        void FixedUpdate()
        {
            if (!IsOccupied || IsWrecked) return;
            float speed = rb.velocity.magnitude;
            // Engine force along forward.
            Vector3 forward = transform.forward;
            rb.AddForce(forward * throttle * acceleration * rb.mass * 0.5f * Time.fixedDeltaTime * 60f * 0.016f);
            // Steering scaled by speed.
            float steer = steering * turnRate * Mathf.Clamp01(speed / 5f) * Time.fixedDeltaTime;
            transform.Rotate(0f, steer * Mathf.Sign(Vector3.Dot(rb.velocity, forward) + 0.01f), 0f);
            // Drag + top speed clamp.
            rb.velocity *= (1f - 0.4f * Time.fixedDeltaTime);
            if (rb.velocity.magnitude > maxSpeed) rb.velocity = rb.velocity.normalized * maxSpeed;
            // Keep upright.
            Quaternion upright = Quaternion.Euler(0f, transform.eulerAngles.y, 0f);
            transform.rotation = Quaternion.Slerp(transform.rotation, upright, 5f * Time.fixedDeltaTime);
            // Wheel spin.
            wheelSpin += rb.velocity.magnitude * Time.fixedDeltaTime * 2f;
            foreach (var w in wheels) if (w != null) w.transform.Rotate(0f, 0f, wheelSpin * 0.1f);
        }

        void OnCollisionEnter(Collision collision)
        {
            // Run over zombies.
            var zombie = collision.collider.GetComponentInParent<ApocalypseZero.AI.ZombieAI>();
            if (zombie != null && rb.velocity.magnitude > 3f)
            {
                zombie.TakeDamage(60f + rb.velocity.magnitude * 4f);
                rb.velocity *= 0.85f;
                if (AudioManager.Instance != null) AudioManager.Instance.PlayZombieDeath();
            }
            // Collision damage.
            float impact = collision.impulse.magnitude;
            if (impact > 8f) TakeDamage(impact * 0.5f);
        }

        public void TakeDamage(float amount)
        {
            CurrentHealth = Mathf.Max(0f, CurrentHealth - amount);
            if (IsWrecked)
            {
                Debug.Log("[Vehicle] Wrecked!");
                if (driver != null) Exit();
            }
        }

        public void Enter(PlayerController player)
        {
            if (IsWrecked || IsOccupied) return;
            IsOccupied = true;
            driver = player;
            enteredAt = Time.time;
            player.EnterVehicle(this);
            rb.isKinematic = false;
            Debug.Log("[Vehicle] Entered");
        }

        public void Exit()
        {
            if (!IsOccupied) return;
            IsOccupied = false;
            if (driver != null) driver.ExitVehicle();
            driver = null;
            rb.velocity = Vector3.zero;
            rb.isKinematic = true;
            Debug.Log("[Vehicle] Exited");
        }
    }
}
