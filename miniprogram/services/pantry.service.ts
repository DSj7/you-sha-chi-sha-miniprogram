import {
  PANTRY_UNITS,
  type PantryItem,
  type PantryItemInput,
  type PantryItemStatus,
  type PantryItemUpdate,
  type PantryUnit
} from '../models/pantry'
import { mockIngredients } from '../mock/ingredients'
import { STORAGE_KEYS } from '../utils/constants'
import { getExpiryInfo, normalizeExpireDate } from '../utils/expiry'
import { migrateV2Storage, V2_COLLECTION_VERSION } from '../utils/storage-migration'
import {
  readStorageValue,
  writeStorageValue,
  type StoredCollection
} from '../utils/storage'

export type PantryServiceError =
  | 'PANTRY_READ_FAILED'
  | 'PANTRY_INVALID_DATA'
  | 'PANTRY_WRITE_FAILED'
  | 'PANTRY_ITEM_NOT_FOUND'
  | 'PANTRY_INVALID_INPUT'

export type PantryResult<T> = {
  ok: true
  data: T
} | {
  ok: false
  error: PantryServiceError
  message: string
}

export interface PantryReadOptions {
  includeInactive?: boolean
  now?: Date
}

const INGREDIENT_BY_ID = new Map(mockIngredients.map((ingredient) => [ingredient.id, ingredient]))
const UNIT_SET = new Set<string>(PANTRY_UNITS)
const MAX_ITEMS = 500
const MAX_QUANTITY = 1000000

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback
}

function normalizeText(value: unknown, fallback = '', limit = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, limit) : fallback
}

function timestampToDate(value: unknown): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined
  }

  const date = new Date(value)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function normalizeStatus(value: unknown): PantryItemStatus {
  if (value === 'used' || value === 'consumed') return 'used'
  if (value === 'deleted') return 'deleted'
  if (value === 'expired') return 'expired'
  return 'active'
}

function normalizeUnit(value: unknown): PantryUnit {
  return typeof value === 'string' && UNIT_SET.has(value) ? value as PantryUnit : '份'
}

export function normalizePantryItem(value: unknown, now = new Date()): PantryItem | null {
  if (!isRecord(value)) {
    return null
  }

  const ingredientId = normalizeText(value.ingredientId, '', 120)
  const id = normalizeText(value.id, '', 160)
  const ingredient = INGREDIENT_BY_ID.get(ingredientId)
  const quantity = finiteNumber(value.quantity, -1)

  if (!id || !ingredientId || quantity < 0 || quantity > MAX_QUANTITY) {
    return null
  }

  const addedAt = finiteNumber(value.addedAt, finiteNumber(value.createdAt, 0))
  const updatedAt = finiteNumber(value.updatedAt, addedAt)
  const expireDate = normalizeExpireDate(value.expireDate) || timestampToDate(value.expiresAt)
  let status = normalizeStatus(value.status)
  const expiryLevel = getExpiryInfo(expireDate, now).level

  if (status === 'active' && expiryLevel === 'expired') {
    status = 'expired'
  } else if (status === 'expired' && expiryLevel !== 'expired') {
    status = 'active'
  }

  if (quantity === 0 && status === 'active') {
    status = 'used'
  }

  return {
    id,
    ingredientId,
    name: normalizeText(value.name, ingredient?.name || ingredientId, 80) || ingredient?.name || ingredientId,
    quantity,
    unit: normalizeUnit(value.unit),
    expireDate,
    addedAt,
    updatedAt,
    note: normalizeText(value.note, '', 200),
    status
  }
}

function failure<T>(error: PantryServiceError, message: string): PantryResult<T> {
  return { ok: false, error, message }
}

function activeForLegacy(item: PantryItem): boolean {
  return item.status === 'active' && item.quantity > 0
}

function mirrorSelectedIngredientIds(items: PantryItem[]): boolean {
  const ids = Array.from(new Set(items.filter(activeForLegacy).map((item) => item.ingredientId)))
  return writeStorageValue(STORAGE_KEYS.selectedIngredientIds, ids).ok
}

function readCollection(now = new Date()): PantryResult<StoredCollection<PantryItem>> {
  const migration = migrateV2Storage({ now: now.getTime() })
  if (!migration.ok) {
    const error = migration.status === 'read-failed'
      ? 'PANTRY_READ_FAILED'
      : migration.status === 'write-failed'
        ? 'PANTRY_WRITE_FAILED'
        : 'PANTRY_INVALID_DATA'
    return failure(error, '库存数据暂时无法读取，请稍后重试。')
  }

  const stored = readStorageValue<unknown>(STORAGE_KEYS.pantryItemsV1)
  if (!stored.ok) {
    return failure('PANTRY_READ_FAILED', '库存数据暂时无法读取，请稍后重试。')
  }

  if (!stored.exists || !isRecord(stored.value) || !Array.isArray(stored.value.items)) {
    return failure('PANTRY_INVALID_DATA', '库存数据需要恢复，请重试。')
  }

  const items: PantryItem[] = []
  for (const value of stored.value.items.slice(0, MAX_ITEMS)) {
    const normalized = normalizePantryItem(value, now)
    if (!normalized) {
      return failure('PANTRY_INVALID_DATA', '库存中有一条记录无法识别，请重试。')
    }
    items.push(normalized)
  }

  return {
    ok: true,
    data: {
      version: V2_COLLECTION_VERSION,
      updatedAt: finiteNumber(stored.value.updatedAt, 0),
      items
    }
  }
}

function writeCollection(items: PantryItem[], now: number): PantryResult<PantryItem[]> {
  const collection: StoredCollection<PantryItem> = {
    version: V2_COLLECTION_VERSION,
    updatedAt: now,
    items: items.slice(0, MAX_ITEMS)
  }

  if (!writeStorageValue(STORAGE_KEYS.pantryItemsV1, collection).ok) {
    return failure('PANTRY_WRITE_FAILED', '没有保存成功，请保留当前内容并重试。')
  }

  if (!mirrorSelectedIngredientIds(collection.items)) {
    return failure('PANTRY_WRITE_FAILED', '库存已保存在本机，推荐清单同步失败，请重试。')
  }

  return { ok: true, data: collection.items }
}

export async function readPantryItems(
  options: PantryReadOptions = {}
): Promise<PantryResult<PantryItem[]>> {
  const now = options.now || new Date()
  const collection = readCollection(now)
  if (!collection.ok) {
    return collection
  }

  if (!mirrorSelectedIngredientIds(collection.data.items)) {
    return failure('PANTRY_WRITE_FAILED', '库存已读取，但推荐清单同步失败，请重试。')
  }

  return {
    ok: true,
    data: options.includeInactive
      ? collection.data.items
      : collection.data.items.filter((item) => item.status === 'active' || item.status === 'expired')
  }
}

export async function addPantryItem(
  input: PantryItemInput,
  now = Date.now()
): Promise<PantryResult<PantryItem>> {
  const ingredient = INGREDIENT_BY_ID.get(input.ingredientId)
  const quantity = Number(input.quantity)
  const expireDate = input.expireDate ? normalizeExpireDate(input.expireDate) : undefined

  if (!ingredient || !Number.isFinite(quantity) || quantity <= 0 || quantity > MAX_QUANTITY) {
    return failure('PANTRY_INVALID_INPUT', '请选择食材，并填写大于 0 的数量。')
  }
  if (input.expireDate && !expireDate) {
    return failure('PANTRY_INVALID_INPUT', '保质期日期格式不正确。')
  }

  const collection = readCollection(new Date(now))
  if (!collection.ok) return collection

  const existingIndex = collection.data.items.findIndex((item) => (
    item.ingredientId === input.ingredientId
    && (item.status === 'active' || item.status === 'expired')
  ))
  const base: PantryItem = existingIndex >= 0
    ? collection.data.items[existingIndex]
    : {
      id: `pantry_${input.ingredientId}_${now}`,
      ingredientId: input.ingredientId,
      name: input.name?.trim() || ingredient.name,
      quantity: 0,
      unit: input.unit,
      addedAt: now,
      updatedAt: now,
      note: '',
      status: 'active'
    }
  const next: PantryItem = {
    ...base,
    name: input.name?.trim() || ingredient.name,
    quantity,
    unit: normalizeUnit(input.unit),
    expireDate,
    note: normalizeText(input.note, '', 200),
    updatedAt: now,
    status: getExpiryInfo(expireDate, new Date(now)).level === 'expired' ? 'expired' : 'active'
  }
  const items = [...collection.data.items]
  if (existingIndex >= 0) items[existingIndex] = next
  else items.unshift(next)

  const result = writeCollection(items, now)
  return result.ok ? { ok: true, data: next } : result
}

export async function updatePantryItem(
  id: string,
  updates: PantryItemUpdate,
  now = Date.now()
): Promise<PantryResult<PantryItem>> {
  const collection = readCollection(new Date(now))
  if (!collection.ok) return collection

  const index = collection.data.items.findIndex((item) => item.id === id)
  if (index < 0) {
    return failure('PANTRY_ITEM_NOT_FOUND', '没有找到这条库存记录。')
  }

  const current = collection.data.items[index]
  const quantity = updates.quantity === undefined ? current.quantity : Number(updates.quantity)
  const expireDate = updates.expireDate === undefined
    ? current.expireDate
    : updates.expireDate
      ? normalizeExpireDate(updates.expireDate)
      : undefined

  if (!Number.isFinite(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
    return failure('PANTRY_INVALID_INPUT', '数量需要是 0 到 1000000 之间的数字。')
  }
  if (updates.expireDate && !expireDate) {
    return failure('PANTRY_INVALID_INPUT', '保质期日期格式不正确。')
  }

  let status = updates.status || current.status
  if (quantity === 0 && status !== 'deleted') status = 'used'
  if (status === 'active' || status === 'expired') {
    status = getExpiryInfo(expireDate, new Date(now)).level === 'expired' ? 'expired' : 'active'
  }

  const next: PantryItem = {
    ...current,
    quantity,
    unit: updates.unit ? normalizeUnit(updates.unit) : current.unit,
    expireDate,
    note: updates.note === undefined ? current.note : normalizeText(updates.note, '', 200),
    status,
    updatedAt: now
  }
  const items = [...collection.data.items]
  items[index] = next
  const result = writeCollection(items, now)
  return result.ok ? { ok: true, data: next } : result
}

export async function markPantryItemUsed(id: string, now = Date.now()): Promise<PantryResult<PantryItem>> {
  return updatePantryItem(id, { status: 'used', quantity: 0 }, now)
}

export async function deletePantryItem(id: string, now = Date.now()): Promise<PantryResult<PantryItem>> {
  return updatePantryItem(id, { status: 'deleted' }, now)
}

export async function syncPantryWithSelectedIngredientIds(
  ingredientIds: string[],
  now = Date.now()
): Promise<PantryResult<PantryItem[]>> {
  const selectedIds = Array.from(new Set(ingredientIds.filter((id) => INGREDIENT_BY_ID.has(id))))
  const selectedSet = new Set(selectedIds)
  const collection = readCollection(new Date(now))
  if (!collection.ok) return collection

  const items = collection.data.items.map((item) => {
    if ((item.status === 'active' || item.status === 'expired') && !selectedSet.has(item.ingredientId)) {
      return { ...item, status: 'deleted' as const, updatedAt: now }
    }
    return item
  })
  const activeIds = new Set(items
    .filter((item) => item.status === 'active' || item.status === 'expired')
    .map((item) => item.ingredientId))

  for (const ingredientId of selectedIds) {
    if (activeIds.has(ingredientId)) continue
    const ingredient = INGREDIENT_BY_ID.get(ingredientId)
    if (!ingredient) continue
    items.unshift({
      id: `pantry_${ingredientId}_${now}`,
      ingredientId,
      name: ingredient.name,
      quantity: 1,
      unit: '份',
      addedAt: now,
      updatedAt: now,
      note: '',
      status: 'active'
    })
  }

  return writeCollection(items, now)
}

export async function getRecommendationPantryItems(now = new Date()): Promise<PantryItem[]> {
  const result = await readPantryItems({ now })
  return result.ok
    ? result.data.filter((item) => item.status === 'active' && item.quantity > 0)
    : []
}
