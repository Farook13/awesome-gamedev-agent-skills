using UnityEngine;
using ApocalypseZero.UI;
using ApocalypseZero.Vehicles;
using ApocalypseZero.World;
using ApocalypseZero.Core;
using ApocalypseZero.Weapons;

namespace ApocalypseZero.Player
{
    /// <summary>
    /// Third-person character controller: keyboard/mouse + touch joystick,
    /// sprint, jump, crouch, enter/exit vehicles, fire weapons.
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public class PlayerController : MonoBehaviour
    {
        public static PlayerController Instance { get; private set; }

        [Header("Local multiplayer")]
        [Tooltip("0 = player 1 (WASD/mouse/touch), 1 = player 2 (local co-op, arrow keys).")]
        public int playerIndex;

        [Header("Movement")]
        public float walkSpeed = 5f;
        public float sprintSpeed = 8.5f;
        public float crouchSpeed = 2.5f;
        public float jumpForce = 5.5f;
        public float gravity = -18f;
        public float turnSpeed = 12f;

        [Header("State")]
        public bool IsSprinting;
        public bool IsCrouching;
        public bool IsGrounded;
        public bool IsInVehicle;
        public VehicleController CurrentVehicle;

        CharacterController cc;
        ThirdPersonCamera cam;
        TouchControls touch;
        Weapon weapon;
        float verticalVelocity;
        float speedBonus = 1f;

        void Awake()
        {
            Instance = this;
            cc = GetComponent<CharacterController>();
            cam = GetComponent<ThirdPersonCamera>();
            touch = GetComponent<TouchControls>();
            weapon = GetComponent<Weapon>();
            if (weapon == null) weapon = gameObject.AddComponent<Weapon>();
            BuildBody();
        }

        void BuildBody()
        {
            // Procedural humanoid body (capsule torso + head + limbs) with
            // simple procedural walk animation driven in Update.
            var body = new GameObject("Body");
            body.transform.SetParent(transform, false);
            var mat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            mat.color = new Color(0.25f, 0.35f, 0.55f);
            var torso = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            torso.transform.SetParent(body.transform, false);
            torso.transform.localPosition = new Vector3(0f, 1.05f, 0f);
            torso.transform.localScale = new Vector3(0.55f, 0.9f, 0.35f);
            torso.GetComponent<Renderer>().material = mat;
            var head = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            head.transform.SetParent(body.transform, false);
            head.transform.localPosition = new Vector3(0f, 1.72f, 0f);
            head.transform.localScale = new Vector3(0.32f, 0.36f, 0.32f);
            var skin = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            skin.color = new Color(0.85f, 0.65f, 0.5f);
            head.GetComponent<Renderer>().material = skin;
            // Backpack + vest details so the silhouette reads as a survivor.
            var pack = GameObject.CreatePrimitive(PrimitiveType.Cube);
            pack.transform.SetParent(body.transform, false);
            pack.transform.localPosition = new Vector3(0f, 1.15f, -0.28f);
            pack.transform.localScale = new Vector3(0.4f, 0.5f, 0.18f);
            var packMat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            packMat.color = new Color(0.3f, 0.28f, 0.2f);
            pack.GetComponent<Renderer>().material = packMat;
            // Gun held in front.
            var gun = new GameObject("GunMount");
            gun.transform.SetParent(body.transform, false);
            gun.transform.localPosition = new Vector3(0.25f, 1.25f, 0.45f);
            gun.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            var barrel = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            barrel.transform.SetParent(gun.transform, false);
            barrel.transform.localScale = new Vector3(0.06f, 0.5f, 0.06f);
            var gunMat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
            gunMat.color = Color.black;
            barrel.GetComponent<Renderer>().material = gunMat;
            body.name = "Body";
            this.body = body;
        }

        GameObject body;
        float walkPhase;
        float standHeight = 1.8f;

        void Update()
        {
            if (GameManager.Instance != null && (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen)) return;
            if (IsInVehicle) return;

            Vector2 moveInput = GetMoveInput();
            bool sprint = GetSprintInput();
            IsSprinting = sprint && moveInput.sqrMagnitude > 0.1f;
            IsCrouching = GetCrouchInput();
            ApplyStance();

            float speed = IsCrouching ? crouchSpeed : (IsSprinting ? sprintSpeed : walkSpeed);
            speed *= speedBonus;

            Vector3 move = Vector3.zero;
            if (moveInput.sqrMagnitude > 0.01f)
            {
                float camYaw = cam != null ? cam.yaw : transform.eulerAngles.y;
                Quaternion camRot = Quaternion.Euler(0f, camYaw, 0f);
                move = camRot * new Vector3(moveInput.x, 0f, moveInput.y);
                Quaternion targetRot = Quaternion.LookRotation(move);
                transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, turnSpeed * Time.deltaTime);
            }

            IsGrounded = cc.isGrounded;
            if (IsGrounded)
            {
                verticalVelocity = -2f;
                if (GetJumpInput()) verticalVelocity = jumpForce;
            }
            verticalVelocity += gravity * Time.deltaTime;

            Vector3 velocity = move * speed + Vector3.up * verticalVelocity;
            cc.Move(velocity * Time.deltaTime);

            // Procedural walk bob + lean.
            float planarSpeed = new Vector2(velocity.x, velocity.z).magnitude;
            walkPhase += planarSpeed * Time.deltaTime * 2.2f;
            if (body != null)
            {
                body.transform.localPosition = new Vector3(0f, Mathf.Abs(Mathf.Sin(walkPhase)) * 0.06f, 0f);
                body.transform.localRotation = Quaternion.Euler(Mathf.Sin(walkPhase) * 4f, 0f, 0f);
            }

            if (playerIndex == 0) HandleWeaponSwitch();
            if (weapon != null && GetFireInput()) weapon.TryFire();
            if (GetReloadInput()) weapon.Reload();
            if (GetInteractInput()) TryInteract();
        }

        static readonly string[] WeaponSlots = { "pistol", "bat", "shotgun", "rifle", "crossbow" };

        /// <summary>Keys 1-5 switch weapons; each keeps its own magazine.</summary>
        void HandleWeaponSwitch()
        {
            if (weapon == null) return;
            for (int i = 0; i < WeaponSlots.Length; i++)
            {
                if (!Input.GetKeyDown(KeyCode.Alpha1 + i)) continue;
                string id = WeaponSlots[i];
                if (weapon.Data != null && weapon.Data.id == id) return;
                weapon.Equip(id);
                if (UIManager.Instance != null && UIManager.Instance.HUD != null)
                    UIManager.Instance.HUD.ShowMessage("Equipped " + weapon.Data.displayName);
                return;
            }
        }

        /// <summary>Crouching lowers the capsule so the player fits through gaps.</summary>
        void ApplyStance()
        {
            float targetHeight = IsCrouching ? 1.1f : standHeight;
            if (Mathf.Abs(cc.height - targetHeight) > 0.01f)
            {
                cc.height = Mathf.MoveTowards(cc.height, targetHeight, 4f * Time.deltaTime);
                cc.center = new Vector3(0f, cc.height * 0.5f, 0f);
            }
        }

        // ---------- input (per-player so local co-op does not share keys) ----------
        Vector2 GetMoveInput()
        {
            if (playerIndex == 1)
            {
                Vector2 keys = Vector2.zero;
                if (Input.GetKey(KeyCode.LeftArrow)) keys.x -= 1f;
                if (Input.GetKey(KeyCode.RightArrow)) keys.x += 1f;
                if (Input.GetKey(KeyCode.DownArrow)) keys.y -= 1f;
                if (Input.GetKey(KeyCode.UpArrow)) keys.y += 1f;
                return keys.sqrMagnitude > 1f ? keys.normalized : keys;
            }
            Vector2 v = new Vector2(Input.GetAxisRaw("Horizontal"), Input.GetAxisRaw("Vertical"));
            if (touch != null && touch.MoveVector.sqrMagnitude > 0.01f) v = touch.MoveVector;
            if (v.sqrMagnitude > 1f) v.Normalize();
            return v;
        }

        bool GetSprintInput() => playerIndex == 1
            ? Input.GetKey(KeyCode.RightShift)
            : Input.GetKey(KeyCode.LeftShift) || (touch != null && touch.SprintHeld);

        bool GetJumpInput() => playerIndex == 1
            ? Input.GetKeyDown(KeyCode.Slash)
            : Input.GetKeyDown(KeyCode.Space) || (touch != null && touch.JumpPressed);

        bool GetFireInput() => playerIndex == 1
            ? Input.GetKey(KeyCode.RightControl)
            : Input.GetMouseButton(0) || (touch != null && touch.FireHeld);

        bool GetCrouchInput() => playerIndex == 1
            ? Input.GetKey(KeyCode.Comma)
            : Input.GetKey(KeyCode.C) || (touch != null && touch.CrouchHeld);

        bool GetReloadInput() => playerIndex == 1 ? Input.GetKeyDown(KeyCode.Semicolon) : Input.GetKeyDown(KeyCode.R);

        bool GetInteractInput() => playerIndex == 1 ? Input.GetKeyDown(KeyCode.Period) : Input.GetKeyDown(KeyCode.F);

        public void TryInteract()
        {
            // Loot containers, enter vehicles, use workbench within range.
            var loot = FindNearestContainer(3f);
            if (loot != null)
            {
                loot.Loot();
                return;
            }
            var vehicle = FindNearestVehicle(4f);
            if (vehicle != null) { vehicle.Enter(this); return; }
            var bench = FindNearestWorkshop(4f);
            if (bench != null && UIManager.Instance != null) UIManager.Instance.ShowWorkshop();
        }

        LootableContainer FindNearestContainer(float maxDist)
        {
            if (LootManager.Instance != null) return LootManager.Instance.FindNearbyContainer(transform.position, maxDist);
            LootableContainer best = null;
            float bestD = maxDist;
            foreach (var c in FindObjectsByType<LootableContainer>(FindObjectsSortMode.None))
            {
                if (c == null || !c.CanLoot()) continue;
                float d = Vector3.Distance(transform.position, c.transform.position);
                if (d < bestD) { bestD = d; best = c; }
            }
            return best;
        }

        WeaponWorkshop FindNearestWorkshop(float maxDist)
        {
            WeaponWorkshop best = null;
            float bestD = maxDist;
            foreach (var w in FindObjectsByType<WeaponWorkshop>(FindObjectsSortMode.None))
            {
                float d = Vector3.Distance(transform.position, w.transform.position);
                if (d < bestD) { bestD = d; best = w; }
            }
            return best;
        }

        VehicleController FindNearestVehicle(float maxDist)
        {
            VehicleController best = null;
            float bestD = maxDist;
            foreach (var v in FindObjectsByType<VehicleController>(FindObjectsSortMode.None))
            {
                float d = Vector3.Distance(transform.position, v.transform.position);
                if (d < bestD) { bestD = d; best = v; }
            }
            return best;
        }

        public void EnterVehicle(VehicleController v)
        {
            IsInVehicle = true;
            CurrentVehicle = v;
            cc.enabled = false;
            transform.SetParent(v.transform, true);
            transform.localPosition = new Vector3(0.5f, 0.5f, 0f);
            transform.localRotation = Quaternion.identity;
            if (cam != null) { cam.followVehicle = true; cam.SetTarget(v.transform); }
        }

        public void ExitVehicle()
        {
            if (CurrentVehicle == null) return;
            Vector3 exitPos = CurrentVehicle.transform.position + CurrentVehicle.transform.right * 2f + Vector3.up * 1f;
            transform.SetParent(null, true);
            transform.position = exitPos;
            CurrentVehicle = null;
            IsInVehicle = false;
            cc.enabled = true;
            if (cam != null)
            {
                cam.followVehicle = false;
                cam.SetTarget(transform);
            }
        }

        public void ApplySpeedBonus(float bonus) => speedBonus = bonus;

        public void AddWeapon(Weapon w) { weapon = w; }
        public Weapon CurrentWeapon => weapon;
    }
}
