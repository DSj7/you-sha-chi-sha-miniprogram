import { ingredientCategories, mockIngredients } from '../mock/ingredients'
import type { Ingredient, IngredientCategory, IngredientCategoryId } from '../models/ingredient'
import { STORAGE_KEYS } from '../utils/constants'
import { getStorageValue, setStorageValue } from '../utils/storage'

export async function getAllIngredients(): Promise<Ingredient[]> {
  return mockIngredients
}

export async function getIngredientCategories(): Promise<IngredientCategory[]> {
  return ingredientCategories
}

export async function getCommonIngredients(limit = 12): Promise<Ingredient[]> {
  return mockIngredients
    .filter((ingredient) => ingredient.isCommon)
    .slice(0, limit)
}

export async function getIngredientsByCategory(categoryId: IngredientCategoryId): Promise<Ingredient[]> {
  if (categoryId === 'common') {
    return mockIngredients.filter((ingredient) => ingredient.isCommon)
  }

  return mockIngredients.filter((ingredient) => ingredient.categoryId === categoryId)
}

export async function getIngredientsByIds(ids: string[]): Promise<Ingredient[]> {
  const idSet = new Set(ids)
  return mockIngredients.filter((ingredient) => idSet.has(ingredient.id))
}

export async function searchIngredients(query: string): Promise<Ingredient[]> {
  const normalizedQuery = query.trim().toLowerCase()

  if (!normalizedQuery) {
    return mockIngredients
  }

  return mockIngredients.filter((ingredient) => ingredient.searchableText.includes(normalizedQuery))
}

export async function getSelectedIngredientIds(): Promise<string[]> {
  return getStorageValue<string[]>(STORAGE_KEYS.selectedIngredientIds, [])
}

export async function getSelectedIngredients(): Promise<Ingredient[]> {
  const ids = await getSelectedIngredientIds()
  const idSet = new Set(ids)
  return mockIngredients.filter((ingredient) => idSet.has(ingredient.id))
}

export async function saveSelectedIngredientIds(ids: string[]): Promise<void> {
  setStorageValue(STORAGE_KEYS.selectedIngredientIds, Array.from(new Set(ids)))
}

export async function toggleSelectedIngredientId(id: string): Promise<string[]> {
  const selectedIds = await getSelectedIngredientIds()
  const selectedSet = new Set(selectedIds)

  if (selectedSet.has(id)) {
    selectedSet.delete(id)
  } else {
    selectedSet.add(id)
  }

  const nextIds = Array.from(selectedSet)
  await saveSelectedIngredientIds(nextIds)
  return nextIds
}
