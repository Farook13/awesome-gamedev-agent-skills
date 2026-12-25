using UnityEngine;
using ApocalypseZero.Core;
using ApocalypseZero.Player;

namespace ApocalypseZero.World
{
    /// <summary>
    /// Base building. B toggles build mode and cycles the piece, G places it
    /// in front of the player and spends scrap. Build mode is separate from
    /// the F interact key so looting never drops a barricade by accident.
    /// </summary>
    public class BaseBuilding : MonoBehaviour
    {
        public enum Piece { Barricade, Spikes, Turret }

        public static BaseBuilding Instance { get; private set; }

        public bool BuildMode { get; private set; }
        public Piece Selected => selected;
        public float placeDistance = 3f;

        [Header("Costs (scrap)")]
        public int barricadeCost = 5;
        public int spikesCost = 8;
        public int turretCost = 20;

        Piece selected = Piece.Barricade;
        GameObject ghost;

        void Awake() { Instance = this; }

        void OnDestroy() { if (Instance == this) Instance = null; }

        void Update()
        {
            if (GameManager.Instance != null && (GameManager.Instance.IsPaused || GameManager.Instance.IsLobbyOpen)) return;
            if (PlayerController.Instance == null) return;

            if (Input.GetKeyDown(KeyCode.B)) ToggleBuildMode();
            if (Input.GetKeyDown(KeyCode.Escape) && BuildMode) BuildMode = false;
            if (BuildMode && Input.GetKeyDown(KeyCode.G)) PlaceSelected();
        }

        /// <summary>Desktop: B key. Mobile: BUILD button. Cycles piece while active.</summary>
        public void ToggleBuildMode()
        {
            if (!BuildMode)
            {
                BuildMode = true;
                Message("Build mode: " + selected + " — tap BUILD to cycle, PLACE to build");
            }
            else
            {
                selected = (Piece)(((int)selected + 1) % 3);
                Message("Build mode: " + selected + " (" + CostOf(selected) + " scrap)");
            }
        }

        /// <summary>Desktop: G key. Mobile: PLACE button.</summary>
        public bool PlaceSelected()
        {
            if (PlayerController.Instance == null) return false;
            Vector3 pos = PlayerController.Instance.transform.position
                          + PlayerController.Instance.transform.forward * placeDistance;
            int cost = CostOf(selected);
            if (Place(selected, pos))
            {
                Message("Built " + selected + " (-" + cost + " scrap)");
                return true;
            }
            Message("Not enough scrap for " + selected + " (" + cost + " needed)");
            return false;
        }

        int CostOf(Piece piece) => piece == Piece.Barricade ? barricadeCost
                                  : piece == Piece.Spikes ? spikesCost : turretCost;

        static void Message(string text)
        {
            if (ApocalypseZero.UI.UIManager.Instance != null && ApocalypseZero.UI.UIManager.Instance.HUD != null)
                ApocalypseZero.UI.UIManager.Instance.HUD.ShowMessage(text);
            Debug.Log("[BaseBuilding] " + text);
        }

        public bool Place(Piece piece, Vector3 position)
        {
            int cost = CostOf(piece);
            var inv = PlayerInventory.Instance;
            if (inv == null || !inv.Has("scrap", cost)) return false;
            inv.RemoveItem("scrap", cost);
            var go = new GameObject(piece.ToString());
            go.transform.position = position;
            if (piece == Piece.Barricade)
            {
                var wall = GameObject.CreatePrimitive(PrimitiveType.Cube);
                wall.transform.SetParent(go.transform, false);
                wall.transform.localScale = new Vector3(3f, 1.5f, 0.4f);
                wall.transform.localPosition = Vector3.up * 0.75f;
                var mat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
                mat.color = new Color(0.6f, 0.5f, 0.3f);
                wall.GetComponent<Renderer>().material = mat;
            }
            else if (piece == Piece.Spikes)
            {
                var plate = GameObject.CreatePrimitive(PrimitiveType.Cube);
                plate.transform.SetParent(go.transform, false);
                plate.transform.localScale = new Vector3(3f, 0.2f, 3f);
                plate.transform.localPosition = Vector3.up * 0.1f;
                var mat = new Material(Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard"));
                mat.color = Color.gray;
                plate.GetComponent<Renderer>().material = mat;
                var spikes = go.AddComponent<SpikeTrap>();
                spikes.damagePerSecond = 15f;
            }
            else
            {
                var turret = go.AddComponent<AutoTurret>();
                turret.BuildMesh();
            }
            Debug.Log("[BaseBuilding] Placed " + piece + " at " + position);
            return true;
        }
    }
}
