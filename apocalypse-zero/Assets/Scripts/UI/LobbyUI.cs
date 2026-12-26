using UnityEngine;
using ApocalypseZero.Core;
using ApocalypseZero.Missions;

namespace ApocalypseZero.UI
{
    /// <summary>
    /// Animated 3D lobby: orbiting camera over the city with mode select,
    /// continue/new game, settings. The 3D scene is visible behind the UI.
    /// </summary>
    public class LobbyUI : MonoBehaviour
    {
        GameObject panel;
        TMPro.TextMeshProUGUI title;
        TMPro.TextMeshProUGUI subtitle;
        TMPro.TextMeshProUGUI saveInfo;
        float orbitAngle;
        GameObject player2;

        void Start()
        {
            panel = UIBuilder.Panel(transform, "LobbyPanel", new Vector2(0.5f, 0.5f), new Vector2(700f, 620f), new Color(0.05f, 0.07f, 0.1f, 0.85f));
            title = UIBuilder.Label(panel.transform, "APOCALYPSE ZERO", 56, new Vector2(0.5f, 0.92f));
            subtitle = UIBuilder.Label(panel.transform, "Survive the city. 12 districts. No mercy.", 20, new Vector2(0.5f, 0.85f));

            saveInfo = UIBuilder.Label(panel.transform, "", 18, new Vector2(0.5f, 0.79f));

            UIBuilder.Button(panel.transform, "CAMPAIGN", new Vector2(0.5f, 0.70f), Vector2.zero, () => StartGame(GameMode.Campaign));
            UIBuilder.Button(panel.transform, "SURVIVAL", new Vector2(0.5f, 0.58f), Vector2.zero, () => StartGame(GameMode.Survival));
            UIBuilder.Button(panel.transform, "EXPLORATION", new Vector2(0.5f, 0.46f), Vector2.zero, () => StartGame(GameMode.Exploration));
            UIBuilder.Button(panel.transform, "LOCAL CO-OP (2P)", new Vector2(0.5f, 0.34f), Vector2.zero, () => StartGame(GameMode.LocalCoop));
            UIBuilder.Button(panel.transform, "NEW GAME", new Vector2(0.5f, 0.22f), Vector2.zero, NewGame);
            UIBuilder.Button(panel.transform, "SETTINGS", new Vector2(0.5f, 0.10f), Vector2.zero, () => UIManager.Instance.ShowSettings());
            RefreshSaveInfo();
        }

        void RefreshSaveInfo()
        {
            if (saveInfo == null) return;
            saveInfo.text = SaveSystem.HasSave() ? "Save found — mode buttons continue your run" : "No save yet — pick a mode to begin";
        }

        /// <summary>Wipes progression and starts a clean campaign.</summary>
        void NewGame()
        {
            SaveSystem.Delete();
            if (GameManager.Instance != null) GameManager.Instance.ResetProgress();
            if (PlayerInventory.Instance != null) PlayerInventory.Instance.GiveStartingKit();
            StartGame(GameMode.Campaign);
            if (UIManager.Instance != null && UIManager.Instance.HUD != null)
                UIManager.Instance.HUD.ShowMessage("New game started");
        }

        void StartGame(GameMode mode)
        {
            if (GameManager.Instance != null) GameManager.Instance.SetMode(mode);
            if (MissionManager.Instance != null)
            {
                MissionType mt = mode == GameMode.Campaign ? MissionType.Campaign
                    : mode == GameMode.Survival ? MissionType.Survival
                    : mode == GameMode.Exploration ? MissionType.Exploration
                    : MissionType.LocalCoop;
                MissionManager.Instance.StartMission(mt);
            }
            if (mode == GameMode.LocalCoop) SpawnSecondPlayer();
            else DespawnSecondPlayer();
            UIManager.Instance.ShowHUD();
        }

        /// <summary>
        /// Local co-op: a second survivor with its own split-screen camera.
        /// Player 2 controls: arrows move, RightShift sprint, Slash jump,
        /// Comma crouch, RightControl fire, Period interact, Semicolon reload.
        /// </summary>
        void SpawnSecondPlayer()
        {
            if (player2 != null) return;
            player2 = new GameObject("Player2_CoOp");
            player2.AddComponent<CharacterController>();
            var pc = player2.AddComponent<ApocalypseZero.Player.PlayerController>();
            pc.playerIndex = 1;
            var cam = player2.AddComponent<ApocalypseZero.Player.ThirdPersonCamera>();
            cam.createOwnCamera = true;
            cam.viewport = new Rect(0.5f, 0f, 0.5f, 1f);
            cam.autoFollowFacing = true;
            cam.distance = 4f;
            player2.AddComponent<ApocalypseZero.Player.PlayerHealth>();
            player2.AddComponent<ApocalypseZero.Player.PlayerStats>();
            player2.AddComponent<ApocalypseZero.Player.PlayerInventory>();
            player2.transform.position = new Vector3(2f, 2f, 0f);

            // Player 1 shrinks to the left half so the view is split.
            var p1cam = Camera.main;
            if (p1cam != null) p1cam.rect = new Rect(0f, 0f, 0.5f, 1f);
            Debug.Log("[LobbyUI] Local co-op: split-screen player 2 spawned.");
        }

        void DespawnSecondPlayer()
        {
            if (player2 == null) return;
            Destroy(player2);
            player2 = null;
            var p1cam = Camera.main;
            if (p1cam != null) p1cam.rect = new Rect(0f, 0f, 1f, 1f);
        }

        void OnEnable()
        {
            // Returning to the lobby from a co-op run: drop player 2 and the
            // split-screen viewport, otherwise a second camera keeps rendering.
            DespawnSecondPlayer();
            RefreshSaveInfo();
        }

        void OnDisable() { RefreshSaveInfo(); }

        void Update()
        {
            // Orbit camera around the city for the animated lobby backdrop.
            orbitAngle += Time.deltaTime * 8f;
            var cam = Camera.main;
            if (cam != null && GameManager.Instance != null && GameManager.Instance.IsLobbyOpen)
            {
                float r = 120f;
                cam.transform.position = new Vector3(Mathf.Cos(orbitAngle * Mathf.Deg2Rad) * r, 45f, Mathf.Sin(orbitAngle * Mathf.Deg2Rad) * r);
                cam.transform.LookAt(Vector3.zero);
            }
        }
    }
}
