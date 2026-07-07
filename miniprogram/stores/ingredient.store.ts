import { getSelectedIngredientIds, saveSelectedIngredientIds } from '../services/ingredient.service'
import { STORAGE_KEYS } from '../utils/constants'
import { getStorageValue, setStorageValue } from '../utils/storage'

const RECENT_LIMIT = 12

export async function readSelectedIngredientIds(): Promise<string[]> {
  return getSelectedIngredientIds()
}

export async function writeSelectedIngredientIds(ids: string[]): Promise<void> {
  await saveSelectedIngredientIds(ids)
}

export async function toggleIngredientSelection(id: string): Promise<string[]> {
  const selectedIds = await readSelectedIngredientIds()
  const selectedSet = new Set(selectedIds)

  if (selectedSet.has(id)) {
    selectedSet.delete(id)
  } else {
    selectedSet.add(id)
    await addRecentIngredientId(id)
  }

  const nextIds = Array.from(selectedSet)
  await writeSelectedIngredientIds(nextIds)
  return nextIds
}

export async function clearSelectedIngredientIds(): Promise<void> {
  await writeSelectedIngredientIds([])
}

export async function readRecentIngredientIds(): Promise<string[]> {
  return getStorageValue<string[]>(STORAGE_KEYS.recentIngredientIds, [])
}

export async function addRecentIngredientId(id: string): Promise<string[]> {
  const recentIds = await readRecentIngredientIds()
  const nextIds = [id, ...recentIds.filter((item) => item !== id)].slice(0, RECENT_LIMIT)
  setStorageValue(STORAGE_KEYS.recentIngredientIds, nextIds)
  return nextIds
}
