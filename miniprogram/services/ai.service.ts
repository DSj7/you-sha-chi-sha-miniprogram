import type {
  AiMode,
  AiRecommendation,
  AiRecommendationCandidate,
  AiRecommendationRequest,
  AiRecommendationServiceInput,
  ApiResponse
} from '../models/ai'
import type { RecipeRecommendation } from '../models/recommendation'
import {
  AI_RECOMMEND_FUNCTION_NAME,
  getAiMode,
  hasCloudAiRuntime
} from '../utils/ai-config'

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }

  return Math.max(0, Math.min(1, value))
}

function toCandidate(item: RecipeRecommendation): AiRecommendationCandidate {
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
    missingRequiredIngredientIds: item.missingRequiredIngredientIds,
    missingSeasoningIds: item.missingSeasoningIds
  }
}

export function toAiRecommendationCandidates(items: RecipeRecommendation[]): AiRecommendationCandidate[] {
  return items.map(toCandidate)
}

function buildMockReason(candidate: AiRecommendationCandidate, selectedCount: number): string {
  if (selectedCount === 0) {
    return `${candidate.name} is a steady popular pick when you want ideas first.`
  }

  if (candidate.missingRequiredIngredientIds.length === 0) {
    return `${candidate.name} matches your main ingredients well and can go straight onto today's menu.`
  }

  return `${candidate.name} already matches ${candidate.matchedIngredientIds.length} ingredients; add ${candidate.missingRequiredIngredientIds.length} more main ingredient(s) to make it easier.`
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
      confidence: clampConfidence((candidate.matchScore || candidate.matchRate || 60) / 100),
      tags: candidate.tags.slice(0, 3)
    }))

  return {
    ok: true,
    data: items,
    message: 'mock ai recommendations'
  }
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
      error: 'AI_CLOUD_UNAVAILABLE',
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

    const response = await cloud.callFunction({
      name: AI_RECOMMEND_FUNCTION_NAME,
      data: request as unknown as Record<string, unknown>
    })

    return normalizeCloudData(response.result)
  } catch (_error) {
    return {
      ok: false,
      error: 'AI_CLOUD_REQUEST_FAILED',
      message: 'AI cloud function request failed'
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
  return cloudResponse.ok ? cloudResponse : getMockRecommendations({
    ...input,
    mode: 'mock'
  })
}

export function mergeAiRecommendations(
  localItems: RecipeRecommendation[],
  aiResponse: ApiResponse<AiRecommendation[]>
): RecipeRecommendation[] {
  if (!aiResponse.ok) {
    return localItems.map((item) => ({
      ...item,
      source: 'fallback'
    }))
  }

  const localMap = new Map(localItems.map((item) => [item.recipe.id, item]))
  const usedIds = new Set<string>()
  const merged: RecipeRecommendation[] = []
  const source = aiResponse.message === 'mock ai recommendations'
    ? 'mock-ai'
    : hasCloudAiRuntime() && getAiMode() === 'cloud' ? 'ai' : 'mock-ai'

  for (const aiItem of [...aiResponse.data].sort((a, b) => a.rank - b.rank)) {
    const localItem = localMap.get(aiItem.recipeId)
    if (!localItem || usedIds.has(aiItem.recipeId)) {
      continue
    }

    usedIds.add(aiItem.recipeId)
    merged.push({
      ...localItem,
      reason: aiItem.reason || localItem.reason,
      aiReason: aiItem.reason || undefined,
      provider: source === 'ai' ? 'cloud' : 'mock',
      source
    })
  }

  for (const item of localItems) {
    if (!usedIds.has(item.recipe.id)) {
      merged.push(item)
    }
  }

  return merged.length > 0 ? merged : localItems
}
