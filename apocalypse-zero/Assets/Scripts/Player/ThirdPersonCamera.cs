using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.Player
{
    /// <summary>Orbit third-person camera with shoulder offset, mouse + touch drag.</summary>
    public class ThirdPersonCamera : MonoBehaviour
    {
        [Header("Orbit")]
        public float distance = 4.5f;
        public float height = 1.8f;
        public float yaw;
        public float pitch = 12f;
        public float minPitch = -30f;
        public float maxPitch = 60f;
        public float mouseSensitivity = 2.2f;
        public float touchSensitivity = 3f;
        public bool followVehicle;

        [Header("Split-screen (local co-op)")]
        [Tooltip("Create a dedicated camera for this player instead of sharing Camera.main.")]
        public bool createOwnCamera;
        public Rect viewport = new Rect(0f, 0f, 1f, 1f);
        [Tooltip("Player 2 has no mouse: the camera trails the character's facing.")]
        public bool autoFollowFacing;

        public Transform target { get; private set; }

        /// <summary>The camera this player aims with (split-screen safe).</summary>
        public Camera Cam => cam;

        Camera cam;
        TouchControls touch;

        void Awake()
        {
            target = transform;
            touch = GetComponent<TouchControls>();
            if (createOwnCamera) BuildOwnCamera();
            else cam = Camera.main;

            if (cam == null)
            {
                var camObj = new GameObject("MainCamera");
                camObj.tag = "MainCamera";
                cam = camObj.AddComponent<Camera>();
                cam.clearFlags = CameraClearFlags.Skybox;
            }
            cam.rect = viewport;

            // An empty scene has no AudioListener, so every sound would be silent.
            if (cam.GetComponent<AudioListener>() == null && Object.FindAnyObjectByType<AudioListener>() == null)
                cam.gameObject.AddComponent<AudioListener>();
        }

        void BuildOwnCamera()
        {
            var camObj = new GameObject("PlayerCamera_" + GetInstanceID());
            camObj.transform.SetParent(null);
            cam = camObj.AddComponent<Camera>();
            cam.depth = 1;
            cam.clearFlags = CameraClearFlags.Skybox;
            cam.rect = viewport;
            // Only one AudioListener may exist; the shared camera keeps it.
            var listener = camObj.GetComponent<AudioListener>();
            if (listener != null) Destroy(listener);
        }

        /// <summary>Reparent the orbit focus (e.g. when the player enters a vehicle).</summary>
        public void SetTarget(Transform newTarget)
        {
            target = newTarget != null ? newTarget : transform;
        }

        void Update()
        {
            if (GameManager.Instance != null && (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen)) return;
            if (autoFollowFacing)
            {
                // Co-op player 2: softly trail the character instead of using a mouse.
                if (target != null)
                    yaw = Mathf.LerpAngle(yaw, target.eulerAngles.y, 5f * Time.deltaTime);
                return;
            }
            float sens = mouseSensitivity * (SettingsManager.Instance != null ? SettingsManager.Instance.Data.mouseSensitivity : 1f);
            yaw += Input.GetAxis("Mouse X") * sens * 60f * Time.deltaTime;
            pitch -= Input.GetAxis("Mouse Y") * sens * 60f * Time.deltaTime;
            if (touch != null)
            {
                yaw += touch.LookDelta.x * touchSensitivity * 0.02f;
                pitch -= touch.LookDelta.y * touchSensitivity * 0.02f;
            }
            pitch = Mathf.Clamp(pitch, minPitch, maxPitch);
        }

        void LateUpdate()
        {
            if (cam == null) return;
            // The lobby owns the camera while it is open (orbiting backdrop).
            if (GameManager.Instance != null && GameManager.Instance.IsLobbyOpen && !createOwnCamera) return;
            Vector3 focus = target.position + Vector3.up * height;
            Quaternion rot = Quaternion.Euler(pitch, yaw, 0f);
            Vector3 offset = rot * new Vector3(0f, 0f, -distance);
            Vector3 desired = focus + offset;
            // Simple collision: pull in if a ray hits something.
            Vector3 dir = desired - focus;
            float dist = dir.magnitude;
            if (Physics.Raycast(focus, dir.normalized, out var hit, dist))
                desired = focus + dir.normalized * Mathf.Max(0.5f, hit.distance - 0.3f);
            cam.transform.position = desired;
            cam.transform.LookAt(focus + Vector3.up * 0.3f);
        }
    }
}
