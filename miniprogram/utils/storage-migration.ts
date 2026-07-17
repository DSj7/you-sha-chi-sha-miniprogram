import type { PantryItem } from '../models/pantry'
import { mockIngredients } from '../mock/ingredients'
import { STORAGE_KEYS } from './constants'
import {
  readStorageValue,
  writeStorageValue,
  type StoredCollection
} from './storage'

export const V2_SCHEMA_VERSION = 1
export const V2_COLLECTION_VERSION = 1

const KNOWN_INGREDIENT_IDS = new Set(mockIngredients.map((ingredient) => ingredient.id))
const INGREDIENT_BY_ID = new Map(mockIngredients.map((ingredient) => [ingredient.id, ingredient]))

export type V2StorageMigrationStatus =
  | 'migrated'
  | 'already-current'
  | 'invalid-existing-data'
  | 'unsupported-newer-version'
  | 'read-failed'
  | 'write-failed'

export interface V2StorageMigrationResult {
  ok: boolean
  status: V2StorageMigrationStatus
  migratedItemCount: number
}

export interface V2StorageMigrationOptions {
  now?: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isStoredPantryItem(value: unknown): boolean {
  if (!isRecord(value)) {
    return false
  }

  return typeof value.id === 'string'
    && value.id === value.id.trim()
    && value.id.length > 0
    && value.id.length <= 160
    && typeof value.ingredientId === 'string'
    && value.ingredientId === value.ingredientId.trim()
    && value.ingredientId.length > 0
    && value.ingredientId.length <= 120
    && isFiniteNumber(value.quantity)
    && value.quantity >= 0
    && value.quantity <= 1000000
    && typeof value.unit === 'string'
    && value.unit === value.unit.trim()
    && value.unit.length > 0
    && value.unit.length <= 20
    && (
      value.status === 'available'
      || value.status === 'low'
      || value.status === 'consumed'
      || value.status === 'active'
      || value.status === 'used'
      || value.status === 'expired'
      || value.status === 'deleted'
    )
    && (
      (isFiniteNumber(value.createdAt) && value.createdAt >= 0)
      || (isFiniteNumber(value.addedAt) && value.addedAt >= 0)
    )
    && isFiniteNumber(value.updatedAt)
    && value.updatedAt >= 0
    && (value.purchasedAt === undefined || (isFiniteNumber(value.purchasedAt) && value.purchasedAt >= 0))
    && (value.expiresAt === undefined || (isFiniteNumber(value.expiresAt) && value.expiresAt >= 0))
    && (value.expireDate === undefined || typeof value.expireDate === 'string')
    && (value.name === undefined || typeof value.name === 'string')
    && (value.note === undefined || typeof value.note === 'string')
}

function isPantryCollection(value: unknown): value is StoredCollection<unknown> {
  return isRecord(value)
    && value.version === V2_COLLECTION_VERSION
    && isFiniteNumber(value.updatedAt)
    && value.updatedAt >= 0
    && Array.isArray(value.items)
    && value.items.every(isStoredPantryItem)
}

function normalizeLegacyIngredientIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return Array.from(new Set(
    value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => Boolean(item) && KNOWN_INGREDIENT_IDS.has(item))
  )).slice(0, 500)
}

function createLegacyPantryItem(ingredientId: string, now: number): PantryItem {
  const ingredient = INGREDIENT_BY_ID.get(ingredientId)

  return {
    id: `pantry_${ingredientId}`,
    ingredientId,
    name: ingredient?.name || ingredientId,
    quantity: 1,
    unit: '份',
    status: 'active',
    addedAt: now,
    updatedAt: now,
    note: ''
  }
}

function migrationFailure(status: V2StorageMigrationStatus): V2StorageMigrationResult {
  return {
    ok: false,
    status,
    migratedItemCount: 0
  }
}

function persistSchemaVersion(): boolean {
  return writeStorageValue(STORAGE_KEYS.v2SchemaVersion, V2_SCHEMA_VERSION).ok
}

export function migrateV2Storage(
  options: V2StorageMigrationOptions = {}
): V2StorageMigrationResult {
  const now = isFiniteNumber(options.now) && options.now >= 0 ? options.now : Date.now()
  const schemaResult = readStorageValue<unknown>(STORAGE_KEYS.v2SchemaVersion)

  if (!schemaResult.ok) {
    return migrationFailure('read-failed')
  }

  if (schemaResult.exists) {
    if (!isFiniteNumber(schemaResult.value)
      || !Number.isInteger(schemaResult.value)
      || schemaResult.value < 0) {
      return migrationFailure('invalid-existing-data')
    }

    if (schemaResult.value > V2_SCHEMA_VERSION) {
      return migrationFailure('unsupported-newer-version')
    }
  }

  const pantryResult = readStorageValue<unknown>(STORAGE_KEYS.pantryItemsV1)

  if (!pantryResult.ok) {
    return migrationFailure('read-failed')
  }

  if (pantryResult.exists) {
    if (!isPantryCollection(pantryResult.value)) {
      return migrationFailure('invalid-existing-data')
    }

    if (!persistSchemaVersion()) {
      return migrationFailure('write-failed')
    }

    return {
      ok: true,
      status: 'already-current',
      migratedItemCount: 0
    }
  }

  const legacyResult = readStorageValue<unknown>(STORAGE_KEYS.selectedIngredientIds)

  if (!legacyResult.ok) {
    return migrationFailure('read-failed')
  }

  if (legacyResult.exists && !Array.isArray(legacyResult.value)) {
    return migrationFailure('invalid-existing-data')
  }

  const legacyIds = normalizeLegacyIngredientIds(
    legacyResult.exists ? legacyResult.value : []
  )
  const collection: StoredCollection<PantryItem> = {
    version: V2_COLLECTION_VERSION,
    updatedAt: now,
    items: legacyIds.map((ingredientId) => createLegacyPantryItem(ingredientId, now))
  }
  const pantryWrite = writeStorageValue(STORAGE_KEYS.pantryItemsV1, collection)

  if (!pantryWrite.ok || !persistSchemaVersion()) {
    return migrationFailure('write-failed')
  }

  return {
    ok: true,
    status: 'migrated',
    migratedItemCount: collection.items.length
  }
}
