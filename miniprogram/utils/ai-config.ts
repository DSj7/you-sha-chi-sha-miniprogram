import type { AiMode } from '../models/ai'
import { STORAGE_KEYS } from './constants'
import { getStorageValue, setStorageValue } from './storage'

export const DEFAULT_AI_MODE: AiMode = 'cloud'
export const AI_RECOMMEND_FUNCTION_NAME = 'aiRecommend'

export function getAiMode(): AiMode {
  const value = getStorageValue<string>(STORAGE_KEYS.aiMode, DEFAULT_AI_MODE)
  return value === 'mock' || value === 'cloud' ? value : DEFAULT_AI_MODE
}

export function setAiMode(mode: AiMode): void {
  setStorageValue(STORAGE_KEYS.aiMode, mode)
}

export function hasCloudAiRuntime(): boolean {
  const maybeWx = wx as unknown as {
    cloud?: {
      callFunction?: (options: {
        name: string
        data?: Record<string, unknown>
      }) => Promise<{ result?: unknown }>
    }
  }

  return typeof maybeWx.cloud?.callFunction === 'function'
}
