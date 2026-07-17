import type { CookingTimer } from '../models/cooking'

const MAX_TIMER_SECONDS = 24 * 60 * 60

function normalizeNow(now: number): number {
  return Number.isFinite(now) && now >= 0 ? Math.floor(now) : Date.now()
}

function normalizeStepIndex(stepIndex: number): number {
  return Number.isFinite(stepIndex) && stepIndex >= 0
    ? Math.floor(stepIndex)
    : 0
}

function normalizeDuration(durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return 0
  }

  return Math.min(MAX_TIMER_SECONDS, Math.floor(durationSeconds))
}

function normalizeRemaining(timer: CookingTimer): number {
  if (!Number.isFinite(timer.remainingSeconds)) {
    return timer.durationSeconds
  }

  return Math.max(0, Math.min(timer.durationSeconds, Math.ceil(timer.remainingSeconds)))
}

export function createCookingTimer(
  stepIndex: number,
  durationSeconds: number,
  now = Date.now()
): CookingTimer {
  const normalizedNow = normalizeNow(now)
  const duration = normalizeDuration(durationSeconds)

  return {
    stepIndex: normalizeStepIndex(stepIndex),
    durationSeconds: duration,
    remainingSeconds: duration,
    status: duration > 0 ? 'paused' : 'finished',
    startedAt: null,
    targetAt: null,
    finishedAt: duration > 0 ? null : normalizedNow,
    notifiedAt: null,
    updatedAt: normalizedNow
  }
}

export function syncCookingTimer(timer: CookingTimer, now = Date.now()): CookingTimer {
  if (timer.status !== 'running') {
    const finished = timer.status === 'finished'
    return {
      ...timer,
      remainingSeconds: finished ? 0 : normalizeRemaining(timer),
      targetAt: finished ? null : timer.targetAt,
      finishedAt: finished ? (timer.finishedAt ?? timer.updatedAt) : null,
      notifiedAt: finished ? (timer.notifiedAt ?? null) : null
    }
  }

  const normalizedNow = normalizeNow(now)
  if (!Number.isFinite(timer.targetAt) || (timer.targetAt as number) <= 0) {
    return {
      ...timer,
      remainingSeconds: normalizeRemaining(timer),
      status: normalizeRemaining(timer) > 0 ? 'paused' : 'finished',
      targetAt: null,
      finishedAt: normalizeRemaining(timer) > 0 ? null : normalizedNow,
      notifiedAt: null,
      updatedAt: normalizedNow
    }
  }

  const remainingSeconds = Math.max(
    0,
    Math.ceil(((timer.targetAt as number) - normalizedNow) / 1000)
  )

  if (remainingSeconds === 0) {
    return {
      ...timer,
      remainingSeconds: 0,
      status: 'finished',
      targetAt: null,
      finishedAt: timer.finishedAt ?? normalizedNow,
      notifiedAt: timer.notifiedAt ?? null,
      updatedAt: normalizedNow
    }
  }

  return {
    ...timer,
    remainingSeconds: Math.min(timer.durationSeconds, remainingSeconds),
    finishedAt: null,
    notifiedAt: null,
    updatedAt: normalizedNow
  }
}

export function startCookingTimer(timer: CookingTimer, now = Date.now()): CookingTimer {
  const normalizedNow = normalizeNow(now)
  const synchronized = syncCookingTimer(timer, normalizedNow)

  if (synchronized.status === 'running' || synchronized.remainingSeconds <= 0) {
    return synchronized
  }

  return {
    ...synchronized,
    status: 'running',
    startedAt: synchronized.startedAt === null ? normalizedNow : synchronized.startedAt,
    targetAt: normalizedNow + synchronized.remainingSeconds * 1000,
    finishedAt: null,
    notifiedAt: null,
    updatedAt: normalizedNow
  }
}

export function pauseCookingTimer(timer: CookingTimer, now = Date.now()): CookingTimer {
  const normalizedNow = normalizeNow(now)
  const synchronized = syncCookingTimer(timer, normalizedNow)

  if (synchronized.status !== 'running') {
    return synchronized
  }

  return {
    ...synchronized,
    status: 'paused',
    targetAt: null,
    updatedAt: normalizedNow
  }
}

export function resetCookingTimer(timer: CookingTimer, now = Date.now()): CookingTimer {
  const normalizedNow = normalizeNow(now)
  const duration = normalizeDuration(timer.durationSeconds)

  return {
    stepIndex: normalizeStepIndex(timer.stepIndex),
    durationSeconds: duration,
    remainingSeconds: duration,
    status: duration > 0 ? 'paused' : 'finished',
    startedAt: null,
    targetAt: null,
    finishedAt: duration > 0 ? null : normalizedNow,
    notifiedAt: null,
    updatedAt: normalizedNow
  }
}
