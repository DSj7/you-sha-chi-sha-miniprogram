import type { AllergenTag } from '../models/ingredient'
import type { RecipeDifficulty } from '../models/recipe'
import {
  USER_PREFERENCE_LEARNING_VERSION,
  type LocalUserProfile
} from '../models/user'
import {
  getFavoriteRecipeIds,
  getRemoteUserProfile,
  saveFavoriteRecipeIds,
  saveRemoteUserProfile
} from '../services/user.service'
import { STORAGE_KEYS } from '../utils/constants'
import type { RecommendationScoreOptions } from '../utils/recommend'
import { getStorageValue, setStorageValue } from '../utils/storage'

const HISTORY_LIMIT = 50

const DEFAULT_USER_PROFILE: LocalUserProfile = {
  nickname: '厨房探索者',
  avatarText: '食',
  slogan: '看看家里有啥，就吃点好吃的。',
  tasteTags: [],
  dislikedIngredientIds: [],
  dislikedIngredients: [],
  allergenTags: [],
  dietTypes: [],
  maxTimeMinutes: undefined,
  maxDifficulty: undefined,
  availableTools: ['炒锅', '锅铲', '刀', '砧板'],
  commonIngredientIds: [],
  familySize: 2,
  ingredientWeights: {},
  recipeTagWeights: {},
  tasteSignalWeights: {},
  learningVersion: USER_PREFERENCE_LEARNING_VERSION,
  updatedAt: 0,
  syncStatus: 'synced'
}

const PREFERENCE_WEIGHT_LIMIT = 300
const PREFERENCE_WEIGHT_MIN = -5
const PREFERENCE_WEIGHT_MAX = 5

function uniqueStrings(values: unknown, limit = 50): string[] {
  if (!Array.isArray(values)) {
    return []
  }

  return Array.from(new Set(
    values
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
  )).slice(0, limit)
}

function normalizeDifficulty(value: unknown): RecipeDifficulty | undefined {
  return value === 'easy' || value === 'medium' || value === 'hard' ? value : undefined
}

function normalizeTime(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined
}

function normalizeFamilySize(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(1, Math.min(20, Math.round(value)))
    : DEFAULT_USER_PROFILE.familySize
}

function normalizePreferenceWeights(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .map(([key, weight]) => [key.trim(), weight] as const)
      .filter((entry): entry is readonly [string, number] => {
        return Boolean(entry[0]) && typeof entry[1] === 'number' && Number.isFinite(entry[1])
      })
      .slice(0, PREFERENCE_WEIGHT_LIMIT)
      .map(([key, weight]) => [
        key,
        Math.max(PREFERENCE_WEIGHT_MIN, Math.min(PREFERENCE_WEIGHT_MAX, weight))
      ])
  )
}

function normalizeLearningVersion(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
    ? value
    : USER_PREFERENCE_LEARNING_VERSION
}

export function normalizeUserProfile(value: Partial<LocalUserProfile> | null | undefined): LocalUserProfile {
  const raw = value || {}

  return {
    ...DEFAULT_USER_PROFILE,
    ...raw,
    nickname: typeof raw.nickname === 'string' && raw.nickname.trim()
      ? raw.nickname.trim()
      : DEFAULT_USER_PROFILE.nickname,
    avatarText: typeof raw.avatarText === 'string' && raw.avatarText.trim()
      ? raw.avatarText.trim().slice(0, 2)
      : DEFAULT_USER_PROFILE.avatarText,
    slogan: typeof raw.slogan === 'string' && raw.slogan.trim()
      ? raw.slogan.trim()
      : DEFAULT_USER_PROFILE.slogan,
    tasteTags: uniqueStrings(raw.tasteTags, 20),
    dislikedIngredientIds: uniqueStrings(raw.dislikedIngredientIds, 80),
    dislikedIngredients: uniqueStrings(raw.dislikedIngredients, 30),
    allergenTags: uniqueStrings(raw.allergenTags, 20) as AllergenTag[],
    dietTypes: uniqueStrings(raw.dietTypes, 12),
    maxTimeMinutes: normalizeTime(raw.maxTimeMinutes),
    maxDifficulty: normalizeDifficulty(raw.maxDifficulty),
    availableTools: uniqueStrings(raw.availableTools, 40),
    commonIngredientIds: uniqueStrings(raw.commonIngredientIds, 80),
    familySize: normalizeFamilySize(raw.familySize),
    ingredientWeights: normalizePreferenceWeights(raw.ingredientWeights),
    recipeTagWeights: normalizePreferenceWeights(raw.recipeTagWeights),
    tasteSignalWeights: normalizePreferenceWeights(raw.tasteSignalWeights),
    learningVersion: normalizeLearningVersion(raw.learningVersion),
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
    lastSyncedAt: typeof raw.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt)
      ? raw.lastSyncedAt
      : undefined,
    syncStatus: raw.syncStatus === 'dirty' || raw.syncStatus === 'syncing' || raw.syncStatus === 'error'
      ? raw.syncStatus
      : 'synced'
  }
}

function saveLocalUserProfile(profile: LocalUserProfile): void {
  setStorageValue(STORAGE_KEYS.userProfile, profile)
  setStorageValue(STORAGE_KEYS.userProfilePendingSync, profile.syncStatus !== 'synced')
}

function mergeCleanProfiles(local: LocalUserProfile, remote: LocalUserProfile): LocalUserProfile {
  if (remote.updatedAt <= local.updatedAt) {
    return local
  }

  return normalizeUserProfile({
    ...local,
    ...remote,
    dislikedIngredientIds: Array.from(new Set([
      ...local.dislikedIngredientIds,
      ...remote.dislikedIngredientIds
    ])),
    dislikedIngredients: Array.from(new Set([
      ...local.dislikedIngredients,
      ...remote.dislikedIngredients
    ])),
    allergenTags: Array.from(new Set([
      ...local.allergenTags,
      ...remote.allergenTags
    ])) as AllergenTag[],
    commonIngredientIds: Array.from(new Set([
      ...local.commonIngredientIds,
      ...remote.commonIngredientIds
    ])),
    ingredientWeights: {
      ...local.ingredientWeights,
      ...remote.ingredientWeights
    },
    recipeTagWeights: {
      ...local.recipeTagWeights,
      ...remote.recipeTagWeights
    },
    tasteSignalWeights: {
      ...local.tasteSignalWeights,
      ...remote.tasteSignalWeights
    },
    learningVersion: Math.max(local.learningVersion, remote.learningVersion),
    lastSyncedAt: Date.now(),
    syncStatus: 'synced'
  })
}

export async function readUserProfile(): Promise<LocalUserProfile> {
  return normalizeUserProfile(getStorageValue<LocalUserProfile>(STORAGE_KEYS.userProfile, DEFAULT_USER_PROFILE))
}

export async function writeUserProfile(profile: LocalUserProfile): Promise<void> {
  const nextProfile = normalizeUserProfile({
    ...profile,
    updatedAt: Date.now(),
    syncStatus: 'dirty'
  })

  saveLocalUserProfile(nextProfile)
  await syncUserProfile()
}

export async function syncUserProfile(): Promise<LocalUserProfile> {
  const localProfile = await readUserProfile()
  const remoteProfile = await getRemoteUserProfile()

  if (!remoteProfile) {
    const nextProfile = normalizeUserProfile({
      ...localProfile,
      syncStatus: localProfile.syncStatus === 'synced' ? 'synced' : 'error'
    })
    saveLocalUserProfile(nextProfile)
    return nextProfile
  }

  const normalizedRemote = normalizeUserProfile(remoteProfile)
  const hasLocalChanges = localProfile.syncStatus !== 'synced'
    || localProfile.updatedAt >= normalizedRemote.updatedAt

  if (hasLocalChanges) {
    const savedProfile = await saveRemoteUserProfile({
      ...localProfile,
      syncStatus: 'synced',
      lastSyncedAt: Date.now()
    })
    const syncedProfile = normalizeUserProfile({
      ...(savedProfile || localProfile),
      ingredientWeights: savedProfile?.ingredientWeights ?? localProfile.ingredientWeights,
      recipeTagWeights: savedProfile?.recipeTagWeights ?? localProfile.recipeTagWeights,
      tasteSignalWeights: savedProfile?.tasteSignalWeights ?? localProfile.tasteSignalWeights,
      learningVersion: savedProfile?.learningVersion ?? localProfile.learningVersion,
      lastSyncedAt: Date.now(),
      syncStatus: savedProfile ? 'synced' : 'error'
    })
    saveLocalUserProfile(syncedProfile)
    return syncedProfile
  }

  const mergedProfile = mergeCleanProfiles(localProfile, normalizedRemote)
  saveLocalUserProfile(mergedProfile)
  return mergedProfile
}

export function toRecommendationPreferences(
  profile: LocalUserProfile,
  recentRecipeIds: string[] = []
): RecommendationScoreOptions {
  return {
    tasteTags: profile.tasteTags,
    dislikedIngredientIds: profile.dislikedIngredientIds,
    dislikedIngredients: profile.dislikedIngredients,
    allergenTags: profile.allergenTags,
    dietTypes: profile.dietTypes,
    maxTimeMinutes: profile.maxTimeMinutes,
    maxDifficulty: profile.maxDifficulty,
    availableTools: profile.availableTools,
    commonIngredientIds: profile.commonIngredientIds,
    familySize: profile.familySize,
    recentRecipeIds,
    ingredientWeights: profile.ingredientWeights,
    recipeTagWeights: profile.recipeTagWeights,
    tasteSignalWeights: profile.tasteSignalWeights
  }
}

export async function readFavoriteRecipeIds(): Promise<string[]> {
  return getFavoriteRecipeIds()
}

export async function writeFavoriteRecipeIds(ids: string[]): Promise<void> {
  await saveFavoriteRecipeIds(Array.from(new Set(ids)))
}

export async function isFavoriteRecipe(recipeId: string): Promise<boolean> {
  const favoriteIds = await readFavoriteRecipeIds()
  return favoriteIds.includes(recipeId)
}

export async function toggleFavoriteRecipe(recipeId: string): Promise<boolean> {
  const favoriteIds = await readFavoriteRecipeIds()
  const favoriteSet = new Set(favoriteIds)

  if (favoriteSet.has(recipeId)) {
    favoriteSet.delete(recipeId)
    await writeFavoriteRecipeIds(Array.from(favoriteSet))
    return false
  }

  favoriteSet.add(recipeId)
  await writeFavoriteRecipeIds(Array.from(favoriteSet))
  return true
}

export async function readBrowsingHistoryRecipeIds(): Promise<string[]> {
  return getStorageValue<string[]>(STORAGE_KEYS.browsingHistoryRecipeIds, [])
}

export async function recordRecipeHistory(recipeId: string): Promise<string[]> {
  const historyIds = await readBrowsingHistoryRecipeIds()
  const nextIds = [recipeId, ...historyIds.filter((id) => id !== recipeId)].slice(0, HISTORY_LIMIT)
  setStorageValue(STORAGE_KEYS.browsingHistoryRecipeIds, nextIds)
  return nextIds
}

export async function clearUserCache(): Promise<void> {
  setStorageValue(STORAGE_KEYS.selectedIngredientIds, [])
  setStorageValue(STORAGE_KEYS.recentIngredientIds, [])
  setStorageValue(STORAGE_KEYS.favoriteRecipeIds, [])
  setStorageValue(STORAGE_KEYS.browsingHistoryRecipeIds, [])
  saveLocalUserProfile(DEFAULT_USER_PROFILE)
}

export type { LocalUserProfile }
