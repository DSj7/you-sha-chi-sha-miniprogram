import type { PantryItem, PantryItemInput, PantryItemUpdate } from '../models/pantry'
import {
  addPantryItem,
  deletePantryItem,
  markPantryItemUsed,
  readPantryItems,
  updatePantryItem,
  type PantryResult
} from '../services/pantry.service'

export interface PantryState {
  items: PantryItem[]
  loading: boolean
  errorMessage: string
  loadedAt: number
}

const state: PantryState = {
  items: [],
  loading: false,
  errorMessage: '',
  loadedAt: 0
}

export function getPantryState(): PantryState {
  return {
    ...state,
    items: [...state.items]
  }
}

function applyMutation(result: PantryResult<PantryItem>): PantryResult<PantryItem> {
  if (!result.ok) {
    state.errorMessage = result.message
    return result
  }

  state.errorMessage = ''
  return result
}

export async function loadPantryStore(): Promise<PantryResult<PantryItem[]>> {
  state.loading = true
  state.errorMessage = ''
  const result = await readPantryItems()
  state.loading = false

  if (!result.ok) {
    state.errorMessage = result.message
    return result
  }

  state.items = result.data
  state.loadedAt = Date.now()
  return result
}

export async function addPantryStoreItem(input: PantryItemInput): Promise<PantryResult<PantryItem>> {
  const result = applyMutation(await addPantryItem(input))
  if (result.ok) await loadPantryStore()
  return result
}

export async function updatePantryStoreItem(id: string, updates: PantryItemUpdate): Promise<PantryResult<PantryItem>> {
  const result = applyMutation(await updatePantryItem(id, updates))
  if (result.ok) await loadPantryStore()
  return result
}

export async function markPantryStoreItemUsed(id: string): Promise<PantryResult<PantryItem>> {
  const result = applyMutation(await markPantryItemUsed(id))
  if (result.ok) await loadPantryStore()
  return result
}

export async function deletePantryStoreItem(id: string): Promise<PantryResult<PantryItem>> {
  const result = applyMutation(await deletePantryItem(id))
  if (result.ok) await loadPantryStore()
  return result
}
