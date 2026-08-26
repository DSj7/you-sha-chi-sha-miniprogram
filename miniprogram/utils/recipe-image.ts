const PLACEHOLDER_IMAGE = '/assets/images/recipe-placeholder.png'
const INGREDIENTS_WITHOUT_PACKAGED_IMAGE = new Set([
  'ing_honey',
  'ing_olive_oil',
  'ing_scallion',
  'ing_sweetener',
  'ing_unsweetened_soy_milk'
])

export function getRecipeThumbnail(recipeId: string): string {
  return recipeId ? `/assets/recipe-thumbs/${recipeId}.jpg` : PLACEHOLDER_IMAGE
}

export function getRecipeDetailImage(recipeId: string): string {
  return recipeId ? `/packages/recipes/assets/recipes/${recipeId}.jpg` : PLACEHOLDER_IMAGE
}

export function getRecipePlaceholder(): string {
  return PLACEHOLDER_IMAGE
}

export function getFoodIngredientImage(ingredientId: string): string {
  return ingredientId && !INGREDIENTS_WITHOUT_PACKAGED_IMAGE.has(ingredientId)
    ? `/packages/food/assets/ingredients/${ingredientId}.png`
    : ''
}

export function shouldResetIngredientImageState(nextImage: string, previousImage: string): boolean {
  return nextImage !== previousImage
}
