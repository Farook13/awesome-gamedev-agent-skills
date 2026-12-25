using UnityEngine;
using ApocalypseZero.UI;
using ApocalypseZero.World;

namespace ApocalypseZero.Player
{
    /// <summary>
    /// Mobile touch UI: left virtual joystick (move), right-side drag (look),
    /// on-screen buttons for fire/jump/sprint/crouch/interact.
    /// Also exposes the same state for keyboard/mouse so UI and input agree.
    /// </summary>
    public class TouchControls : MonoBehaviour
    {
        public Vector2 MoveVector { get; private set; }
        public Vector2 LookDelta { get; private set; }
        public bool FireHeld;
        public bool JumpPressed;
        public bool SprintHeld;
        public bool CrouchHeld;
        public bool InteractPressed;

        Canvas canvas;
        RectTransform joystickBase;
        RectTransform joystickKnob;
        RectTransform placeButton;
        int moveTouchId = -1;
        int lookTouchId = -1;
        Vector2 moveOrigin;
        Vector2 lastLookPos;

        void Awake()
        {
            BuildUI();
        }

        void BuildUI()
        {
            var canvasObj = new GameObject("TouchCanvas");
            canvasObj.transform.SetParent(transform, false);
            canvas = canvasObj.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasObj.AddComponent<UnityEngine.UI.CanvasScaler>();
            scaler.uiScaleMode = UnityEngine.UI.CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);
            scaler.screenMatchMode = UnityEngine.UI.CanvasScaler.ScreenMatchMode.MatchWidthOrHeight;
            scaler.matchWidthOrHeight = 0.5f;
            canvasObj.AddComponent<UnityEngine.UI.GraphicRaycaster>();

            // Joystick base (bottom-left).
            joystickBase = MakeRect("JoystickBase", new Vector2(140f, 140f), new Vector2(140f, 140f), new Vector2(0.12f, 0.18f));
            joystickKnob = MakeRect("JoystickKnob", new Vector2(60f, 60f), new Vector2(140f, 140f), new Vector2(0.12f, 0.18f));
            SetCircle(joystickBase, new Color(1f, 1f, 1f, 0.15f));
            SetCircle(joystickKnob, new Color(1f, 1f, 1f, 0.35f));

            MakeButton("FireButton", "FIRE", new Vector2(120f, 120f), new Vector2(0.88f, 0.22f), (down) => FireHeld = down);
            MakeButton("JumpButton", "JUMP", new Vector2(94f, 94f), new Vector2(0.76f, 0.12f), (down) => { if (down) JumpPressed = true; });
            MakeButton("SprintButton", "RUN", new Vector2(94f, 94f), new Vector2(0.76f, 0.30f), (down) => SprintHeld = down);
            MakeButton("CrouchButton", "CROUCH", new Vector2(94f, 94f), new Vector2(0.64f, 0.12f), (down) => CrouchHeld = down);
            MakeButton("InteractButton", "USE", new Vector2(94f, 94f), new Vector2(0.64f, 0.30f), (down) => { if (down) InteractPressed = true; });

            // Menus have no keyboard on a phone, so give them their own buttons.
            MakeButton("BagButton", "BAG", new Vector2(80f, 80f), new Vector2(0.70f, 0.90f),
                (down) => { if (down && UIManager.Instance != null) UIManager.Instance.ShowInventory(); });
            MakeButton("CraftButton", "CRAFT", new Vector2(80f, 80f), new Vector2(0.78f, 0.90f),
                (down) => { if (down && UIManager.Instance != null) UIManager.Instance.ShowCrafting(); });
            MakeButton("BuildButton", "BUILD", new Vector2(86f, 80f), new Vector2(0.86f, 0.90f),
                (down) => { if (down && BaseBuilding.Instance != null) BaseBuilding.Instance.ToggleBuildMode(); });

            // PLACE only appears while build mode is on.
            placeButton = MakeButton("PlaceButton", "PLACE", new Vector2(96f, 90f), new Vector2(0.92f, 0.72f),
                (down) => { if (down && BaseBuilding.Instance != null) BaseBuilding.Instance.PlaceSelected(); });
            placeButton.gameObject.SetActive(false);
        }

        RectTransform MakeRect(string name, Vector2 size, Vector2 posPx, Vector2 anchor)
        {
            var go = new GameObject(name);
            go.transform.SetParent(canvas.transform, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchorMin = anchor; rt.anchorMax = anchor;
            rt.pivot = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = posPx;     // pixel offset from the anchor
            rt.sizeDelta = size;
            return rt;
        }

        void SetCircle(RectTransform rt, Color c)
        {
            var img = rt.gameObject.AddComponent<UnityEngine.UI.Image>();
            img.color = c;
        }

        RectTransform MakeButton(string name, string label, Vector2 size, Vector2 anchor, System.Action<bool> onChange)
        {
            var rt = MakeRect(name, size, new Vector2(0f, 0f), anchor);
            // Reposition relative to anchor properly.
            rt.anchorMin = anchor; rt.anchorMax = anchor;
            rt.anchoredPosition = Vector2.zero;
            var img = rt.gameObject.AddComponent<UnityEngine.UI.Image>();
            img.color = new Color(1f, 1f, 1f, 0.2f);
            var btn = rt.gameObject.AddComponent<UnityEngine.UI.Button>();
            var textGo = new GameObject("Label");
            textGo.transform.SetParent(rt, false);
            var textRt = textGo.AddComponent<RectTransform>();
            textRt.anchorMin = Vector2.zero; textRt.anchorMax = Vector2.one;
            textRt.offsetMin = Vector2.zero; textRt.offsetMax = Vector2.zero;
            var text = textGo.AddComponent<TMPro.TextMeshProUGUI>();
            text.text = label;
            text.alignment = TMPro.TextAlignmentOptions.Center;
            text.fontSize = 20;
            text.color = Color.white;
            var trigger = rt.gameObject.AddComponent<UnityEngine.EventSystems.EventTrigger>();
            var down = new UnityEngine.EventSystems.EventTrigger.Entry { eventID = UnityEngine.EventSystems.EventTriggerType.PointerDown };
            down.callback.AddListener((_) => onChange(true));
            var up = new UnityEngine.EventSystems.EventTrigger.Entry { eventID = UnityEngine.EventSystems.EventTriggerType.PointerUp };
            up.callback.AddListener((_) => onChange(false));
            var exit = new UnityEngine.EventSystems.EventTrigger.Entry { eventID = UnityEngine.EventSystems.EventTriggerType.PointerExit };
            exit.callback.AddListener((_) => onChange(false));
            trigger.triggers.Add(down); trigger.triggers.Add(up); trigger.triggers.Add(exit);
            return rt;
        }

        void Update()
        {
            // The touch HUD belongs to gameplay: hide it behind menus and never
            // act on input while the world is paused.
            bool gameplay = UIManager.Instance != null && UIManager.Instance.CurrentScreen == "hud";
            if (canvas != null && canvas.enabled != gameplay) canvas.enabled = gameplay;

            // PLACE is only meaningful in build mode.
            bool building = BaseBuilding.Instance != null && BaseBuilding.Instance.BuildMode;
            if (placeButton != null && placeButton.gameObject.activeSelf != building)
                placeButton.gameObject.SetActive(building);

            LookDelta = Vector2.zero;
            if (JumpPressed) JumpPressed = false;
            if (!gameplay)
            {
                InteractPressed = false;
                MoveVector = Vector2.zero;
                FireHeld = false;
                SprintHeld = false;
                CrouchHeld = false;
                return;
            }

            if (InteractPressed)
            {
                var pc = GetComponent<PlayerController>();
                if (pc != null) pc.TryInteract();
                InteractPressed = false;
            }
            HandleTouch();
        }

        void HandleTouch()
        {
            foreach (var t in Input.touches)
            {
                // Left half = joystick, right half = look.
                if (t.position.x < Screen.width * 0.4f)
                {
                    if (t.phase == TouchPhase.Began && moveTouchId == -1)
                    {
                        moveTouchId = t.fingerId;
                        moveOrigin = t.position;
                        joystickBase.position = t.position;
                        joystickKnob.position = t.position;
                    }
                    else if (t.fingerId == moveTouchId)
                    {
                        Vector2 delta = t.position - moveOrigin;
                        float maxR = 60f;
                        if (delta.magnitude > maxR) delta = delta.normalized * maxR;
                        joystickKnob.position = moveOrigin + delta;
                        MoveVector = new Vector2(delta.x / maxR, delta.y / maxR);
                        if (t.phase == TouchPhase.Ended || t.phase == TouchPhase.Canceled)
                        {
                            moveTouchId = -1;
                            MoveVector = Vector2.zero;
                            joystickKnob.position = joystickBase.position;
                        }
                    }
                }
                else
                {
                    if (t.phase == TouchPhase.Began && lookTouchId == -1)
                    {
                        lookTouchId = t.fingerId;
                        lastLookPos = t.position;
                    }
                    else if (t.fingerId == lookTouchId)
                    {
                        LookDelta = t.position - lastLookPos;
                        lastLookPos = t.position;
                        if (t.phase == TouchPhase.Ended || t.phase == TouchPhase.Canceled) lookTouchId = -1;
                    }
                }
            }
            if (Input.touchCount == 0) { MoveVector = Vector2.zero; }
        }
    }
}
