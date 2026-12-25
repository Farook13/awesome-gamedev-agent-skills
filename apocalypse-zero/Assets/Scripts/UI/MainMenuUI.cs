using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.UI
{
    /// <summary>Title/main menu (shown from lobby or pause).</summary>
    public class MainMenuUI : MonoBehaviour
    {
        void Start()
        {
            var panel = UIBuilder.Panel(transform, "MenuPanel", new Vector2(0.5f, 0.5f), new Vector2(600f, 520f), new Color(0.05f, 0.07f, 0.1f, 0.9f));
            UIBuilder.Label(panel.transform, "APOCALYPSE ZERO", 48, new Vector2(0.5f, 0.9f));
            UIBuilder.Button(panel.transform, "BACK TO LOBBY", new Vector2(0.5f, 0.7f), Vector2.zero, () => UIManager.Instance.ShowLobby());
            UIBuilder.Button(panel.transform, "CONTINUE", new Vector2(0.5f, 0.55f), Vector2.zero, () =>
            {
                var save = SaveSystem.Load();
                if (save != null && GameManager.Instance != null) GameManager.Instance.ApplySaveData(save);
                UIManager.Instance.ShowHUD();
            });
            UIBuilder.Button(panel.transform, "NEW GAME", new Vector2(0.5f, 0.40f), Vector2.zero, () => UIManager.Instance.ShowLobby());
            UIBuilder.Button(panel.transform, "SETTINGS", new Vector2(0.5f, 0.25f), Vector2.zero, () => UIManager.Instance.ShowSettings());
        }
    }
}
