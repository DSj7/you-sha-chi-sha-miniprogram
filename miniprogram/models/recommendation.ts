import type { Recipe } from './recipe'
import type { RecipeSubstitution } from './substitution'

export type RecommendationSource = 'rule' | 'mock-ai' | 'ai' | 'fallback'

export type RecommendationSignalType =
  | 'inventory-match'
  | 'expiring-pantry'
  | 'manual-preference'
  | 'feedback-learning'
  | 'recent-recipe'
  | 'shopping-planned'

export interface RecommendationSignal {
  type: RecommendationSignalType
  score: number
  reason: string
}

export interface RecipeRecommendation {
  recipe: Recipe
  matchScore: number
  matchRate: number
  matchedIngredientIds: string[]
  missingRequiredIngredientIds: string[]
  missingSeasoningIds: string[]
  substituteSuggestions: RecipeSubstitution[]
  reason: string
  source: RecommendationSource
  alternativeSuggestions?: string[]
  /** @deprecated 使用 substituteSuggestions。 */
  substitutions?: RecipeSubstitution[]
  signals?: RecommendationSignal[]
  aiReason?: string
  provider?: string
}
