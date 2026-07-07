import type { Recipe } from './recipe'

export interface RecipeRecommendation {
  recipe: Recipe
  matchScore: number
  matchRate: number
  matchedIngredientIds: string[]
  missingRequiredIngredientIds: string[]
  missingSeasoningIds: string[]
  reason: string
  source: 'rule'
}
