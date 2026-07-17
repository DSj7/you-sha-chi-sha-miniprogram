import type { AllergenTag } from './ingredient'
import type { RecipeDifficulty } from './recipe'

export type UserProfileSyncStatus = 'synced' | 'dirty' | 'syncing' | 'error'

export type PreferenceWeightMap = Record<string, number>
export const USER_PREFERENCE_LEARNING_VERSION = 1

export interface UserPreference {
  tasteTags?: string[]
  dislikedIngredientIds?: string[]
  dislikedIngredients?: string[]
  allergenTags?: string[]
  dietTypes?: string[]
  maxTimeMinutes?: number
  maxDifficulty?: RecipeDifficulty
  availableTools?: string[]
  commonIngredientIds?: string[]
  familySize?: number
  ingredientWeights?: PreferenceWeightMap
  recipeTagWeights?: PreferenceWeightMap
  tasteSignalWeights?: PreferenceWeightMap
  learningVersion?: number
}

export interface LocalUserProfile extends UserPreference {
  nickname: string
  avatarText: string
  slogan: string
  tasteTags: string[]
  dislikedIngredientIds: string[]
  dislikedIngredients: string[]
  allergenTags: AllergenTag[]
  dietTypes: string[]
  maxTimeMinutes?: number
  maxDifficulty?: RecipeDifficulty
  availableTools: string[]
  commonIngredientIds: string[]
  familySize: number
  ingredientWeights: PreferenceWeightMap
  recipeTagWeights: PreferenceWeightMap
  tasteSignalWeights: PreferenceWeightMap
  learningVersion: number
  updatedAt: number
  lastSyncedAt?: number
  syncStatus: UserProfileSyncStatus
}

export type UserPreferenceSettings = Pick<
  LocalUserProfile,
  | 'tasteTags'
  | 'dislikedIngredientIds'
  | 'dislikedIngredients'
  | 'allergenTags'
  | 'dietTypes'
  | 'maxTimeMinutes'
  | 'maxDifficulty'
  | 'availableTools'
  | 'commonIngredientIds'
  | 'familySize'
>
