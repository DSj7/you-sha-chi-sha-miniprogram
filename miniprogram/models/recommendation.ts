import type { Recipe } from './recipe'

export type RecommendationSource = 'rule' | 'mock-ai' | 'ai' | 'fallback'

export interface RecipeRecommendation {
  recipe: Recipe
  matchScore: number
  matchRate: number
  matchedIngredientIds: string[]
  missingRequiredIngredientIds: string[]
  missingSeasoningIds: string[]
  reason: string
  source: RecommendationSource
  alternativeSuggestions?: string[]
  aiReason?: string
  provider?: string
}
