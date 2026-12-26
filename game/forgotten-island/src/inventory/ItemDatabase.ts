export type ItemCategory =
    | "resource"
    | "food"
    | "water"
    | "tool"
    | "weapon"
    | "medicine"
    | "building"
    | "quest"
    | "document"
    | "equipment"
    | "rare";

export interface ItemDefinition {
    id: string;
    name: string;
    description: string;
    category: ItemCategory;
    icon: string; // emoji placeholder icon until licensed icon art is produced
    maxStack: number;
    weight: number;
    durability?: number;
    consumable?: {
        hungerRestore?: number;
        thirstRestore?: number;
        healthRestore?: number;
        canMakeIll?: boolean;
    };
}

/**
 * Single source of truth for every item in the game. Crafting, inventory,
 * loot tables and world pickups all key off `id` here so item behaviour is
 * never duplicated or redefined in multiple places.
 */
export const ItemDatabase: Record<string, ItemDefinition> = {
    wood: { id: "wood", name: "Wood", description: "Sturdy branches, good for crafting and fuel.", category: "resource", icon: "🪵", maxStack: 50, weight: 0.5 },
    stone: { id: "stone", name: "Stone", description: "A fist-sized rock.", category: "resource", icon: "🪨", maxStack: 50, weight: 0.8 },
    fiber: { id: "fiber", name: "Plant Fiber", description: "Stripped from jungle vines and grass.", category: "resource", icon: "🌿", maxStack: 50, weight: 0.1 },
    flint: { id: "flint", name: "Flint", description: "Sharp stone fragment, used for cutting edges.", category: "resource", icon: "🔺", maxStack: 30, weight: 0.3 },

    coconut: { id: "coconut", name: "Coconut", description: "Cracked open it provides food and water.", category: "food", icon: "🥥", maxStack: 10, weight: 1.2, consumable: { hungerRestore: 18, thirstRestore: 10 } },
    berries: { id: "berries", name: "Wild Berries", description: "Sweet, but eat too many raw and you'll regret it.", category: "food", icon: "🍓", maxStack: 20, weight: 0.1, consumable: { hungerRestore: 10 } },
    rawFish: { id: "rawFish", name: "Raw Fish", description: "Best cooked over a fire.", category: "food", icon: "🐟", maxStack: 10, weight: 0.6, consumable: { hungerRestore: 15, canMakeIll: true } },
    cookedFish: { id: "cookedFish", name: "Cooked Fish", description: "Safely cooked over a campfire.", category: "food", icon: "🍢", maxStack: 10, weight: 0.6, consumable: { hungerRestore: 30 } },

    dirtyWater: { id: "dirtyWater", name: "Murky Water", description: "Drinkable in an emergency, but risky.", category: "water", icon: "🥤", maxStack: 5, weight: 1, consumable: { thirstRestore: 25, canMakeIll: true } },
    freshWater: { id: "freshWater", name: "Fresh Water", description: "Clean water collected from a river or rain.", category: "water", icon: "💧", maxStack: 5, weight: 1, consumable: { thirstRestore: 35 } },

    stoneAxe: { id: "stoneAxe", name: "Stone Axe", description: "Chops trees faster than bare hands.", category: "tool", icon: "🪓", maxStack: 1, weight: 1.5, durability: 120 },
    stonePickaxe: { id: "stonePickaxe", name: "Stone Pickaxe", description: "Mines stone and ore.", category: "tool", icon: "⛏️", maxStack: 1, weight: 1.8, durability: 120 },
    fishingRod: { id: "fishingRod", name: "Fishing Rod", description: "Catch fish from shorelines and rivers.", category: "tool", icon: "🎣", maxStack: 1, weight: 1.0, durability: 80 },

    woodenSpear: { id: "woodenSpear", name: "Wooden Spear", description: "A sharpened branch. Better than fists.", category: "weapon", icon: "🔱", maxStack: 1, weight: 1.6, durability: 90 },

    bandage: { id: "bandage", name: "Bandage", description: "Stops bleeding and restores a little health.", category: "medicine", icon: "🩹", maxStack: 10, weight: 0.2, consumable: { healthRestore: 25 } },

    plankBundle: { id: "plankBundle", name: "Wood Planks", description: "Processed building material.", category: "building", icon: "🧱", maxStack: 30, weight: 1 },
    campfireKit: { id: "campfireKit", name: "Campfire Kit", description: "Place it on the ground to build a campfire.", category: "building", icon: "🔥", maxStack: 5, weight: 3 },
    foundationKit: { id: "foundationKit", name: "Foundation Kit", description: "A wooden foundation piece for building a shelter.", category: "building", icon: "🟫", maxStack: 10, weight: 4 },
    wallKit: { id: "wallKit", name: "Wall Kit", description: "A wooden wall piece.", category: "building", icon: "🧱", maxStack: 10, weight: 3 },

    clothShard: { id: "clothShard", name: "Cloth Shard", description: "Torn sailcloth from the wreck. Shelter roofing and bandages both start here.", category: "resource", icon: "🧵", maxStack: 20, weight: 0.2 },
    stoneKnife: { id: "stoneKnife", name: "Stone Knife", description: "A knapped flint blade lashed to a driftwood handle. Skins, cuts and splits.", category: "tool", icon: "🔪", maxStack: 1, weight: 0.6, durability: 140 },
    leanToKit: { id: "leanToKit", name: "Lean-To Kit", description: "Split posts, a ridge pole and palm thatch: a place to sleep out of the rain.", category: "building", icon: "🛖", maxStack: 2, weight: 6 },

    notebook: { id: "notebook", name: "Weathered Notebook", description: "\"If anyone finds this, leave this island immediately. Something is living beneath it.\"", category: "document", icon: "📓", maxStack: 1, weight: 0.2 },
};

export function getItem(id: string): ItemDefinition {
    const def = ItemDatabase[id];
    if (!def) throw new Error(`Unknown item id: ${id}`);
    return def;
}
