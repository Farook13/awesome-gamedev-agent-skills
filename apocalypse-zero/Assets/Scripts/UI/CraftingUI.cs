using UnityEngine;
using ApocalypseZero.Core;
using ApocalypseZero.Player;

namespace ApocalypseZero.UI
{
    /// <summary>Crafting menu: lists recipes from data, atomic craft with feedback.</summary>
    public class CraftingUI : MonoBehaviour
    {
        TMPro.TextMeshProUGUI listLabel;
        TMPro.TextMeshProUGUI feedbackLabel;
        System.Collections.Generic.List<RecipeDataEntry> recipes = new System.Collections.Generic.List<RecipeDataEntry>();
        int selected;

        void Start()
        {
            var panel = UIBuilder.Panel(transform, "CraftingPanel", new Vector2(0.5f, 0.5f), new Vector2(700f, 620f), new Color(0.05f, 0.07f, 0.1f, 0.92f));
            UIBuilder.Label(panel.transform, "CRAFTING", 36, new Vector2(0.5f, 0.92f));
            listLabel = UIBuilder.Label(panel.transform, "", 20, new Vector2(0.5f, 0.60f));
            feedbackLabel = UIBuilder.Label(panel.transform, "", 20, new Vector2(0.5f, 0.30f));
            UIBuilder.Button(panel.transform, "PREV", new Vector2(0.2f, 0.18f), Vector2.zero, () => { selected = (selected - 1 + recipes.Count) % Mathf.Max(1, recipes.Count); Refresh(); });
            UIBuilder.Button(panel.transform, "CRAFT", new Vector2(0.5f, 0.18f), Vector2.zero, CraftSelected);
            UIBuilder.Button(panel.transform, "NEXT", new Vector2(0.8f, 0.18f), Vector2.zero, () => { selected = (selected + 1) % Mathf.Max(1, recipes.Count); Refresh(); });
            UIBuilder.Button(panel.transform, "BACK", new Vector2(0.5f, 0.06f), Vector2.zero, () => UIManager.Instance.ShowHUD());
            var list = DataLoader.Load<RecipeDataList>("recipes");
            recipes = list.recipes;
        }

        void OnEnable() => Refresh();

        void Refresh()
        {
            if (recipes.Count == 0) { listLabel.text = "No recipes."; return; }
            selected = Mathf.Clamp(selected, 0, recipes.Count - 1);
            var r = recipes[selected];
            string s = r.displayName + "\nResult: " + r.resultItemId + " x" + r.resultCount + "\nStation: " + r.requiredStation + "\n\nIngredients:\n";
            var inv = PlayerInventory.Instance;
            foreach (var ing in r.ingredients)
            {
                int have = inv != null ? inv.CountOf(ing.itemId) : 0;
                s += "  " + ing.itemId + ": " + have + "/" + ing.count + (have >= ing.count ? " OK" : " MISSING") + "\n";
            }
            listLabel.text = s;
        }

        void CraftSelected()
        {
            var inv = PlayerInventory.Instance;
            if (inv == null || recipes.Count == 0) return;
            var r = recipes[selected];
            bool ok = inv.Craft(r);
            feedbackLabel.text = ok ? "Crafted " + r.displayName : "Not enough materials!";
            Refresh();
        }
    }
}
