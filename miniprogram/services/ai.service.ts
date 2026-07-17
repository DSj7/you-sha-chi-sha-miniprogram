import type {
  AiChatRequest,
  AiChatResponse,
  AiMode,
  AiRecommendation,
  AiRecommendationCandidate,
  AiRecommendationRequest,
  AiRecommendationServiceInput,
  ApiResponse,
  RecognizedIngredient
} from '../models/ai'
import type { RecipeRecommendation } from '../models/recommendation'
import type { RecipeSubstitution } from '../models/substitution'
import type { UserPreference } from '../models/user'
import {
  AI_GATEWAY_FUNCTION_NAME,
  getAiMode,
  hasCloudAiRuntime
} from '../utils/ai-config'
import {
  filterSafeSubstituteSuggestions,
  substitutionChefSummary
} from '../utils/substitution'

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }

  return Math.max(0, Math.min(1, value))
}

const DEFAULT_RECOGNIZE_TIMEOUT_MS = 30000
const DEFAULT_CHAT_TIMEOUT_MS = 45000
const DEFAULT_RECOMMEND_TIMEOUT_MS = 30000

function requestFailure(error: unknown): { error: string; message: string } {
  const message = error instanceof Error
    ? error.message
    : error && typeof error === 'object' && typeof (error as { errMsg?: unknown }).errMsg === 'string'
      ? (error as { errMsg: string }).errMsg
      : String(error || '')

  if (message === 'AI_TIMEOUT') {
    return { error: 'AI_TIMEOUT', message: 'AI cloud function request timed out' }
  }

  if (/network|request:fail|socket|dns|网络|断网/i.test(message)) {
    return { error: 'NETWORK_ERROR', message: message || 'network request failed' }
  }

  if (/cloud|function|env|云函数|云环境|not initialized/i.test(message)) {
    return { error: 'CLOUD_UNAVAILABLE', message: message || 'cloud function unavailable' }
  }

  return { error: 'AI_UNAVAILABLE', message: message || 'AI request failed' }
}

interface RecognizeIngredientsInput {
  imageFileId?: string
  text?: string
  timeoutMs?: number
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<T>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('AI_TIMEOUT'))
    }, timeoutMs)
  })

  return Promise.race([promise, timeout]).finally(() => {
    if (timer) {
      clearTimeout(timer)
    }
  })
}

function normalizeRecognizedIngredients(value: unknown): ApiResponse<RecognizedIngredient[]> {
  const payload = value as {
    ok?: boolean
    data?: unknown
    ingredients?: unknown
    error?: string
    message?: string
    requestId?: string
  }

  if (payload && payload.ok === false) {
    return {
      ok: false,
      error: payload.error || 'AI_CLOUD_ERROR',
      message: payload.message,
      requestId: payload.requestId
    }
  }

  const rawItems = payload?.data && Array.isArray((payload.data as { ingredients?: unknown }).ingredients)
    ? (payload.data as { ingredients: unknown[] }).ingredients
    : Array.isArray(payload?.ingredients)
      ? payload.ingredients
      : Array.isArray(value)
        ? value
        : []

  const data = rawItems
    .map((item) => {
      const raw = item as Partial<RecognizedIngredient>
      return {
        name: typeof raw.name === 'string' ? raw.name.trim() : '',
        ingredientId: typeof raw.ingredientId === 'string' ? raw.ingredientId : undefined,
        confidence: clampConfidence(typeof raw.confidence === 'number' ? raw.confidence : 0),
        aliases: Array.isArray(raw.aliases)
          ? raw.aliases.filter((alias): alias is string => typeof alias === 'string' && alias.trim().length > 0)
          : []
      }
    })
    .filter((item) => item.name)

  return {
    ok: true,
    data,
    message: payload?.message,
    requestId: payload?.requestId
  }
}

function normalizeChatResponse(value: unknown): ApiResponse<AiChatResponse> {
  const payload = value as {
    ok?: boolean
    data?: unknown
    reply?: unknown
    error?: string
    message?: string
    requestId?: string
  }

  if (payload && payload.ok === false) {
    return {
      ok: false,
      error: payload.error || 'AI_CLOUD_ERROR',
      message: payload.message,
      requestId: payload.requestId
    }
  }

  const reply = payload?.data && typeof (payload.data as { reply?: unknown }).reply === 'string'
    ? (payload.data as { reply: string }).reply
    : typeof payload?.reply === 'string'
      ? payload.reply
      : ''

  if (!reply.trim()) {
    return {
      ok: false,
      error: 'AI_EMPTY_RESPONSE',
      message: 'AI response has no valid reply',
      requestId: payload?.requestId
    }
  }

  return {
    ok: true,
    data: {
      reply: reply.trim(),
      source: 'cloud'
    },
    message: payload?.message,
    requestId: payload?.requestId
  }
}

function toCandidate(item: RecipeRecommendation): AiRecommendationCandidate {
  const ingredientNameMap = new Map(
    item.recipe.ingredients.map((ingredient) => [ingredient.ingredientId, ingredient.name])
  )

  const namesFromIds = (ids: string[]): string[] => ids.map((id) => ingredientNameMap.get(id) || id)

  return {
    recipeId: item.recipe.id,
    name: item.recipe.name,
    description: item.recipe.description,
    tags: item.recipe.tags,
    timeMinutes: item.recipe.timeMinutes,
    difficulty: item.recipe.difficulty,
    matchScore: item.matchScore,
    matchRate: item.matchRate,
    matchedIngredientIds: item.matchedIngredientIds,
    matchedIngredientNames: namesFromIds(item.matchedIngredientIds),
    missingRequiredIngredientIds: item.missingRequiredIngredientIds,
    missingRequiredIngredientNames: namesFromIds(item.missingRequiredIngredientIds),
    missingSeasoningIds: item.missingSeasoningIds,
    missingSeasoningNames: namesFromIds(item.missingSeasoningIds)
  }
}

export function toAiRecommendationCandidates(items: RecipeRecommendation[]): AiRecommendationCandidate[] {
  return items.map(toCandidate)
}

function buildMockReason(candidate: AiRecommendationCandidate, selectedCount: number): string {
  if (selectedCount === 0) {
    return `${candidate.name}热度和口碑都比较稳，适合先作为今天的备选。`
  }

  if (candidate.missingRequiredIngredientIds.length === 0) {
    return `${candidate.name}的主要食材已经齐了，时间和难度也适合直接安排。`
  }

  return `${candidate.name}已命中 ${candidate.matchedIngredientIds.length} 种食材，补齐缺少主料后会更顺手。`
}

function joinNames(names: string[]): string {
  return names.length > 0 ? names.join('、') : ''
}

function buildAlternativeSuggestions(
  missingRequiredIngredientNames: string[],
  missingSeasoningNames: string[]
): string[] {
  const suggestions: string[] = []

  if (missingRequiredIngredientNames.length > 0) {
    suggestions.push(`缺少${joinNames(missingRequiredIngredientNames)}时，优先选同类口感或同类蛋白食材替代。`)
  }

  if (missingSeasoningNames.length > 0) {
    suggestions.push(`缺少${joinNames(missingSeasoningNames)}时，可先用盐、生抽、食用油等基础调味调整。`)
  }

  if (suggestions.length === 0) {
    suggestions.push('主要食材基本齐，可以按原菜谱做，按口味微调调味料。')
  }

  return suggestions
}

function buildLocalAlternativeSuggestions(item: RecipeRecommendation): string[] {
  const suggestions = item.substituteSuggestions || []

  if (suggestions.length > 0) {
    return suggestions.map(substitutionChefSummary)
  }

  return buildAlternativeSuggestions([], [])
}

function getMockRecommendations(input: AiRecommendationServiceInput): ApiResponse<AiRecommendation[]> {
  const items = [...input.candidates]
    .sort((a, b) => {
      const missingGap = a.missingRequiredIngredientIds.length - b.missingRequiredIngredientIds.length
      if (missingGap !== 0) {
        return missingGap
      }

      const scoreGap = b.matchScore - a.matchScore
      if (scoreGap !== 0) {
        return scoreGap
      }

      return a.recipeId.localeCompare(b.recipeId)
    })
    .map((candidate, index) => ({
      recipeId: candidate.recipeId,
      rank: index + 1,
      reason: buildMockReason(candidate, input.selectedIngredientIds.length),
      alternativeSuggestions: buildAlternativeSuggestions(
        candidate.missingRequiredIngredientNames,
        candidate.missingSeasoningNames
      ),
      confidence: clampConfidence((candidate.matchScore || candidate.matchRate || 60) / 100),
      tags: candidate.tags.slice(0, 3)
    }))

  return {
    ok: true,
    data: items,
    message: 'mock ai recommendations'
  }
}

function normalizeAiSubstituteSuggestions(value: unknown): RecipeSubstitution[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.map((item): RecipeSubstitution => {
    const raw = item as Partial<RecipeSubstitution>
    return {
      missingIngredientId: typeof raw.missingIngredientId === 'string' ? raw.missingIngredientId : '',
      missingIngredientName: typeof raw.missingIngredientName === 'string' ? raw.missingIngredientName.trim() : '',
      substituteIngredientIds: Array.isArray(raw.substituteIngredientIds)
        ? raw.substituteIngredientIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [],
      substituteText: typeof raw.substituteText === 'string' ? raw.substituteText.trim() : '',
      explanation: typeof raw.explanation === 'string' ? raw.explanation.trim() : '',
      impact: typeof raw.impact === 'string' ? raw.impact.trim() : '',
      source: 'ai' as const,
      risk: raw.risk === 'high' || raw.risk === 'medium' ? raw.risk : 'low'
    }
  }).filter((item) => (
    item.missingIngredientId
    && item.missingIngredientName
    && item.substituteText
    && item.explanation
    && item.impact
  ))
}

function normalizeCloudData(value: unknown): ApiResponse<AiRecommendation[]> {
  const payload = value as {
    ok?: boolean
    data?: unknown
    recommendations?: unknown
    error?: string
    message?: string
    requestId?: string
  }

  if (payload && payload.ok === false) {
    return {
      ok: false,
      error: payload.error || 'AI_CLOUD_ERROR',
      message: payload.message,
      requestId: payload.requestId
    }
  }

  const rawItems = Array.isArray(payload?.data)
    ? payload.data
    : payload?.data && Array.isArray((payload.data as { recommendations?: unknown }).recommendations)
      ? (payload.data as { recommendations: unknown[] }).recommendations
    : Array.isArray(payload?.recommendations)
      ? payload.recommendations
      : Array.isArray(value)
        ? value
        : []

  const data = rawItems
    .map((item, index) => {
      const raw = item as Partial<AiRecommendation>
      return {
        recipeId: typeof raw.recipeId === 'string' ? raw.recipeId : '',
        rank: typeof raw.rank === 'number' ? raw.rank : index + 1,
        reason: typeof raw.reason === 'string' ? raw.reason : '',
        alternativeSuggestions: Array.isArray(raw.alternativeSuggestions)
          ? raw.alternativeSuggestions.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          : [],
        substituteSuggestions: normalizeAiSubstituteSuggestions(raw.substituteSuggestions),
        confidence: clampConfidence(typeof raw.confidence === 'number' ? raw.confidence : 0.7),
        tags: Array.isArray(raw.tags) ? raw.tags.filter((tag): tag is string => typeof tag === 'string') : undefined
      }
    })
    .filter((item) => item.recipeId && item.reason)

  if (data.length === 0) {
    return {
      ok: false,
      error: 'AI_EMPTY_RESPONSE',
      message: 'AI response has no valid recommendations'
    }
  }

  return {
    ok: true,
    data,
    message: payload?.message,
    requestId: payload?.requestId
  }
}

async function getCloudRecommendations(input: AiRecommendationServiceInput): Promise<ApiResponse<AiRecommendation[]>> {
  if (!hasCloudAiRuntime()) {
    return {
      ok: false,
      error: 'CLOUD_UNAVAILABLE',
      message: 'wx.cloud.callFunction is not available'
    }
  }

  const request: AiRecommendationRequest = {
    mode: 'cloud',
    selectedIngredientIds: input.selectedIngredientIds,
    selectedIngredients: input.selectedIngredients.map((ingredient) => ({
      id: ingredient.id,
      name: ingredient.name,
      categoryId: ingredient.categoryId,
      isSeasoning: ingredient.isSeasoning
    })),
    candidates: input.candidates,
    preference: input.preference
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

    const response = await withTimeout(
      cloud.callFunction({
        name: AI_GATEWAY_FUNCTION_NAME,
        data: {
          ...request,
          action: 'recommendRecipes'
        } as unknown as Record<string, unknown>
      }),
      input.timeoutMs || DEFAULT_RECOMMEND_TIMEOUT_MS
    )

    return normalizeCloudData(response.result)
  } catch (error) {
    return {
      ok: false,
      ...requestFailure(error)
    }
  }
}

export async function recognizeIngredients(
  input: RecognizeIngredientsInput
): Promise<ApiResponse<RecognizedIngredient[]>> {
  if (!input.imageFileId && !input.text) {
    return {
      ok: false,
      error: 'INVALID_INPUT',
      message: 'imageFileId or text is required'
    }
  }

  if (!hasCloudAiRuntime()) {
    return {
      ok: false,
      error: 'CLOUD_UNAVAILABLE',
      message: 'wx.cloud.callFunction is not available'
    }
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

    const response = await withTimeout(
      cloud.callFunction({
        name: AI_GATEWAY_FUNCTION_NAME,
        data: {
          action: 'recognizeIngredients',
          imageFileId: input.imageFileId,
          text: input.text
        } as unknown as Record<string, unknown>
      }),
      input.timeoutMs || DEFAULT_RECOGNIZE_TIMEOUT_MS
    )

    return normalizeRecognizedIngredients(response.result)
  } catch (error) {
    return {
      ok: false,
      ...requestFailure(error)
    }
  }
}

export async function chatWithCookingAssistant(
  input: Omit<AiChatRequest, 'mode'> & { mode?: AiMode; timeoutMs?: number }
): Promise<ApiResponse<AiChatResponse>> {
  const mode: AiMode = input.mode || getAiMode()

  if (mode === 'mock') {
    return {
      ok: false,
      error: 'AI_UNAVAILABLE',
      message: 'AI chat mock mode is not configured'
    }
  }

  if (!hasCloudAiRuntime()) {
    return {
      ok: false,
      error: 'CLOUD_UNAVAILABLE',
      message: 'wx.cloud.callFunction is not available'
    }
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

    const response = await withTimeout(
      cloud.callFunction({
        name: AI_GATEWAY_FUNCTION_NAME,
        data: {
          action: 'chat',
          messages: input.messages
        } as unknown as Record<string, unknown>
      }),
      input.timeoutMs || DEFAULT_CHAT_TIMEOUT_MS
    )

    return normalizeChatResponse(response.result)
  } catch (error) {
    return {
      ok: false,
      ...requestFailure(error)
    }
  }
}

export async function getAiRecommendations(
  input: AiRecommendationServiceInput
): Promise<ApiResponse<AiRecommendation[]>> {
  const mode: AiMode = input.mode || getAiMode()

  if (mode === 'mock') {
    return getMockRecommendations(input)
  }

  const cloudResponse = await getCloudRecommendations(input)
  return cloudResponse
}

export function mergeAiRecommendations(
  localItems: RecipeRecommendation[],
  aiResponse: ApiResponse<AiRecommendation[]>,
  preference: UserPreference = {}
): RecipeRecommendation[] {
  if (!aiResponse.ok) {
    return localItems.map((item) => ({
      ...item,
      alternativeSuggestions: item.alternativeSuggestions || buildLocalAlternativeSuggestions(item),
      source: 'fallback'
    }))
  }

  const localMap = new Map(localItems.map((item) => [item.recipe.id, item]))
  const usedIds = new Set<string>()
  const merged: RecipeRecommendation[] = []
  const source = aiResponse.message === 'mock ai recommendations' ? 'mock-ai' : 'ai'

  for (const aiItem of [...aiResponse.data].sort((a, b) => a.rank - b.rank)) {
    const localItem = localMap.get(aiItem.recipeId)
    if (!localItem || usedIds.has(aiItem.recipeId)) {
      continue
    }

    usedIds.add(aiItem.recipeId)
    const expirySignal = localItem.signals?.find((signal) => signal.type === 'expiring-pantry')
    const localSubstitutes = localItem.substituteSuggestions || []
    const aiSubstitutes = filterSafeSubstituteSuggestions(
      aiItem.substituteSuggestions || [],
      [...localItem.missingRequiredIngredientIds, ...localItem.missingSeasoningIds],
      preference
    )
    const aiMissingIds = new Set(aiSubstitutes.map((item) => item.missingIngredientId))
    const substituteSuggestions = aiSubstitutes.length > 0
      ? [
        ...aiSubstitutes,
        ...localSubstitutes.filter((item) => !aiMissingIds.has(item.missingIngredientId))
      ]
      : localSubstitutes
    merged.push({
      ...localItem,
      reason: expirySignal?.reason || aiItem.reason || localItem.reason,
      aiReason: aiItem.reason || undefined,
      // AI 的旧协议只有不可校验的纯文本。页面只展示经过本地 ID、过敏和偏好
      // 复核的结构化替代建议，AI 文本保留在推荐理由中，不作为可操作替代项。
      substituteSuggestions,
      alternativeSuggestions: substituteSuggestions.length > 0
        ? substituteSuggestions.map(substitutionChefSummary)
        : buildLocalAlternativeSuggestions(localItem),
      provider: source === 'ai' ? 'cloud' : 'mock',
      source
    })
  }

  for (const item of localItems) {
    if (!usedIds.has(item.recipe.id)) {
      merged.push({
        ...item,
        alternativeSuggestions: item.alternativeSuggestions || buildLocalAlternativeSuggestions(item)
      })
    }
  }

  return merged.length > 0 ? merged : localItems
}
