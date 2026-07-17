import type {
  CookingFeedback,
  CookingFeedbackRating,
  CookingFeedbackTag,
  CookingHistoryEntry,
  CookingHistoryFeedbackStatus
} from '../models/cooking'
import {
  readCookingFeedbackCollection,
  readCookingHistoryCollection,
  writeCookingFeedbackCollection,
  writeCookingHistoryCollection
} from './user.service'
import { readUserProfile, writeUserProfile } from '../stores/user.store'
import { applyCookingFeedbackToProfile } from '../utils/preference-learning'
import { V2_COLLECTION_VERSION } from '../utils/storage-migration'
import type { StoredCollection } from '../utils/storage'

export type FeedbackServiceResult<T> = {
  ok: true
  data: T
} | {
  ok: false
  message: string
}

export interface SubmitCookingFeedbackInput {
  id?: string
  sessionId?: string
  recipeId: string
  recipeName: string
  rating: CookingFeedbackRating
  tags: CookingFeedbackTag[]
  note?: string
  recipeTags?: string[]
  ingredientIds?: string[]
}

export interface RecordCookingHistoryInput {
  sessionId?: string
  recipeId: string
  recipeName: string
  completedAt?: number
}

const MAX_FEEDBACK = 200
const MAX_HISTORY = 100
const VALID_RATINGS = new Set([1, 2, 3, 4, 5])
const VALID_TAGS = new Set<CookingFeedbackTag>([
  '好吃',
  '一般',
  '太咸',
  '太辣',
  '太淡',
  '步骤太难',
  '时间太长',
  '下次还会做',
  '不符合我的口味'
])

function failure<T>(message: string): FeedbackServiceResult<T> {
  return { ok: false, message }
}

function uniqueStrings(value: unknown, limit = 30): string[] {
  if (!Array.isArray(value)) return []
  return Array.from(new Set(
    value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
  )).slice(0, limit)
}

function normalizeTags(value: unknown): CookingFeedbackTag[] {
  return uniqueStrings(value, VALID_TAGS.size)
    .filter((tag): tag is CookingFeedbackTag => VALID_TAGS.has(tag as CookingFeedbackTag))
}

function normalizeFeedback(value: unknown): CookingFeedback | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  const recipeId = typeof raw.recipeId === 'string' ? raw.recipeId.trim() : ''
  if (!id || !recipeId) return null

  const legacyTaste = raw.overallTaste
  const rating = VALID_RATINGS.has(raw.rating as number)
    ? raw.rating as CookingFeedbackRating
    : legacyTaste === 'like' ? 5 : legacyTaste === 'dislike' ? 1 : 3
  const legacyTags = [
    ...uniqueStrings(raw.tasteSignals),
    ...(raw.wouldCookAgain === true ? ['下次还会做'] : [])
  ]
  const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
    ? Math.floor(raw.createdAt)
    : 0
  const sessionId = typeof raw.sessionId === 'string' && raw.sessionId.trim()
    ? raw.sessionId.trim()
    : undefined

  return {
    id,
    ...(sessionId ? { sessionId } : {}),
    recipeId,
    recipeName: typeof raw.recipeName === 'string' && raw.recipeName.trim()
      ? raw.recipeName.trim().slice(0, 120)
      : '已完成料理',
    rating,
    tags: normalizeTags(Array.isArray(raw.tags) ? raw.tags : legacyTags),
    note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 500) : '',
    recipeTags: uniqueStrings(raw.recipeTags, 30),
    ingredientIds: uniqueStrings(raw.ingredientIds, 80),
    createdAt,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? Math.floor(raw.updatedAt)
      : createdAt
  }
}

function readFeedbackItems(now = Date.now()): FeedbackServiceResult<CookingFeedback[]> {
  const stored = readCookingFeedbackCollection()
  if (!stored.ok) return failure('口味反馈读取失败，请稍后重试。')
  if (!stored.exists) return { ok: true, data: [] }
  if (stored.value.version !== V2_COLLECTION_VERSION || !Array.isArray(stored.value.items)) {
    return failure('口味反馈数据暂时无法识别，原记录已保留。')
  }
  const items = stored.value.items.map(normalizeFeedback)
  if (items.some((item) => item === null)) {
    return failure('口味反馈中有异常记录，原数据已保留。')
  }
  return {
    ok: true,
    data: (items as CookingFeedback[])
      .sort((left, right) => right.createdAt - left.createdAt)
      .slice(0, MAX_FEEDBACK)
  }
}

function normalizeHistory(value: unknown): CookingHistoryEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  const recipeId = typeof raw.recipeId === 'string' ? raw.recipeId.trim() : ''
  if (!id || !recipeId) return null
  const completedAt = typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt)
    ? Math.floor(raw.completedAt)
    : 0
  const feedbackStatus: CookingHistoryFeedbackStatus = raw.feedbackStatus === 'submitted'
    || raw.feedbackStatus === 'skipped'
    ? raw.feedbackStatus
    : 'pending'
  return {
    id,
    ...(typeof raw.sessionId === 'string' && raw.sessionId.trim()
      ? { sessionId: raw.sessionId.trim() }
      : {}),
    recipeId,
    recipeName: typeof raw.recipeName === 'string' && raw.recipeName.trim()
      ? raw.recipeName.trim().slice(0, 120)
      : '已完成料理',
    completedAt,
    feedbackStatus,
    ...(typeof raw.feedbackId === 'string' && raw.feedbackId.trim()
      ? { feedbackId: raw.feedbackId.trim() }
      : {}),
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? Math.floor(raw.updatedAt)
      : completedAt
  }
}

function readHistoryItems(): FeedbackServiceResult<CookingHistoryEntry[]> {
  const stored = readCookingHistoryCollection()
  if (!stored.ok) return failure('料理历史读取失败，请稍后重试。')
  if (!stored.exists) return { ok: true, data: [] }
  if (stored.value.version !== V2_COLLECTION_VERSION || !Array.isArray(stored.value.items)) {
    return failure('料理历史数据暂时无法识别，原记录已保留。')
  }
  const items = stored.value.items.map(normalizeHistory)
  if (items.some((item) => item === null)) {
    return failure('料理历史中有异常记录，原数据已保留。')
  }
  return { ok: true, data: items as CookingHistoryEntry[] }
}

function writeFeedbackItems(
  items: CookingFeedback[],
  now: number
): FeedbackServiceResult<CookingFeedback[]> {
  const sorted = [...items]
    .sort((left, right) => right.createdAt - left.createdAt)
    .slice(0, MAX_FEEDBACK)
  const collection: StoredCollection<CookingFeedback> = {
    version: V2_COLLECTION_VERSION,
    updatedAt: now,
    items: sorted
  }
  return writeCookingFeedbackCollection(collection).ok
    ? { ok: true, data: sorted }
    : failure('口味反馈没有保存成功，请重试。')
}

function writeHistoryItems(
  items: CookingHistoryEntry[],
  now: number
): FeedbackServiceResult<CookingHistoryEntry[]> {
  const sorted = [...items]
    .sort((left, right) => right.completedAt - left.completedAt)
    .slice(0, MAX_HISTORY)
  const collection: StoredCollection<CookingHistoryEntry> = {
    version: V2_COLLECTION_VERSION,
    updatedAt: now,
    items: sorted
  }
  return writeCookingHistoryCollection(collection).ok
    ? { ok: true, data: sorted }
    : failure('料理历史没有保存成功，请重试。')
}

function historyId(input: RecordCookingHistoryInput): string {
  return input.sessionId ? `history:${input.sessionId}` : `history:${input.recipeId}`
}

export async function recordCookingHistory(
  input: RecordCookingHistoryInput,
  now = Date.now()
): Promise<FeedbackServiceResult<CookingHistoryEntry>> {
  if (!input.recipeId.trim()) return failure('缺少菜谱信息，无法记录料理历史。')
  const current = readHistoryItems()
  if (!current.ok) return current
  const id = historyId(input)
  const existing = current.data.find((item) => item.id === id)
  const entry: CookingHistoryEntry = {
    id,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    recipeId: input.recipeId.trim(),
    recipeName: input.recipeName.trim().slice(0, 120) || '已完成料理',
    completedAt: existing?.completedAt || input.completedAt || now,
    feedbackStatus: existing?.feedbackStatus || 'pending',
    ...(existing?.feedbackId ? { feedbackId: existing.feedbackId } : {}),
    updatedAt: now
  }
  const written = writeHistoryItems(
    [entry, ...current.data.filter((item) => item.id !== id)],
    now
  )
  return written.ok ? { ok: true, data: entry } : written
}

async function setHistoryFeedbackStatus(
  input: RecordCookingHistoryInput,
  status: CookingHistoryFeedbackStatus,
  feedbackId: string | undefined,
  now: number
): Promise<FeedbackServiceResult<CookingHistoryEntry>> {
  const recorded = await recordCookingHistory(input, now)
  if (!recorded.ok) return recorded
  const current = readHistoryItems()
  if (!current.ok) return current
  const entry: CookingHistoryEntry = {
    ...recorded.data,
    feedbackStatus: status,
    ...(feedbackId ? { feedbackId } : {}),
    updatedAt: now
  }
  const written = writeHistoryItems(
    [entry, ...current.data.filter((item) => item.id !== entry.id)],
    now
  )
  return written.ok ? { ok: true, data: entry } : written
}

export async function skipCookingFeedback(
  input: RecordCookingHistoryInput,
  now = Date.now()
): Promise<FeedbackServiceResult<CookingHistoryEntry>> {
  return setHistoryFeedbackStatus(input, 'skipped', undefined, now)
}

export async function submitCookingFeedback(
  input: SubmitCookingFeedbackInput,
  now = Date.now()
): Promise<FeedbackServiceResult<CookingFeedback>> {
  const recipeId = input.recipeId.trim()
  if (!recipeId || !VALID_RATINGS.has(input.rating)) {
    return failure('请先选择这道料理是否合口味。')
  }
  const current = readFeedbackItems(now)
  if (!current.ok) return current
  const id = input.id?.trim()
    || (input.sessionId ? `feedback:${input.sessionId}` : `feedback:${recipeId}:${now}`)
  const existing = current.data.find((item) => item.id === id)
  if (existing) {
    const history = await setHistoryFeedbackStatus({
      sessionId: existing.sessionId,
      recipeId: existing.recipeId,
      recipeName: existing.recipeName,
      completedAt: existing.createdAt
    }, 'submitted', existing.id, now)
    return history.ok ? { ok: true, data: existing } : history
  }

  const feedback: CookingFeedback = {
    id,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    recipeId,
    recipeName: input.recipeName.trim().slice(0, 120) || '已完成料理',
    rating: input.rating,
    tags: normalizeTags(input.tags),
    note: (input.note || '').trim().slice(0, 500),
    recipeTags: uniqueStrings(input.recipeTags, 30),
    ingredientIds: uniqueStrings(input.ingredientIds, 80),
    createdAt: now,
    updatedAt: now
  }
  const written = writeFeedbackItems([feedback, ...current.data], now)
  if (!written.ok) return written

  const profile = await readUserProfile()
  await writeUserProfile(applyCookingFeedbackToProfile(profile, feedback))
  const history = await setHistoryFeedbackStatus({
    sessionId: input.sessionId,
    recipeId,
    recipeName: feedback.recipeName,
    completedAt: now
  }, 'submitted', feedback.id, now)
  if (!history.ok) return history

  return { ok: true, data: feedback }
}

export async function readCookingFeedback(): Promise<FeedbackServiceResult<CookingFeedback[]>> {
  return readFeedbackItems()
}

export async function readCookingHistory(): Promise<FeedbackServiceResult<CookingHistoryEntry[]>> {
  return readHistoryItems()
}
