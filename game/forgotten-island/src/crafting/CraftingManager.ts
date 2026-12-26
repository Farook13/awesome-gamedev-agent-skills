import { InventoryManager } from "@/inventory/InventoryManager";
import { AllRecipes, Recipe } from "./RecipeDatabase";
import { gameEvents } from "@/core/EventBus";

/**
 * Validates and executes recipes against the shared inventory. UI only ever
 * asks "canCraft" / "craft"; it never touches inventory slots directly, so
 * balancing/ingredient rules live in exactly one place.
 */
export class CraftingManager {
    constructor(private inventory: InventoryManager) {}

    public getRecipes(): Recipe[] {
        return AllRecipes;
    }

    public canCraft(recipe: Recipe): boolean {
        return recipe.ingredients.every((ing) => this.inventory.hasQuantity(ing.itemId, ing.quantity));
    }

    public craft(recipeId: string): boolean {
        const recipe = AllRecipes.find((r) => r.id === recipeId);
        if (!recipe || !this.canCraft(recipe)) return false;
        for (const ing of recipe.ingredients) {
            this.inventory.remove(ing.itemId, ing.quantity);
        }
        this.inventory.add(recipe.outputItemId, recipe.outputQuantity);
        gameEvents.emit("crafting:crafted", { itemId: recipe.outputItemId, quantity: recipe.outputQuantity });
        gameEvents.emit("ui:toast", { message: `Crafted ${recipe.name}` });
        return true;
    }
}
