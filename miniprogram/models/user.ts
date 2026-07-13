import type { AllergenTag } from './ingredient'
import type { RecipeDifficulty } from './recipe'

export type UserProfileSyncStatus = 'synced' | 'dirty' | 'syncing' | 'error'

export interface LocalUserProfile {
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
