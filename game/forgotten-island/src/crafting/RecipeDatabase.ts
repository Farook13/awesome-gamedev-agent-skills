export interface RecipeIngredient {
    itemId: string;
    quantity: number;
}

export interface Recipe {
    id: string;
    name: string;
    description: string;
    outputItemId: string;
    outputQuantity: number;
    ingredients: RecipeIngredient[];
    craftTimeSeconds: number;
    requiresStation?: "campfire" | "workbench" | "furnace";
    icon: string;
}

/** Basic tier recipes available from the moment the player wakes on the beach. */
export const BasicRecipes: Recipe[] = [
    {
        id: "stoneAxe",
        name: "Stone Axe",
        description: "A basic axe for chopping wood faster.",
        outputItemId: "stoneAxe",
        outputQuantity: 1,
        ingredients: [
            { itemId: "wood", quantity: 3 },
            { itemId: "stone", quantity: 3 },
            { itemId: "fiber", quantity: 2 },
        ],
        craftTimeSeconds: 2,
        icon: "🪓",
    },
    {
        id: "stoneKnife",
        name: "Stone Knife",
        description: "Knapped flint blade, cord-bound to a driftwood handle.",
        outputItemId: "stoneKnife",
        outputQuantity: 1,
        ingredients: [
            { itemId: "flint", quantity: 2 },
            { itemId: "wood", quantity: 1 },
            { itemId: "fiber", quantity: 2 },
        ],
        craftTimeSeconds: 1.5,
        icon: "🔪",
    },
    {
        id: "leanToKit",
        name: "Lean-To Shelter",
        description: "A slanted thatch shelter: the first real roof on the island.",
        outputItemId: "leanToKit",
        outputQuantity: 1,
        ingredients: [
            { itemId: "wood", quantity: 8 },
            { itemId: "clothShard", quantity: 4 },
            { itemId: "fiber", quantity: 6 },
        ],
        craftTimeSeconds: 4,
        icon: "🛖",
    },
    {
        id: "stonePickaxe",
        name: "Stone Pickaxe",
        description: "Mines stone and ore.",
        outputItemId: "stonePickaxe",
        outputQuantity: 1,
        ingredients: [
            { itemId: "wood", quantity: 3 },
            { itemId: "stone", quantity: 4 },
            { itemId: "fiber", quantity: 2 },
        ],
        craftTimeSeconds: 2,
        icon: "⛏️",
    },
    {
        id: "woodenSpear",
        name: "Wooden Spear",
        description: "A sharpened branch for hunting and defense.",
        outputItemId: "woodenSpear",
        outputQuantity: 1,
        ingredients: [
            { itemId: "wood", quantity: 4 },
            { itemId: "flint", quantity: 1 },
            { itemId: "fiber", quantity: 2 },
        ],
        craftTimeSeconds: 2.5,
        icon: "🔱",
    },
    {
        id: "campfireKit",
        name: "Campfire",
        description: "Provides warmth, light, and lets you cook food.",
        outputItemId: "campfireKit",
        outputQuantity: 1,
        ingredients: [
            { itemId: "wood", quantity: 6 },
            { itemId: "stone", quantity: 4 },
        ],
        craftTimeSeconds: 3,
        icon: "🔥",
    },
    {
        id: "fishingRod",
        name: "Fishing Rod",
        description: "Lets you catch fish from the shore.",
        outputItemId: "fishingRod",
        outputQuantity: 1,
        ingredients: [
            { itemId: "wood", quantity: 5 },
            { itemId: "fiber", quantity: 4 },
        ],
        craftTimeSeconds: 2,
        icon: "🎣",
    },
    {
        id: "bandage",
        name: "Bandage",
        description: "Treats wounds and restores a little health.",
        outputItemId: "bandage",
        outputQuantity: 2,
        ingredients: [{ itemId: "fiber", quantity: 4 }],
        craftTimeSeconds: 1.5,
        icon: "🩹",
    },
    {
        id: "plankBundle",
        name: "Wood Planks",
        description: "Processed planks used for building.",
        outputItemId: "plankBundle",
        outputQuantity: 3,
        ingredients: [{ itemId: "wood", quantity: 4 }],
        craftTimeSeconds: 2,
        icon: "🧱",
    },
    {
        id: "foundationKit",
        name: "Foundation Kit",
        description: "Base piece for a shelter.",
        outputItemId: "foundationKit",
        outputQuantity: 1,
        ingredients: [
            { itemId: "plankBundle", quantity: 2 },
            { itemId: "stone", quantity: 2 },
        ],
        craftTimeSeconds: 2,
        icon: "🟫",
    },
    {
        id: "wallKit",
        name: "Wall Kit",
        description: "Wooden wall piece for a shelter.",
        outputItemId: "wallKit",
        outputQuantity: 1,
        ingredients: [{ itemId: "plankBundle", quantity: 2 }],
        craftTimeSeconds: 1.5,
        icon: "🧱",
    },
];

export const AllRecipes: Recipe[] = [...BasicRecipes];

export function getRecipe(id: string): Recipe | undefined {
    return AllRecipes.find((r) => r.id === id);
}
