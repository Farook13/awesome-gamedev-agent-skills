using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.UI
{
    /// <summary>Pause menu: resume, save, settings, lobby, quit.</summary>
    public class PauseMenuUI : MonoBehaviour
    {
        void Start()
        {
            var panel = UIBuilder.Panel(transform, "PausePanel", new Vector2(0.5f, 0.5f), new Vector2(550f, 560f), new Color(0.05f, 0.07f, 0.1f, 0.92f));
            UIBuilder.Label(panel.transform, "PAUSED", 40, new Vector2(0.5f, 0.9f));
            UIBuilder.Button(panel.transform, "RESUME", new Vector2(0.5f, 0.72f), Vector2.zero, Resume);
            UIBuilder.Button(panel.transform, "SAVE GAME", new Vector2(0.5f, 0.60f), Vector2.zero, Save);
            UIBuilder.Button(panel.transform, "SKILLS", new Vector2(0.5f, 0.48f), Vector2.zero, () => UIManager.Instance.ShowSkills());
            UIBuilder.Button(panel.transform, "SETTINGS", new Vector2(0.5f, 0.40f), Vector2.zero, () => UIManager.Instance.ShowSettings());
            UIBuilder.Button(panel.transform, "LOBBY", new Vector2(0.5f, 0.30f), Vector2.zero, () =>
            {
                Save();                                   // never lose progress on the way out
                if (GameManager.Instance != null) GameManager.Instance.SetPaused(false);
                UIManager.Instance.ShowLobby();
            });
            UIBuilder.Button(panel.transform, "DELETE SAVE", new Vector2(0.5f, 0.20f), Vector2.zero, DeleteSave);
            UIBuilder.Button(panel.transform, "QUIT GAME", new Vector2(0.5f, 0.10f), Vector2.zero, QuitGame);
        }

        void OnEnable()
        {
            if (GameManager.Instance != null) GameManager.Instance.SetPaused(true);
        }

        void OnDisable()
        {
            if (GameManager.Instance != null) GameManager.Instance.SetPaused(false);
        }

        void Resume() => UIManager.Instance.ShowHUD();

        void DeleteSave()
        {
            SaveSystem.Delete();
            SaveSystem.Delete(true);
            if (UIManager.Instance != null && UIManager.Instance.HUD != null)
                UIManager.Instance.HUD.ShowMessage("Save deleted");
        }

        void QuitGame()
        {
            Save();
            GameManager.Instance?.SetPaused(false);
#if UNITY_EDITOR
            UnityEditor.EditorApplication.isPlaying = false;
#else
            Application.Quit();
#endif
        }
        void Save()
        {
            if (GameManager.Instance != null) SaveSystem.Save(GameManager.Instance.BuildSaveData());
        }
    }
}
