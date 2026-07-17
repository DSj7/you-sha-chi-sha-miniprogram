import type { PantryUnit } from './pantry'

export interface ShoppingListSource {
  recipeId: string
  recipeName: string
  amountText: string
}

export interface ShoppingListItem {
  id: string
  ingredientId: string
  name: string
  quantity: number
  unit: PantryUnit
  amountText: string
  sourceRecipeId: string
  sourceRecipeName: string
  sourceRecipeIds: string[]
  sourceRecipeNames: string[]
  sources: ShoppingListSource[]
  checked: boolean
  createdAt: number
  updatedAt: number
  note: string
}

export interface ShoppingListItemInput {
  ingredientId: string
  name: string
  quantity?: number
  unit?: PantryUnit
  amountText?: string
  sourceRecipeId: string
  sourceRecipeName: string
  note?: string
}

export interface ShoppingListPantryDraft {
  shoppingItemId: string
  quantity: number
  unit: PantryUnit
  expireDate?: string
  note?: string
}
