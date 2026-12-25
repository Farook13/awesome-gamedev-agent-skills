using UnityEngine;

namespace ApocalypseZero.UI
{
    /// <summary>
    /// Stretches a full-screen RectTransform to Screen.safeArea so HUD elements
    /// are not hidden under notches, punch-holes or rounded corners. Re-applies
    /// when the device rotates or the safe area changes.
    /// </summary>
    [RequireComponent(typeof(RectTransform))]
    public class SafeAreaFitter : MonoBehaviour
    {
        RectTransform rt;
        Rect lastSafeArea;
        Vector2Int lastScreen;

        void Awake()
        {
            rt = GetComponent<RectTransform>();
            Apply();
        }

        void Update()
        {
            if (!MobilePlatform.IsMobile) return;
            if (Screen.safeArea == lastSafeArea &&
                lastScreen.x == Screen.width && lastScreen.y == Screen.height) return;
            Apply();
        }

        public void Apply()
        {
            if (rt == null) rt = GetComponent<RectTransform>();
            if (Screen.width <= 0 || Screen.height <= 0) return;

            Rect safe = Screen.safeArea;
            lastSafeArea = safe;
            lastScreen = new Vector2Int(Screen.width, Screen.height);

            Vector2 min = safe.position;
            Vector2 max = safe.position + safe.size;
            min.x /= Screen.width;
            min.y /= Screen.height;
            max.x /= Screen.width;
            max.y /= Screen.height;

            rt.anchorMin = min;
            rt.anchorMax = max;
            rt.offsetMin = Vector2.zero;
            rt.offsetMax = Vector2.zero;
        }
    }
}
