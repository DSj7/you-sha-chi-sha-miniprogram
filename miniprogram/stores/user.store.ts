import { getFavoriteRecipeIds, saveFavoriteRecipeIds } from '../services/user.service'
import { STORAGE_KEYS } from '../utils/constants'
import { getStorageValue, setStorageValue } from '../utils/storage'

const HISTORY_LIMIT = 50

export interface LocalUserProfile {
  nickname: string
  avatarText: string
  slogan: string
}

const DEFAULT_USER_PROFILE: LocalUserProfile = {
  nickname: '厨房探索者',
  avatarText: '食',
  slogan: '看看家里有啥，就吃点好吃的。'
}

export async function readUserProfile(): Promise<LocalUserProfile> {
  return getStorageValue<LocalUserProfile>(STORAGE_KEYS.userProfile, DEFAULT_USER_PROFILE)
}

export async function writeUserProfile(profile: LocalUserProfile): Promise<void> {
  setStorageValue(STORAGE_KEYS.userProfile, profile)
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
  setStorageValue(STORAGE_KEYS.userProfile, DEFAULT_USER_PROFILE)
}
