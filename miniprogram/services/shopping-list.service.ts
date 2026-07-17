import type { PantryItem } from '../models/pantry'
import { PANTRY_UNITS, type PantryUnit } from '../models/pantry'
import type {
  ShoppingListItem,
  ShoppingListItemInput,
  ShoppingListPantryDraft,
  ShoppingListSource
} from '../models/shopping-list'
import type { UserPreference } from '../models/user'
import { mockIngredients } from '../mock/ingredients'
import { readUserProfile } from '../stores/user.store'
import { STORAGE_KEYS } from '../utils/constants'
import { V2_COLLECTION_VERSION } from '../utils/storage-migration'
import {
  readStorageValue,
  writeStorageValue,
  type StoredCollection
} from '../utils/storage'
import {
  addPantryItem,
  deletePantryItem,
  readPantryItems,
  updatePantryItem
} from './pantry.service'

export type ShoppingListErrorCode =
  | 'SHOPPING_LIST_READ_FAILED'
  | 'SHOPPING_LIST_WRITE_FAILED'
  | 'SHOPPING_LIST_INVALID_INPUT'
  | 'SHOPPING_LIST_ITEM_NOT_FOUND'
  | 'SHOPPING_LIST_ALLERGEN_BLOCKED'
  | 'SHOPPING_LIST_PANTRY_FAILED'

export type ShoppingListResult<T> = {
  ok: true
  data: T
} | {
  ok: false
  error: ShoppingListErrorCode
  message: string
}

export interface AddShoppingListSummary {
  items: ShoppingListItem[]
  addedCount: number
  mergedCount: number
  blockedNames: string[]
}

export interface ShoppingToPantrySummary {
  shoppingItems: ShoppingListItem[]
  pantryItems: PantryItem[]
}

const ingredientById = new Map(mockIngredients.map((ingredient) => [ingredient.id, ingredient]))
const pantryUnitSet = new Set<string>(PANTRY_UNITS)
const MAX_ITEMS = 500
const MAX_QUANTITY = 1000000

function failure<T>(error: ShoppingListErrorCode, message: string): ShoppingListResult<T> {
  return { ok: false, error, message }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizeText(value: unknown, fallback = '', maxLength = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : fallback
}

function normalizeUnit(value: unknown): PantryUnit {
  return typeof value === 'string' && pantryUnitSet.has(value) ? value as PantryUnit : '份'
}

function parseAmount(amountText: string): { quantity: number; unit: PantryUnit } {
  const match = amountText.match(/(\d+(?:\.\d+)?)/)
  const quantity = match ? Number(match[1]) : 1
  const unit = PANTRY_UNITS.find((candidate) => amountText.includes(candidate)) || '份'
  return {
    quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
    unit
  }
}

function normalizeSources(value: unknown, fallback: ShoppingListSource): ShoppingListSource[] {
  if (!Array.isArray(value)) return fallback.recipeId ? [fallback] : []
  const sources = value
    .filter(isRecord)
    .map((item) => ({
      recipeId: normalizeText(item.recipeId, '', 120),
      recipeName: normalizeText(item.recipeName, '', 80),
      amountText: normalizeText(item.amountText, '适量', 40)
    }))
    .filter((item) => item.recipeId && item.recipeName)
  return sources.length > 0 ? sources : fallback.recipeId ? [fallback] : []
}

function normalizeStoredItem(value: unknown): ShoppingListItem | null {
  if (!isRecord(value)) return null
  const id = normalizeText(value.id, '', 180)
  const ingredientId = normalizeText(value.ingredientId, '', 120)
  const ingredient = ingredientById.get(ingredientId)
  const name = normalizeText(value.name, ingredient?.name || '', 80)
  const sourceRecipeId = normalizeText(value.sourceRecipeId, '', 120)
    || (Array.isArray(value.sourceRecipeIds) ? normalizeText(value.sourceRecipeIds[0], '', 120) : '')
  const sourceRecipeName = normalizeText(value.sourceRecipeName, '', 80)
    || (Array.isArray(value.sourceRecipeNames) ? normalizeText(value.sourceRecipeNames[0], '', 80) : '')
    || (sourceRecipeId ? '历史菜谱' : '')
  const amountText = normalizeText(value.amountText, '适量', 80)
  const parsed = parseAmount(amountText)
  const quantity = typeof value.quantity === 'number' ? value.quantity : parsed.quantity
  const createdAt = typeof value.createdAt === 'number' ? value.createdAt : 0
  const updatedAt = typeof value.updatedAt === 'number' ? value.updatedAt : createdAt
  if (!id || !ingredient || !name || !Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_QUANTITY) {
    return null
  }
  const sources = normalizeSources(value.sources, {
    recipeId: sourceRecipeId,
    recipeName: sourceRecipeName,
    amountText
  })
  return {
    id,
    ingredientId,
    name,
    quantity,
    unit: normalizeUnit(value.unit || parsed.unit),
    amountText,
    sourceRecipeId: sources[0]?.recipeId || sourceRecipeId,
    sourceRecipeName: sources[0]?.recipeName || sourceRecipeName,
    sourceRecipeIds: Array.from(new Set(sources.map((item) => item.recipeId))),
    sourceRecipeNames: Array.from(new Set(sources.map((item) => item.recipeName))),
    sources,
    checked: value.checked === true,
    createdAt: Math.max(0, createdAt),
    updatedAt: Math.max(0, updatedAt),
    note: normalizeText(value.note, '', 200)
  }
}

function readCollection(): ShoppingListResult<StoredCollection<ShoppingListItem>> {
  const result = readStorageValue<unknown>(STORAGE_KEYS.shoppingListItemsV1)
  if (!result.ok) return failure('SHOPPING_LIST_READ_FAILED', '购物清单读取失败，请重新尝试。')
  if (!result.exists) {
    return { ok: true, data: { version: V2_COLLECTION_VERSION, updatedAt: Date.now(), items: [] } }
  }
  if (!isRecord(result.value) || result.value.version !== V2_COLLECTION_VERSION || !Array.isArray(result.value.items)) {
    return failure('SHOPPING_LIST_READ_FAILED', '购物清单数据暂时无法识别，原数据已保留。')
  }
  const items = result.value.items.map(normalizeStoredItem)
  if (items.some((item) => item === null)) {
    return failure('SHOPPING_LIST_READ_FAILED', '购物清单中有异常数据，原数据已保留，请重试。')
  }
  return {
    ok: true,
    data: {
      version: V2_COLLECTION_VERSION,
      updatedAt: typeof result.value.updatedAt === 'number' ? result.value.updatedAt : 0,
      items: items as ShoppingListItem[]
    }
  }
}

function writeCollection(items: ShoppingListItem[], now = Date.now()): ShoppingListResult<ShoppingListItem[]> {
  const collection: StoredCollection<ShoppingListItem> = {
    version: V2_COLLECTION_VERSION,
    updatedAt: now,
    items: items.slice(0, MAX_ITEMS)
  }
  if (!writeStorageValue(STORAGE_KEYS.shoppingListItemsV1, collection).ok) {
    return failure('SHOPPING_LIST_WRITE_FAILED', '没有保存成功，当前清单仍保留，请重试。')
  }
  return { ok: true, data: collection.items }
}

function isBlockedByAllergen(ingredientId: string, preference: UserPreference): boolean {
  const ingredient = ingredientById.get(ingredientId)
  const allergens = new Set((preference.allergenTags || []).map((tag) => tag.trim().toLowerCase()))
  return !ingredient || ingredient.allergenTags.some((tag) => allergens.has(tag.toLowerCase()))
}

function createItem(input: ShoppingListItemInput, now: number): ShoppingListItem {
  const amountText = normalizeText(input.amountText, '适量', 80)
  const parsed = parseAmount(amountText)
  const quantity = input.quantity && input.quantity > 0 ? input.quantity : parsed.quantity
  const unit = input.unit || parsed.unit
  const source: ShoppingListSource = {
    recipeId: input.sourceRecipeId,
    recipeName: input.sourceRecipeName,
    amountText
  }
  return {
    id: `shopping_${input.ingredientId}_${now}`,
    ingredientId: input.ingredientId,
    name: normalizeText(input.name, ingredientById.get(input.ingredientId)?.name || input.ingredientId, 80),
    quantity,
    unit,
    amountText,
    sourceRecipeId: input.sourceRecipeId,
    sourceRecipeName: input.sourceRecipeName,
    sourceRecipeIds: [input.sourceRecipeId],
    sourceRecipeNames: [input.sourceRecipeName],
    sources: [source],
    checked: false,
    createdAt: now,
    updatedAt: now,
    note: normalizeText(input.note, '', 200)
  }
}

function mergeItem(current: ShoppingListItem, input: ShoppingListItemInput, now: number): ShoppingListItem {
  const next = createItem(input, now)
  const sourceExists = current.sources.some((source) => source.recipeId === input.sourceRecipeId)
  const sources = sourceExists
    ? current.sources.map((source) => source.recipeId === input.sourceRecipeId ? next.sources[0] : source)
    : [...current.sources, next.sources[0]]
  const canSum = !sourceExists && current.unit === next.unit
  return {
    ...current,
    quantity: canSum ? Math.min(MAX_QUANTITY, current.quantity + next.quantity) : current.quantity,
    amountText: sources.map((source) => source.amountText).join(' + '),
    sourceRecipeIds: Array.from(new Set(sources.map((source) => source.recipeId))),
    sourceRecipeNames: Array.from(new Set(sources.map((source) => source.recipeName))),
    sources,
    checked: false,
    updatedAt: now,
    note: current.note || next.note
  }
}

export async function readShoppingListItems(): Promise<ShoppingListResult<ShoppingListItem[]>> {
  const collection = readCollection()
  return collection.ok ? { ok: true, data: collection.data.items } : collection
}

export async function addShoppingListItems(
  inputs: ShoppingListItemInput[],
  preference?: UserPreference,
  now = Date.now()
): Promise<ShoppingListResult<AddShoppingListSummary>> {
  const collection = readCollection()
  if (!collection.ok) return collection
  const activePreference = preference || await readUserProfile()
  const validInputs = inputs.filter((input) => (
    Boolean(input.ingredientId)
    && Boolean(input.sourceRecipeId)
    && Boolean(input.sourceRecipeName)
    && ingredientById.has(input.ingredientId)
  ))
  if (validInputs.length === 0) {
    return failure('SHOPPING_LIST_INVALID_INPUT', '请选择至少一种仍需准备的食材。')
  }
  const items = [...collection.data.items]
  const blockedNames: string[] = []
  let addedCount = 0
  let mergedCount = 0
  validInputs.forEach((input, index) => {
    if (isBlockedByAllergen(input.ingredientId, activePreference)) {
      blockedNames.push(input.name || ingredientById.get(input.ingredientId)?.name || input.ingredientId)
      return
    }
    const existingIndex = items.findIndex((item) => item.ingredientId === input.ingredientId)
    if (existingIndex >= 0) {
      items[existingIndex] = mergeItem(items[existingIndex], input, now + index)
      mergedCount += 1
    } else {
      items.unshift(createItem(input, now + index))
      addedCount += 1
    }
  })
  if (addedCount === 0 && mergedCount === 0 && blockedNames.length > 0) {
    return failure('SHOPPING_LIST_ALLERGEN_BLOCKED', `已拦截过敏食材：${blockedNames.join('、')}`)
  }
  const written = writeCollection(items, now)
  return written.ok ? {
    ok: true,
    data: { items: written.data, addedCount, mergedCount, blockedNames: Array.from(new Set(blockedNames)) }
  } : written
}

export async function setShoppingListItemChecked(id: string, checked: boolean, now = Date.now()): Promise<ShoppingListResult<ShoppingListItem>> {
  const collection = readCollection()
  if (!collection.ok) return collection
  const index = collection.data.items.findIndex((item) => item.id === id)
  if (index < 0) return failure('SHOPPING_LIST_ITEM_NOT_FOUND', '没有找到这条购物项。')
  const next = { ...collection.data.items[index], checked, updatedAt: now }
  const items = [...collection.data.items]
  items[index] = next
  const written = writeCollection(items, now)
  return written.ok ? { ok: true, data: next } : written
}

export async function deleteShoppingListItem(id: string, now = Date.now()): Promise<ShoppingListResult<ShoppingListItem[]>> {
  const collection = readCollection()
  if (!collection.ok) return collection
  if (!collection.data.items.some((item) => item.id === id)) {
    return failure('SHOPPING_LIST_ITEM_NOT_FOUND', '没有找到这条购物项。')
  }
  return writeCollection(collection.data.items.filter((item) => item.id !== id), now)
}

export async function clearCompletedShoppingListItems(now = Date.now()): Promise<ShoppingListResult<ShoppingListItem[]>> {
  const collection = readCollection()
  if (!collection.ok) return collection
  return writeCollection(collection.data.items.filter((item) => !item.checked), now)
}

export async function moveCheckedShoppingItemsToPantry(
  drafts: ShoppingListPantryDraft[],
  now = Date.now()
): Promise<ShoppingListResult<ShoppingToPantrySummary>> {
  const collection = readCollection()
  if (!collection.ok) return collection
  const checkedMap = new Map(collection.data.items.filter((item) => item.checked).map((item) => [item.id, item]))
  const selectedDrafts = drafts.filter((draft) => checkedMap.has(draft.shoppingItemId))
  if (selectedDrafts.length === 0) {
    return failure('SHOPPING_LIST_INVALID_INPUT', '请先勾选已经购买的食材。')
  }
  if (new Set(selectedDrafts.map((draft) => draft.shoppingItemId)).size !== selectedDrafts.length) {
    return failure('SHOPPING_LIST_INVALID_INPUT', '购物项重复，请关闭面板后重新确认。')
  }

  const validatedDrafts: Array<ShoppingListPantryDraft & { item: ShoppingListItem }> = []
  for (const draft of selectedDrafts) {
    const item = checkedMap.get(draft.shoppingItemId) as ShoppingListItem
    const quantity = Number(draft.quantity)
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_QUANTITY || !pantryUnitSet.has(draft.unit)) {
      return failure('SHOPPING_LIST_INVALID_INPUT', `${item.name}的数量或单位不正确。`)
    }
    validatedDrafts.push({ ...draft, quantity, item })
  }

  const pantryResult = await readPantryItems()
  if (!pantryResult.ok) return failure('SHOPPING_LIST_PANTRY_FAILED', pantryResult.message)
  const pantryItems: PantryItem[] = []
  const pantrySnapshots = new Map<string, PantryItem>()

  const rollbackPantryChanges = async () => {
    for (const pantryItem of [...pantryItems].reverse()) {
      const snapshot = pantrySnapshots.get(pantryItem.ingredientId)
      if (snapshot) {
        await updatePantryItem(snapshot.id, {
          quantity: snapshot.quantity,
          unit: snapshot.unit,
          expireDate: snapshot.expireDate || '',
          note: snapshot.note,
          status: snapshot.status
        }, now)
      } else {
        await deletePantryItem(pantryItem.id, now)
      }
    }
  }

  for (const draft of validatedDrafts) {
    const item = draft.item
    const existing = pantryResult.data.find((pantry) => (
      pantry.ingredientId === item.ingredientId
      && (pantry.status === 'active' || pantry.status === 'expired')
    ))
    if (existing) pantrySnapshots.set(item.ingredientId, { ...existing })
    const result = await addPantryItem({
      ingredientId: item.ingredientId,
      name: item.name,
      quantity: existing && existing.unit === draft.unit
        ? existing.quantity + draft.quantity
        : draft.quantity,
      unit: draft.unit,
      expireDate: draft.expireDate || existing?.expireDate,
      note: normalizeText(draft.note, `来自购物清单 · ${item.sourceRecipeNames.join('、')}`, 200)
    }, now)
    if (!result.ok) {
      await rollbackPantryChanges()
      return failure('SHOPPING_LIST_PANTRY_FAILED', `${item.name}加入冰箱失败：${result.message}`)
    }
    pantryItems.push(result.data)
  }
  const movedIds = new Set(validatedDrafts.map((draft) => draft.shoppingItemId))
  const shoppingItems = collection.data.items.filter((item) => !movedIds.has(item.id))
  const written = writeCollection(shoppingItems, now)
  if (written.ok) {
    return { ok: true, data: { shoppingItems: written.data, pantryItems } }
  }

  await rollbackPantryChanges()
  return written
}
