using UnityEngine;
using ApocalypseZero.Audio;
using ApocalypseZero.Core;

namespace ApocalypseZero.UI
{
    /// <summary>Root UI manager: builds lobby, HUD, menus at runtime.</summary>
    public class UIManager : MonoBehaviour
    {
        public static UIManager Instance { get; private set; }

        LobbyUI lobby;
        HUD hud;
        MainMenuUI menu;
        InventoryUI inventory;
        CraftingUI crafting;
        SettingsUI settings;
        PauseMenuUI pause;
        WorkshopUI workshop;
        SkillsUI skills;

        void Awake()
        {
            Instance = this;
            DontDestroyOnLoad(gameObject);
            BuildAll();
        }

        void BuildAll()
        {
            var canvasObj = new GameObject("UICanvas");
            canvasObj.transform.SetParent(transform, false);
            var canvas = canvasObj.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasObj.AddComponent<UnityEngine.UI.CanvasScaler>();
            scaler.uiScaleMode = UnityEngine.UI.CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);   // designed for landscape phones
            scaler.screenMatchMode = UnityEngine.UI.CanvasScaler.ScreenMatchMode.MatchWidthOrHeight;
            scaler.matchWidthOrHeight = 0.5f;
            canvasObj.AddComponent<UnityEngine.UI.GraphicRaycaster>();

            EnsureEventSystem();

            // Everything lives inside a safe-area container so notches and
            // rounded corners never cover the HUD or a button.
            var safeObj = new GameObject("SafeAreaRoot");
            safeObj.transform.SetParent(canvasObj.transform, false);
            var safeRt = safeObj.AddComponent<RectTransform>();
            safeRt.anchorMin = Vector2.zero;
            safeRt.anchorMax = Vector2.one;
            safeRt.offsetMin = Vector2.zero;
            safeRt.offsetMax = Vector2.zero;
            safeObj.AddComponent<SafeAreaFitter>();

            lobby = safeObj.AddComponent<LobbyUI>();
            hud = safeObj.AddComponent<HUD>();
            menu = safeObj.AddComponent<MainMenuUI>();
            inventory = safeObj.AddComponent<InventoryUI>();
            crafting = safeObj.AddComponent<CraftingUI>();
            settings = safeObj.AddComponent<SettingsUI>();
            pause = safeObj.AddComponent<PauseMenuUI>();
            workshop = safeObj.AddComponent<WorkshopUI>();
            skills = safeObj.AddComponent<SkillsUI>();
            HideAll();
        }

        /// <summary>
        /// uGUI buttons need an EventSystem in the scene; without it every
        /// button (lobby modes, pause menu) silently ignores clicks.
        /// </summary>
        static void EnsureEventSystem()
        {
            if (Object.FindAnyObjectByType<UnityEngine.EventSystems.EventSystem>() != null) return;
            var es = new GameObject("EventSystem");
            es.AddComponent<UnityEngine.EventSystems.EventSystem>();
            es.AddComponent<UnityEngine.EventSystems.StandaloneInputModule>();
        }

        void HideAll()
        {
            lobby.gameObject.SetActive(false);
            hud.gameObject.SetActive(false);
            menu.gameObject.SetActive(false);
            inventory.gameObject.SetActive(false);
            crafting.gameObject.SetActive(false);
            settings.gameObject.SetActive(false);
            pause.gameObject.SetActive(false);
            workshop.gameObject.SetActive(false);
            skills.gameObject.SetActive(false);
        }

        public string CurrentScreen { get; private set; } = "none";
        public string PreviousScreen { get; private set; } = "none";

        void SetScreen(string name)
        {
            if (CurrentScreen != name) PreviousScreen = CurrentScreen;
            CurrentScreen = name;
        }

        public void ShowLobby()
        {
            HideAll();
            lobby.gameObject.SetActive(true);
            SetScreen("lobby");
            if (GameManager.Instance != null)
            {
                GameManager.Instance.IsLobbyOpen = true;
                GameManager.Instance.SetPaused(false);
            }
        }

        public void ShowHUD()
        {
            HideAll();
            hud.gameObject.SetActive(true);
            SetScreen("hud");
            if (GameManager.Instance != null)
            {
                GameManager.Instance.IsLobbyOpen = false;
                GameManager.Instance.SetPaused(false);
            }
        }

        void PauseWorld()
        {
            if (GameManager.Instance != null) GameManager.Instance.SetPaused(true);
        }

        public void ShowMenu() { HideAll(); menu.gameObject.SetActive(true); SetScreen("menu"); PauseWorld(); }
        public void ShowInventory() { HideAll(); inventory.gameObject.SetActive(true); SetScreen("inventory"); PauseWorld(); }
        public void ShowCrafting() { HideAll(); crafting.gameObject.SetActive(true); SetScreen("crafting"); PauseWorld(); }
        public void ShowSettings() { HideAll(); settings.gameObject.SetActive(true); SetScreen("settings"); PauseWorld(); }
        public void ShowPause() { HideAll(); pause.gameObject.SetActive(true); SetScreen("pause"); PauseWorld(); }
        public void ShowWorkshop() { HideAll(); workshop.gameObject.SetActive(true); SetScreen("workshop"); PauseWorld(); }
        public void ShowSkills() { HideAll(); skills.gameObject.SetActive(true); SetScreen("skills"); PauseWorld(); }
        public void HideAllUI() => HideAll();

        /// <summary>Return to whatever opened the current panel (Esc / Android back).</summary>
        public void Back()
        {
            switch (PreviousScreen)
            {
                case "hud": ShowHUD(); break;
                case "pause": ShowPause(); break;
                case "lobby": ShowLobby(); break;
                default: ShowLobby(); break;
            }
        }

        void Update()
        {
            if (!Input.GetKeyDown(KeyCode.Escape)) return;
            switch (CurrentScreen)
            {
                case "hud": ShowPause(); break;
                case "settings":
                case "inventory":
                case "crafting":
                case "workshop":
                case "skills": Back(); break;
                case "pause": ShowHUD(); break;
            }
        }

        public HUD HUD => hud;
    }

    /// <summary>Shared UI helpers: panels, buttons, labels built in code.</summary>
    public static class UIBuilder
    {
        public static GameObject Panel(Transform parent, string name, Vector2 anchor, Vector2 size, Color color)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchorMin = anchor; rt.anchorMax = anchor;
            rt.anchoredPosition = Vector2.zero;
            rt.sizeDelta = size;
            var img = go.AddComponent<UnityEngine.UI.Image>();
            img.color = color;
            return go;
        }

        public static TMPro.TextMeshProUGUI Label(Transform parent, string text, int fontSize = 24, Vector2 anchor = default, Vector2 offset = default)
        {
            var go = new GameObject("Label");
            go.transform.SetParent(parent, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchorMin = anchor; rt.anchorMax = anchor;
            rt.anchoredPosition = offset;
            rt.sizeDelta = new Vector2(600f, 60f);
            var tmp = go.AddComponent<TMPro.TextMeshProUGUI>();
            tmp.text = text;
            tmp.fontSize = fontSize;
            tmp.alignment = TMPro.TextAlignmentOptions.Center;
            tmp.color = Color.white;
            return tmp;
        }

        public static UnityEngine.UI.Button Button(Transform parent, string text, Vector2 anchor, Vector2 offset, System.Action onClick)
        {
            var go = new GameObject("Button_" + text);
            go.transform.SetParent(parent, false);
            var rt = go.AddComponent<RectTransform>();
            rt.anchorMin = anchor; rt.anchorMax = anchor;
            rt.anchoredPosition = offset;
            rt.sizeDelta = new Vector2(320f, 70f);
            var img = go.AddComponent<UnityEngine.UI.Image>();
            img.color = new Color(0.15f, 0.2f, 0.3f, 0.9f);
            var btn = go.AddComponent<UnityEngine.UI.Button>();
            var label = Label(go.transform, text, 26);
            label.rectTransform.anchorMin = Vector2.zero;
            label.rectTransform.anchorMax = Vector2.one;
            label.rectTransform.offsetMin = Vector2.zero;
            label.rectTransform.offsetMax = Vector2.zero;
            btn.onClick.AddListener(() => { if (AudioManager.Instance != null) AudioManager.Instance.PlayUIClick(); onClick?.Invoke(); });
            return btn;
        }
    }
}
