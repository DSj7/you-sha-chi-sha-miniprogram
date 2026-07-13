import { STORAGE_KEYS } from '../utils/constants'
import { getStorageValue, setStorageValue } from '../utils/storage'
import type { LocalUserProfile } from '../models/user'

const USER_SERVICE_FUNCTION_NAME = 'userService'

export async function getFavoriteRecipeIds(): Promise<string[]> {
  return getStorageValue<string[]>(STORAGE_KEYS.favoriteRecipeIds, [])
}

export async function saveFavoriteRecipeIds(ids: string[]): Promise<void> {
  setStorageValue(STORAGE_KEYS.favoriteRecipeIds, ids)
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
