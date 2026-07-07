import type { Ingredient } from './ingredient'
import type { Recipe, RecipeDifficulty } from './recipe'

export type AiMode = 'mock' | 'cloud'

export type ApiResponse<T> = {
  ok: true
  data: T
  message?: string
  requestId?: string
} | {
  ok: false
  error: string
  message?: string
  requestId?: string
}

export interface AiRecommendation {
  recipeId: string
  rank: number
  reason: string
  confidence: number
  tags?: string[]
}

export interface RecognizedIngredient {
  name: string
  ingredientId?: string
  confidence: number
  aliases?: string[]
}

export interface GeneratedRecipe {
  title: string
  description: string
  ingredientNames: string[]
  steps: string[]
  estimatedTimeMinutes?: number
  difficulty?: RecipeDifficulty
  tips?: string[]
}

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface UserPreference {
  maxTimeMinutes?: number
  maxDifficulty?: RecipeDifficulty
  dislikedIngredientIds?: string[]
  dislikedIngredients?: string[]
  allergenTags?: string[]
  availableTools?: string[]
  tasteTags?: string[]
}

export interface AiRecommendationCandidate {
  recipeId: string
  name: string
  description: string
  tags: string[]
  timeMinutes: number
  difficulty: RecipeDifficulty
  matchScore: number
  matchRate: number
  matchedIngredientIds: string[]
  missingRequiredIngredientIds: string[]
  missingSeasoningIds: string[]
}

export interface AiRecommendationRequest {
  mode: AiMode
  selectedIngredientIds: string[]
  selectedIngredients: Array<Pick<Ingredient, 'id' | 'name' | 'categoryId' | 'isSeasoning'>>
  candidates: AiRecommendationCandidate[]
  preference?: UserPreference
}

export interface AiRecommendationServiceInput {
  mode?: AiMode
  selectedIngredientIds: string[]
  selectedIngredients: Ingredient[]
  candidateRecipes: Recipe[]
  candidates: AiRecommendationCandidate[]
  preference?: UserPreference
}
