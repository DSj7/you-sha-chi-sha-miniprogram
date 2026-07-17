import { STORAGE_KEYS } from '../utils/constants'
import {
  getStorageValue,
  readStorageValue,
  setStorageValue,
  writeStorageValue,
  type StoredCollection,
  type StorageReadResult,
  type StorageMutationResult
} from '../utils/storage'
import type { LocalUserProfile } from '../models/user'
import type { CookingFeedback, CookingHistoryEntry } from '../models/cooking'

const USER_SERVICE_FUNCTION_NAME = 'userService'

export async function getFavoriteRecipeIds(): Promise<string[]> {
  return getStorageValue<string[]>(STORAGE_KEYS.favoriteRecipeIds, [])
}

export async function saveFavoriteRecipeIds(ids: string[]): Promise<void> {
  setStorageValue(STORAGE_KEYS.favoriteRecipeIds, ids)
}

export function readCookingFeedbackCollection():
StorageReadResult<StoredCollection<CookingFeedback>> {
  return readStorageValue<StoredCollection<CookingFeedback>>(STORAGE_KEYS.cookingFeedbackV1)
}

export function writeCookingFeedbackCollection(
  collection: StoredCollection<CookingFeedback>
): StorageMutationResult {
  return writeStorageValue(STORAGE_KEYS.cookingFeedbackV1, collection)
}

export function readCookingHistoryCollection():
StorageReadResult<StoredCollection<CookingHistoryEntry>> {
  return readStorageValue<StoredCollection<CookingHistoryEntry>>(STORAGE_KEYS.cookingHistoryV1)
}

export function writeCookingHistoryCollection(
  collection: StoredCollection<CookingHistoryEntry>
): StorageMutationResult {
  return writeStorageValue(STORAGE_KEYS.cookingHistoryV1, collection)
}

function hasCloudRuntime(): boolean {
  return typeof wx !== 'undefined'
    && Boolean((wx as unknown as { cloud?: { callFunction?: unknown } }).cloud?.callFunction)
}

function normalizeProfileResponse(value: unknown): LocalUserProfile | null {
  const payload = value as {
    ok?: boolean
    data?: unknown
    profile?: unknown
  }

  if (!payload || payload.ok === false) {
    return null
  }

  const profile = payload.data && typeof payload.data === 'object'
    ? (payload.data as { profile?: unknown }).profile
    : payload.profile

  return profile && typeof profile === 'object'
    ? profile as LocalUserProfile
    : null
}

export async function getRemoteUserProfile(): Promise<LocalUserProfile | null> {
  if (!hasCloudRuntime()) {
    return null
  }

  try {
    const cloud = (wx as unknown as {
      cloud: {
        callFunction: (options: {
          name: string
          data?: Record<string, unknown>
        }) => Promise<{ result?: unknown }>
      }
    }).cloud
    const response = await cloud.callFunction({
      name: USER_SERVICE_FUNCTION_NAME,
      data: { action: 'getProfile' }
    })

    return normalizeProfileResponse(response.result)
  } catch (_error) {
    return null
  }
}

export async function saveRemoteUserProfile(profile: LocalUserProfile): Promise<LocalUserProfile | null> {
  if (!hasCloudRuntime()) {
    return null
  }

  try {
    const cloud = (wx as unknown as {
      cloud: {
        callFunction: (options: {
          name: string
          data?: Record<string, unknown>
        }) => Promise<{ result?: unknown }>
      }
    }).cloud
    const response = await cloud.callFunction({
      name: USER_SERVICE_FUNCTION_NAME,
      data: {
        action: 'saveProfile',
        profile
      }
    })

    return normalizeProfileResponse(response.result)
  } catch (_error) {
    return null
  }
}
