import { STORAGE_KEYS } from '../utils/constants'
import { getStorageValue, setStorageValue } from '../utils/storage'

export async function getFavoriteRecipeIds(): Promise<string[]> {
  return getStorageValue<string[]>(STORAGE_KEYS.favoriteRecipeIds, [])
}

export async function saveFavoriteRecipeIds(ids: string[]): Promise<void> {
  setStorageValue(STORAGE_KEYS.favoriteRecipeIds, ids)
}
