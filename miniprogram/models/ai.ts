import type { Ingredient } from './ingredient'
import type { RecipeDifficulty } from './recipe'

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
  validationIssues?: RecipeValidationIssue[]
}

export interface AiRecommendation {
  recipeId: string
  rank: number
  reason: string
  alternativeSuggestions: string[]
  confidence: number
  tags?: string[]
}

export interface RecognizedIngredient {
  name: string
  ingredientId?: string
  confidence: number
  aliases?: string[]
}

export interface GeneratedRecipeIngredient {
  ingredientId: string
  name: string
  amount: string
}

export interface GeneratedRecipeStep {
  order: number
  text: string
  ingredientIds: string[]
  heat: 'none' | 'low' | 'medium' | 'high'
  timerSeconds: number
  tips: string
}

export interface GeneratedRecipeSubstitution {
  ingredientId: string
  ingredientName: string
  substituteIngredientId: string
  substituteName: string
  note: string
}

export interface GeneratedRecipe {
  title: string
  description: string
  timeMinutes: number
  difficulty: RecipeDifficulty
  servings: number
  ingredients: GeneratedRecipeIngredient[]
  seasonings: GeneratedRecipeIngredient[]
  steps: GeneratedRecipeStep[]
  requiredTools: string[]
  allergenTags: string[]
  substitutions: GeneratedRecipeSubstitution[]
  cookingTips: string[]
  source: 'ai'
}

export interface GenerateRecipeInput {
  availableIngredientIds: string[]
  tastePreferences: string[]
  dislikedIngredientIds: string[]
  dislikedIngredients: string[]
  allergenTags: string[]
  maxTimeMinutes: number
  maxDifficulty: RecipeDifficulty
  servings: number
  availableTools: string[]
}

export interface GeneratedRecipeResult {
  generatedRecipeId: string
  recipe: GeneratedRecipe
}

export interface RecipeValidationIssue {
  code: string
  message: string
  path?: string
}

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AiChatRequest {
  mode: AiMode
  messages: AiChatMessage[]
}

export interface AiChatResponse {
  reply: string
  source: 'cloud' | 'fallback'
}

export interface UserPreference {
  maxTimeMinutes?: number
  maxDifficulty?: RecipeDifficulty
  dislikedIngredientIds?: string[]
  dislikedIngredients?: string[]
  allergenTags?: string[]
  availableTools?: string[]
  tasteTags?: string[]
  dietTypes?: string[]
  commonIngredientIds?: string[]
  familySize?: number
  recentRecipeIds?: string[]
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
  matchedIngredientNames: string[]
  missingRequiredIngredientIds: string[]
  missingRequiredIngredientNames: string[]
  missingSeasoningIds: string[]
  missingSeasoningNames: string[]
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
  timeoutMs?: number
  selectedIngredientIds: string[]
  selectedIngredients: Ingredient[]
  candidates: AiRecommendationCandidate[]
  preference?: UserPreference
}
