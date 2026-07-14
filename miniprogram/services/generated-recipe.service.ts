import type {
  ApiResponse,
  GenerateRecipeInput,
  GeneratedRecipeResult,
  RecipeValidationIssue
} from '../models/ai'
import { getAllIngredients } from './ingredient.service'
import {
  AI_GATEWAY_FUNCTION_NAME,
  hasCloudAiRuntime
} from '../utils/ai-config'

const GENERATE_TIMEOUT_MS = 60000

function requestFailure(error: unknown): { error: string; message: string } {
  const message = error instanceof Error
    ? error.message
    : error && typeof error === 'object' && typeof (error as { errMsg?: unknown }).errMsg === 'string'
      ? (error as { errMsg: string }).errMsg
      : String(error || '')

  if (message === 'AI_TIMEOUT') {
    return { error: 'AI_TIMEOUT', message: 'AI 生成超时' }
  }

  if (/network|request:fail|socket|dns|网络|断网/i.test(message)) {
    return { error: 'NETWORK_ERROR', message: message || '网络请求失败' }
  }

  if (/cloud|function|env|云函数|云环境|not initialized/i.test(message)) {
    return { error: 'CLOUD_UNAVAILABLE', message: message || 'AI 云函数请求失败' }
  }

  return { error: 'AI_UNAVAILABLE', message: message || 'AI 服务暂时不可用' }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<T>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs)
  })

  return Promise.race([promise, timeout]).finally(() => {
    if (timer) {
      clearTimeout(timer)
    }
  })
}

function normalizeValidationIssues(value: unknown): RecipeValidationIssue[] | undefined {
  if (!Array.isArray(value)) {
    return undefined
  }

  const issues = value
    .map((item) => {
      const raw = item as Partial<RecipeValidationIssue>
      return {
        code: typeof raw.code === 'string' ? raw.code : '',
        message: typeof raw.message === 'string' ? raw.message : '',
        path: typeof raw.path === 'string' ? raw.path : undefined
      }
    })
    .filter((item) => item.code && item.message)

  return issues.length > 0 ? issues : undefined
}

function normalizeGenerateResponse(value: unknown): ApiResponse<GeneratedRecipeResult> {
  const payload = value as {
    ok?: boolean
    data?: unknown
    error?: string
    message?: string
    requestId?: string
    validationIssues?: unknown
  }

  if (!payload || payload.ok === false) {
    return {
      ok: false,
      error: payload?.error || 'AI_UNAVAILABLE',
      message: payload?.message,
      requestId: payload?.requestId,
      validationIssues: normalizeValidationIssues(payload?.validationIssues)
    }
  }

  const data = payload.data as Partial<GeneratedRecipeResult> | undefined
  if (!data || typeof data.generatedRecipeId !== 'string' || !data.recipe || typeof data.recipe !== 'object') {
    return {
      ok: false,
      error: 'AI_BAD_RESPONSE',
      message: 'AI 生成结果格式无效',
      requestId: payload.requestId
    }
  }

  return {
    ok: true,
    data: data as GeneratedRecipeResult,
    message: payload.message,
    requestId: payload.requestId
  }
}

export async function generateRecipe(
  input: GenerateRecipeInput
): Promise<ApiResponse<GeneratedRecipeResult>> {
  if (!hasCloudAiRuntime()) {
    return {
      ok: false,
      error: 'CLOUD_UNAVAILABLE',
      message: 'AI 云函数当前不可用'
    }
  }

  const ingredients = await getAllIngredients()
  const ingredientCatalog = ingredients.map((ingredient) => ({
    id: ingredient.id,
    name: ingredient.name,
    aliases: ingredient.aliases,
    isSeasoning: ingredient.isSeasoning,
    allergenTags: ingredient.allergenTags
  }))

  try {
    const cloud = (wx as unknown as {
      cloud: {
        callFunction: (options: {
          name: string
          data?: Record<string, unknown>
        }) => Promise<{ result?: unknown }>
      }
    }).cloud

    const response = await withTimeout(
      cloud.callFunction({
        name: AI_GATEWAY_FUNCTION_NAME,
        data: {
          action: 'generateRecipe',
          ...input,
          ingredientCatalog
        }
      }),
      GENERATE_TIMEOUT_MS
    )

    return normalizeGenerateResponse(response.result)
  } catch (error) {
    return {
      ok: false,
      ...requestFailure(error)
    }
  }
}
