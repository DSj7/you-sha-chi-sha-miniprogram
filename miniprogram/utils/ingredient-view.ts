import type { Ingredient } from '../models/ingredient'
import { getFoodIngredientImage } from './recipe-image'

export interface IngredientView {
  id: string
  name: string
  icon: string
  image: string
  selected: boolean
}

export function toIngredientViews(ingredients: Ingredient[], selectedIds: string[]): IngredientView[] {
  const selectedSet = new Set(selectedIds)

  return ingredients.map((ingredient) => ({
    id: ingredient.id,
    name: ingredient.name,
    icon: ingredient.icon,
    image: getFoodIngredientImage(ingredient.id),
    selected: selectedSet.has(ingredient.id)
  }))
}
