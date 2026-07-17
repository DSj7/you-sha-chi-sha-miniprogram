export type StorageFailureCode =
  | 'STORAGE_READ_FAILED'
  | 'STORAGE_WRITE_FAILED'
  | 'STORAGE_REMOVE_FAILED'

export type StorageReadResult<T> = {
  ok: true
  exists: true
  value: T
} | {
  ok: true
  exists: false
} | {
  ok: false
  exists: false
  error: 'STORAGE_READ_FAILED'
}

export type StorageMutationResult = {
  ok: true
} | {
  ok: false
  error: 'STORAGE_WRITE_FAILED' | 'STORAGE_REMOVE_FAILED'
}

export interface StoredCollection<T> {
  version: 1
  updatedAt: number
  items: T[]
}

function hasStoredKey(key: string): boolean | undefined {
  const getStorageInfoSync = (wx as unknown as {
    getStorageInfoSync?: () => { keys?: string[] }
  }).getStorageInfoSync

  if (typeof getStorageInfoSync !== 'function') {
    return undefined
  }

  const info = getStorageInfoSync()
  return Array.isArray(info.keys) ? info.keys.includes(key) : undefined
}

export function readStorageValue<T>(key: string): StorageReadResult<T> {
  try {
    const value = wx.getStorageSync(key) as T | ''

    if (value === '' && hasStoredKey(key) !== true) {
      return { ok: true, exists: false }
    }

    return { ok: true, exists: true, value: value as T }
  } catch (_error) {
    return {
      ok: false,
      exists: false,
      error: 'STORAGE_READ_FAILED'
    }
  }
}

export function writeStorageValue<T>(key: string, value: T): StorageMutationResult {
  try {
    wx.setStorageSync(key, value)
    return { ok: true }
  } catch (_error) {
    return {
      ok: false,
      error: 'STORAGE_WRITE_FAILED'
    }
  }
}

export function removeStorageValue(key: string): StorageMutationResult {
  try {
    wx.removeStorageSync(key)
    return { ok: true }
  } catch (_error) {
    return {
      ok: false,
      error: 'STORAGE_REMOVE_FAILED'
    }
  }
}

export function getStorageValue<T>(key: string, fallback: T): T {
  const result = readStorageValue<T>(key)
  return result.ok && result.exists && (result.value as unknown) !== ''
    ? result.value
    : fallback
}

export function setStorageValue<T>(key: string, value: T): void {
  writeStorageValue(key, value)
}
