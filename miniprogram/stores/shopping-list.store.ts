import type { ShoppingListItem, ShoppingListItemInput, ShoppingListPantryDraft } from '../models/shopping-list'
import {
  addShoppingListItems,
  clearCompletedShoppingListItems,
  deleteShoppingListItem,
  moveCheckedShoppingItemsToPantry,
  readShoppingListItems,
  setShoppingListItemChecked,
  type AddShoppingListSummary,
  type ShoppingListResult,
  type ShoppingToPantrySummary
} from '../services/shopping-list.service'
import type { UserPreference } from '../models/user'

export interface ShoppingListState {
  items: ShoppingListItem[]
  loading: boolean
  errorMessage: string
  loadedAt: number
}

const state: ShoppingListState = { items: [], loading: false, errorMessage: '', loadedAt: 0 }

export function getShoppingListState(): ShoppingListState {
  return { ...state, items: [...state.items] }
}

function setFailure<T>(result: ShoppingListResult<T>): ShoppingListResult<T> {
  if (!result.ok) state.errorMessage = result.message
  else state.errorMessage = ''
  return result
}

export async function loadShoppingListStore(): Promise<ShoppingListResult<ShoppingListItem[]>> {
  state.loading = true
  state.errorMessage = ''
  const result = await readShoppingListItems()
  state.loading = false
  if (!result.ok) {
    state.errorMessage = result.message
    return result
  }
  state.items = result.data
  state.loadedAt = Date.now()
  return result
}

async function reloadAfter<T>(result: ShoppingListResult<T>): Promise<ShoppingListResult<T>> {
  setFailure(result)
  if (result.ok) await loadShoppingListStore()
  return result
}

export async function addShoppingListStoreItems(inputs: ShoppingListItemInput[], preference?: UserPreference): Promise<ShoppingListResult<AddShoppingListSummary>> {
  return reloadAfter(await addShoppingListItems(inputs, preference))
}

export async function toggleShoppingListStoreItem(id: string, checked: boolean): Promise<ShoppingListResult<ShoppingListItem>> {
  return reloadAfter(await setShoppingListItemChecked(id, checked))
}

export async function deleteShoppingListStoreItem(id: string): Promise<ShoppingListResult<ShoppingListItem[]>> {
  return reloadAfter(await deleteShoppingListItem(id))
}

export async function clearCompletedShoppingListStoreItems(): Promise<ShoppingListResult<ShoppingListItem[]>> {
  return reloadAfter(await clearCompletedShoppingListItems())
}

export async function moveCheckedShoppingStoreItemsToPantry(drafts: ShoppingListPantryDraft[]): Promise<ShoppingListResult<ShoppingToPantrySummary>> {
  return reloadAfter(await moveCheckedShoppingItemsToPantry(drafts))
}
