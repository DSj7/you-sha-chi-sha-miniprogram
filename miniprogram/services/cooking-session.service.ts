import type {
  CookingRecipeSnapshot,
  CookingRecipeSource,
  CookingSession,
  CookingSessionStatus,
  CookingStepSnapshot,
  CookingTimer,
  CookingTimerStatus
} from '../models/cooking'
import type { RecipeDifficulty, RecipeHeat } from '../models/recipe'
import { pauseCookingTimer, syncCookingTimer } from '../utils/cooking-timer'
import { STORAGE_KEYS } from '../utils/constants'
import {
  removeStorageValue,
  readStorageValue,
  writeStorageValue,
  type StoredCollection
} from '../utils/storage'
import { V2_COLLECTION_VERSION } from '../utils/storage-migration'

export type CookingSessionResult<T> = {
  ok: true
  data: T
} | {
  ok: false
  message: string
  canReset?: boolean
}

export interface StartCookingSessionInput {
  recipeId: string
  recipeSource: CookingRecipeSource
  recipeSnapshot: CookingRecipeSnapshot
}

export interface StartCookingSessionResult {
  session: CookingSession
  resumed: boolean
}

const MAX_SESSIONS = 20
const MAX_TEXT_LENGTH = 500
const MAX_TIMER_SECONDS = 24 * 60 * 60
const VALID_HEAT = new Set<RecipeHeat>(['none', 'low', 'medium', 'high'])
const VALID_DIFFICULTY = new Set<RecipeDifficulty>(['easy', 'medium', 'hard'])
const VALID_SESSION_STATUS = new Set<CookingSessionStatus>([
  'active',
  'paused',
  'completed',
  'cancelled'
])
const VALID_TIMER_STATUS = new Set<CookingTimerStatus>([
  'running',
  'paused',
  'finished'
])

function failure<T>(message: string, canReset = false): CookingSessionResult<T> {
  return { ok: false, message, ...(canReset ? { canReset: true } : {}) }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizeText(value: unknown, fallback = '', maxLength = MAX_TEXT_LENGTH): string {
  return typeof value === 'string'
    ? value.trim().slice(0, maxLength)
    : fallback
}

function normalizeTimestamp(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback
}

function normalizePositiveInteger(value: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(max, Math.floor(value))
    : fallback
}

function normalizeHeat(value: unknown): RecipeHeat {
  return typeof value === 'string' && VALID_HEAT.has(value as RecipeHeat)
    ? value as RecipeHeat
    : 'none'
}

function normalizeDifficulty(value: unknown): RecipeDifficulty {
  return typeof value === 'string' && VALID_DIFFICULTY.has(value as RecipeDifficulty)
    ? value as RecipeDifficulty
    : 'easy'
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }

  return Array.from(new Set(value
    .map((item) => normalizeText(item, '', 120))
    .filter(Boolean)))
}

function normalizeStep(value: unknown, index: number): CookingStepSnapshot | null {
  if (!isRecord(value)) {
    return null
  }

  const stepText = normalizeText(value.text, '', 2000)
  if (!stepText) {
    return null
  }

  const image = normalizeText(value.image, '', 1000)
  return {
    order: index + 1,
    text: stepText,
    heat: normalizeHeat(value.heat),
    timerSeconds: normalizePositiveInteger(value.timerSeconds, 0, MAX_TIMER_SECONDS),
    tips: normalizeText(value.tips, '', 1000),
    ...(image ? { image } : {})
  }
}

function normalizeSnapshot(
  value: unknown,
  fallbackRecipeId: string,
  fallbackRecipeName = ''
): CookingRecipeSnapshot | null {
  if (!isRecord(value) || !Array.isArray(value.steps) || value.steps.length === 0) {
    return null
  }

  const steps = value.steps.map(normalizeStep)
  if (steps.some((step) => step === null)) {
    return null
  }

  const id = normalizeText(value.id, fallbackRecipeId, 160) || fallbackRecipeId
  const name = normalizeText(value.name, fallbackRecipeName, 120)
    || fallbackRecipeName
    || '未命名菜谱'

  if (!id) {
    return null
  }

  return {
    id,
    name,
    description: normalizeText(value.description, '', 2000),
    timeMinutes: normalizePositiveInteger(value.timeMinutes, 0, 24 * 60),
    difficulty: normalizeDifficulty(value.difficulty),
    servings: normalizePositiveInteger(value.servings, 1, 100),
    ingredientIds: normalizeStringArray(value.ingredientIds),
    steps: steps as CookingStepSnapshot[]
  }
}

function normalizeTimer(value: unknown, totalSteps: number): CookingTimer | null {
  if (!isRecord(value)) {
    return null
  }

  const durationSeconds = normalizePositiveInteger(value.durationSeconds, 0, MAX_TIMER_SECONDS)
  const stepIndex = typeof value.stepIndex === 'number' && Number.isFinite(value.stepIndex)
    ? Math.floor(value.stepIndex)
    : -1

  if (durationSeconds <= 0 || stepIndex < 0 || stepIndex >= totalSteps) {
    return null
  }

  const rawRemaining = typeof value.remainingSeconds === 'number' && Number.isFinite(value.remainingSeconds)
    ? Math.ceil(value.remainingSeconds)
    : durationSeconds
  const remainingSeconds = Math.max(0, Math.min(durationSeconds, rawRemaining))
  const rawStatus = typeof value.status === 'string' && VALID_TIMER_STATUS.has(value.status as CookingTimerStatus)
    ? value.status as CookingTimerStatus
    : 'paused'
  const startedAt = typeof value.startedAt === 'number' && Number.isFinite(value.startedAt) && value.startedAt >= 0
    ? Math.floor(value.startedAt)
    : null
  const targetAt = typeof value.targetAt === 'number' && Number.isFinite(value.targetAt) && value.targetAt > 0
    ? Math.floor(value.targetAt)
    : null
  const updatedAt = normalizeTimestamp(value.updatedAt, startedAt || 0)
  const storedFinishedAt = typeof value.finishedAt === 'number'
    && Number.isFinite(value.finishedAt)
    && value.finishedAt >= 0
    ? Math.floor(value.finishedAt)
    : null
  const storedNotifiedAt = typeof value.notifiedAt === 'number'
    && Number.isFinite(value.notifiedAt)
    && value.notifiedAt >= 0
    ? Math.floor(value.notifiedAt)
    : null

  if (rawStatus === 'finished' || remainingSeconds === 0) {
    return {
      stepIndex,
      durationSeconds,
      remainingSeconds: 0,
      status: 'finished',
      startedAt,
      targetAt: null,
      finishedAt: storedFinishedAt ?? updatedAt,
      notifiedAt: storedNotifiedAt,
      updatedAt
    }
  }

  const status: CookingTimerStatus = rawStatus === 'running' && targetAt === null
    ? 'paused'
    : rawStatus

  return {
    stepIndex,
    durationSeconds,
    remainingSeconds,
    status,
    startedAt,
    targetAt: status === 'running' ? targetAt : null,
    finishedAt: null,
    notifiedAt: null,
    updatedAt
  }
}

function normalizeSession(value: unknown): CookingSession | null {
  if (!isRecord(value)) {
    return null
  }

  const snapshotRecipeId = isRecord(value.recipeSnapshot)
    ? normalizeText(value.recipeSnapshot.id, '', 160)
    : ''
  const recipeId = normalizeText(value.recipeId, snapshotRecipeId, 160) || snapshotRecipeId
  const id = normalizeText(value.id, '', 200)
  if (!id || !recipeId) {
    return null
  }

  const legacyRecipeName = normalizeText(value.recipeName, '', 120)
  const recipeSnapshot = normalizeSnapshot(value.recipeSnapshot, recipeId, legacyRecipeName)
  if (!recipeSnapshot) {
    return null
  }

  const totalSteps = recipeSnapshot.steps.length
  const rawStepIndex = typeof value.currentStepIndex === 'number' && Number.isFinite(value.currentStepIndex)
    ? Math.floor(value.currentStepIndex)
    : 0
  const currentStepIndex = Math.max(0, Math.min(totalSteps - 1, rawStepIndex))
  const startedAtFallback = normalizeTimestamp(value.updatedAt, 0)
  const startedAt = normalizeTimestamp(value.startedAt, startedAtFallback)
  const updatedAt = normalizeTimestamp(value.updatedAt, startedAt)
  const storedCompletedAt = typeof value.completedAt === 'number'
    && Number.isFinite(value.completedAt)
    && value.completedAt >= 0
    ? Math.floor(value.completedAt)
    : null
  const rawStatus = typeof value.status === 'string'
    && VALID_SESSION_STATUS.has(value.status as CookingSessionStatus)
    ? value.status as CookingSessionStatus
    : storedCompletedAt !== null
      ? 'completed'
      : 'paused'
  const completedAt = rawStatus === 'completed'
    ? storedCompletedAt === null ? updatedAt : storedCompletedAt
    : storedCompletedAt
  const recipeSource: CookingRecipeSource = value.recipeSource === 'generated'
    ? 'generated'
    : 'local'
  const activeTimer = rawStatus === 'completed' || rawStatus === 'cancelled'
    ? null
    : normalizeTimer(value.activeTimer, totalSteps)

  return {
    id,
    recipeId,
    recipeName: legacyRecipeName || recipeSnapshot.name,
    recipeSource,
    recipeSnapshot,
    currentStepIndex,
    totalSteps,
    startedAt,
    updatedAt,
    completedAt,
    status: rawStatus,
    activeTimer,
    note: normalizeText(value.note, '', MAX_TEXT_LENGTH)
  }
}

function sortAndLimitSessions(items: CookingSession[]): CookingSession[] {
  return [...items]
    .sort((left, right) => (
      right.updatedAt - left.updatedAt
      || right.startedAt - left.startedAt
      || left.id.localeCompare(right.id)
    ))
    .slice(0, MAX_SESSIONS)
}

function readCollection(now = Date.now()): CookingSessionResult<StoredCollection<CookingSession>> {
  const stored = readStorageValue<unknown>(STORAGE_KEYS.cookingSessionsV1)
  if (!stored.ok) {
    return failure('料理进度读取失败，请重新尝试。')
  }

  if (!stored.exists) {
    return {
      ok: true,
      data: {
        version: V2_COLLECTION_VERSION,
        updatedAt: now,
        items: []
      }
    }
  }

  if (!isRecord(stored.value)
    || stored.value.version !== V2_COLLECTION_VERSION
    || !Array.isArray(stored.value.items)) {
    return failure('料理进度数据暂时无法识别，原数据已保留，可选择修复料理进度。', true)
  }

  const sessions = stored.value.items.map(normalizeSession)
  if (sessions.some((session) => session === null)) {
    return failure('料理进度中有异常数据，原数据已保留，可选择修复料理进度。', true)
  }

  const normalizedSessions = sessions as CookingSession[]
  if (new Set(normalizedSessions.map((session) => session.id)).size !== normalizedSessions.length) {
    return failure('料理进度存在重复记录，原数据已保留，可选择修复料理进度。', true)
  }

  return {
    ok: true,
    data: {
      version: V2_COLLECTION_VERSION,
      updatedAt: normalizeTimestamp(stored.value.updatedAt, 0),
      items: sortAndLimitSessions(normalizedSessions)
    }
  }
}

function writeCollection(
  items: CookingSession[],
  now = Date.now()
): CookingSessionResult<CookingSession[]> {
  const sessions = sortAndLimitSessions(items)
  const collection: StoredCollection<CookingSession> = {
    version: V2_COLLECTION_VERSION,
    updatedAt: now,
    items: sessions
  }

  if (!writeStorageValue(STORAGE_KEYS.cookingSessionsV1, collection).ok) {
    return failure('当前料理进度没有保存成功，原进度仍保留，请重试。')
  }

  return { ok: true, data: sessions }
}

function syncSessionTimer(session: CookingSession, now: number): CookingSession {
  if (!session.activeTimer) {
    return session
  }

  return {
    ...session,
    activeTimer: syncCookingTimer(session.activeTimer, now)
  }
}

function replaceSession(items: CookingSession[], session: CookingSession): CookingSession[] {
  return items.map((item) => item.id === session.id ? session : item)
}

function createSessionId(
  recipeId: string,
  source: CookingRecipeSource,
  now: number,
  existingIds: Set<string>
): string {
  const safeRecipeId = recipeId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'recipe'
  const baseId = `cooking_${source}_${safeRecipeId}_${now}`
  let id = baseId
  let suffix = 1

  while (existingIds.has(id)) {
    id = `${baseId}_${suffix}`
    suffix += 1
  }

  return id
}

function isOpenSession(session: CookingSession): boolean {
  return session.status === 'active' || session.status === 'paused'
}

function pauseOtherActiveSessions(
  items: CookingSession[],
  exceptId: string,
  now: number
): CookingSession[] {
  return items.map((session) => {
    if (session.id === exceptId || !isOpenSession(session)) {
      return session
    }

    const synchronized = syncSessionTimer(session, now)
    const hasRunningTimer = synchronized.activeTimer?.status === 'running'
    if (session.status !== 'active' && !hasRunningTimer) {
      return synchronized
    }

    return {
      ...synchronized,
      status: 'paused',
      activeTimer: hasRunningTimer && synchronized.activeTimer
        ? pauseCookingTimer(synchronized.activeTimer, now)
        : synchronized.activeTimer,
      updatedAt: now
    }
  })
}

export async function readCookingSessions(
  now = Date.now()
): Promise<CookingSessionResult<CookingSession[]>> {
  const collection = readCollection(now)
  return collection.ok
    ? { ok: true, data: collection.data.items }
    : collection
}

export async function resetCookingSessions(): Promise<CookingSessionResult<CookingSession[]>> {
  const removed = removeStorageValue(STORAGE_KEYS.cookingSessionsV1)
  return removed.ok
    ? { ok: true, data: [] }
    : failure('异常料理进度没有清理成功，原数据仍保留，请稍后重试。')
}

export async function startOrResumeCookingSession(
  input: StartCookingSessionInput,
  now = Date.now()
): Promise<CookingSessionResult<StartCookingSessionResult>> {
  const recipeId = normalizeText(input.recipeId, '', 160)
  if (!recipeId || (input.recipeSource !== 'local' && input.recipeSource !== 'generated')) {
    return failure('菜谱信息不完整，暂时无法开始料理。')
  }

  const recipeSnapshot = normalizeSnapshot(input.recipeSnapshot, recipeId)
  if (!recipeSnapshot || recipeSnapshot.steps.length === 0) {
    return failure('这份菜谱暂时没有可用步骤，无法开始料理。')
  }

  const collection = readCollection(now)
  if (!collection.ok) {
    return collection
  }

  const existing = collection.data.items
    .filter((session) => (
      session.recipeId === recipeId
      && session.recipeSource === input.recipeSource
      && isOpenSession(session)
    ))
    .sort((left, right) => right.updatedAt - left.updatedAt)[0]

  if (existing) {
    const resumedSession: CookingSession = {
      ...syncSessionTimer(existing, now),
      status: 'active',
      updatedAt: now
    }
    const items = pauseOtherActiveSessions(
      replaceSession(collection.data.items, resumedSession),
      resumedSession.id,
      now
    )
    const written = writeCollection(items, now)
    return written.ok
      ? { ok: true, data: { session: resumedSession, resumed: true } }
      : written
  }

  const session: CookingSession = {
    id: createSessionId(
      recipeId,
      input.recipeSource,
      now,
      new Set(collection.data.items.map((item) => item.id))
    ),
    recipeId,
    recipeName: recipeSnapshot.name,
    recipeSource: input.recipeSource,
    recipeSnapshot,
    currentStepIndex: 0,
    totalSteps: recipeSnapshot.steps.length,
    startedAt: now,
    updatedAt: now,
    completedAt: null,
    status: 'active',
    activeTimer: null,
    note: ''
  }
  const items = pauseOtherActiveSessions([session, ...collection.data.items], session.id, now)
  const written = writeCollection(items, now)
  return written.ok
    ? { ok: true, data: { session, resumed: false } }
    : written
}

export async function loadCookingSession(
  id: string,
  now = Date.now()
): Promise<CookingSessionResult<CookingSession>> {
  const collection = readCollection(now)
  if (!collection.ok) {
    return collection
  }

  const session = collection.data.items.find((item) => item.id === id)
  if (!session) {
    return failure('没有找到这次料理进度，可以从菜谱重新开始。')
  }

  const synchronized = syncSessionTimer(session, now)
  const timerFinished = session.activeTimer?.status === 'running'
    && synchronized.activeTimer?.status === 'finished'

  if (!timerFinished) {
    return { ok: true, data: synchronized }
  }

  const written = writeCollection(replaceSession(collection.data.items, synchronized), now)
  return written.ok ? { ok: true, data: synchronized } : written
}

export async function setCookingSessionStep(
  id: string,
  index: number,
  now = Date.now()
): Promise<CookingSessionResult<CookingSession>> {
  const collection = readCollection(now)
  if (!collection.ok) {
    return collection
  }

  const session = collection.data.items.find((item) => item.id === id)
  if (!session) {
    return failure('没有找到这次料理进度。')
  }
  if (!isOpenSession(session)) {
    return failure('这次料理已经结束，不能再调整步骤。')
  }
  if (!Number.isInteger(index) || index < 0 || index >= session.totalSteps) {
    return failure('已经到达料理步骤边界。')
  }

  const updated: CookingSession = {
    ...syncSessionTimer(session, now),
    currentStepIndex: index,
    status: 'active',
    updatedAt: now
  }
  const written = writeCollection(replaceSession(collection.data.items, updated), now)
  return written.ok ? { ok: true, data: updated } : written
}

export async function setCookingSessionTimer(
  id: string,
  timer: CookingTimer | null,
  now = Date.now()
): Promise<CookingSessionResult<CookingSession>> {
  const collection = readCollection(now)
  if (!collection.ok) {
    return collection
  }

  const session = collection.data.items.find((item) => item.id === id)
  if (!session) {
    return failure('没有找到这次料理进度。')
  }
  if (!isOpenSession(session)) {
    return failure('这次料理已经结束，不能再设置计时。')
  }

  const normalizedTimer = timer === null ? null : normalizeTimer(timer, session.totalSteps)
  if (timer !== null && (!normalizedTimer || normalizedTimer.stepIndex !== session.currentStepIndex)) {
    return failure('计时器与当前步骤不一致，请重置后再试。')
  }

  const updated: CookingSession = {
    ...session,
    activeTimer: normalizedTimer ? syncCookingTimer(normalizedTimer, now) : null,
    status: 'active',
    updatedAt: now
  }
  const written = writeCollection(replaceSession(collection.data.items, updated), now)
  return written.ok ? { ok: true, data: updated } : written
}

export async function pauseCookingSession(
  id: string,
  now = Date.now()
): Promise<CookingSessionResult<CookingSession>> {
  const collection = readCollection(now)
  if (!collection.ok) {
    return collection
  }

  const session = collection.data.items.find((item) => item.id === id)
  if (!session) {
    return failure('没有找到这次料理进度。')
  }
  if (!isOpenSession(session)) {
    return failure('这次料理已经结束。')
  }

  const synchronized = syncSessionTimer(session, now)
  const updated: CookingSession = {
    ...synchronized,
    status: 'paused',
    activeTimer: synchronized.activeTimer?.status === 'running'
      ? pauseCookingTimer(synchronized.activeTimer, now)
      : synchronized.activeTimer,
    updatedAt: now
  }
  const written = writeCollection(replaceSession(collection.data.items, updated), now)
  return written.ok ? { ok: true, data: updated } : written
}

export async function completeCookingSession(
  id: string,
  note?: string,
  now = Date.now()
): Promise<CookingSessionResult<CookingSession>> {
  const collection = readCollection(now)
  if (!collection.ok) {
    return collection
  }

  const session = collection.data.items.find((item) => item.id === id)
  if (!session) {
    return failure('没有找到这次料理进度。')
  }
  if (session.status === 'cancelled') {
    return failure('这次料理已经结束。')
  }
  if (session.status === 'completed' && note === undefined) {
    return { ok: true, data: session }
  }

  const updated: CookingSession = {
    ...session,
    status: 'completed',
    completedAt: session.completedAt === null ? now : session.completedAt,
    updatedAt: now,
    activeTimer: null,
    note: note === undefined
      ? session.note
      : normalizeText(note, '', MAX_TEXT_LENGTH)
  }
  const written = writeCollection(replaceSession(collection.data.items, updated), now)
  return written.ok ? { ok: true, data: updated } : written
}

export async function updateCookingSessionNote(
  id: string,
  note: string,
  now = Date.now()
): Promise<CookingSessionResult<CookingSession>> {
  const collection = readCollection(now)
  if (!collection.ok) {
    return collection
  }

  const session = collection.data.items.find((item) => item.id === id)
  if (!session) {
    return failure('没有找到这次料理进度。')
  }

  const updated: CookingSession = {
    ...syncSessionTimer(session, now),
    note: normalizeText(note, '', MAX_TEXT_LENGTH),
    updatedAt: now
  }
  const written = writeCollection(replaceSession(collection.data.items, updated), now)
  return written.ok ? { ok: true, data: updated } : written
}
