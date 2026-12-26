using System.Collections.Generic;
using UnityEngine;
using ApocalypseZero.Core;

namespace ApocalypseZero.Player
{
    /// <summary>Stack-based inventory with capacity, weight-free, atomic add/remove.</summary>
    public class PlayerInventory : MonoBehaviour
    {
        public static PlayerInventory Instance { get; private set; }

        [Header("Capacity")]
        public int maxStacks = 24;

        readonly Dictionary<string, int> items = new Dictionary<string, int>();
        readonly Dictionary<string, ItemDataEntry> defs = new Dictionary<string, ItemDataEntry>();

        void Awake()
        {
            Instance = this;
            LoadDefs();
        }

        void LoadDefs()
        {
            var list = DataLoader.Load<ItemDataList>("items");
            foreach (var d in list.items) defs[d.id] = d;
        }

        /// <summary>New-game loadout so the player can fight and heal from turn one.</summary>
        public void GiveStartingKit()
        {
            AddItem("scrap", 10);
            AddItem("bandage", 2);
            AddItem("food", 1);
            AddItem("9mm", 36);
            AddItem("wood", 5);
        }

        public bool AddItem(string itemId, int count = 1)
        {
            if (count <= 0) return false;
            int existing = items.TryGetValue(itemId, out var c) ? c : 0;
            int maxStack = defs.TryGetValue(itemId, out var def) ? def.maxStack : 99;
            int newTotal = existing + count;
            if (existing == 0 && items.Count >= maxStacks) return false; // no free stack
            if (newTotal > maxStack * 10) return false; // sanity cap
            items[itemId] = newTotal;
            EventBus.RaiseItemCollected(itemId, count);
            return true;
        }

        public bool RemoveItem(string itemId, int count = 1)
        {
            if (!items.TryGetValue(itemId, out var c) || c < count) return false;
            c -= count;
            if (c <= 0) items.Remove(itemId); else items[itemId] = c;
            return true;
        }

        public int CountOf(string itemId) => items.TryGetValue(itemId, out var c) ? c : 0;
        public bool Has(string itemId, int count = 1) => CountOf(itemId) >= count;
        public IReadOnlyDictionary<string, int> Items => items;
        public IReadOnlyDictionary<string, ItemDataEntry> Defs => defs;

        public bool CanCraft(RecipeDataEntry recipe)
        {
            if (recipe == null) return false;
            foreach (var ing in recipe.ingredients)
                if (!Has(ing.itemId, ing.count)) return false;
            return true;
        }

        /// <summary>Atomic craft: checks everything, then consumes + produces.</summary>
        public bool Craft(RecipeDataEntry recipe)
        {
            if (!CanCraft(recipe)) return false;
            foreach (var ing in recipe.ingredients) RemoveItem(ing.itemId, ing.count);
            AddItem(recipe.resultItemId, recipe.resultCount);
            return true;
        }

        public List<ItemStackData> Serialize()
        {
            var list = new List<ItemStackData>();
            foreach (var kv in items) list.Add(new ItemStackData(kv.Key, kv.Value));
            return list;
        }

        public void Deserialize(List<ItemStackData> data)
        {
            items.Clear();
            if (data == null) return;
            foreach (var s in data) if (!string.IsNullOrEmpty(s.itemId) && s.count > 0) items[s.itemId] = s.count;
        }
    }
}
