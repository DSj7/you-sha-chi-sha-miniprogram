import type { CookingSession, CookingTimer } from '../models/cooking'
import {
  completeCookingSession,
  loadCookingSession,
  pauseCookingSession,
  resetCookingSessions,
  setCookingSessionStep,
  setCookingSessionTimer,
  startOrResumeCookingSession,
  updateCookingSessionNote,
  type CookingSessionResult,
  type StartCookingSessionInput,
  type StartCookingSessionResult
} from '../services/cooking-session.service'

export interface CookingSessionState {
  session: CookingSession | null
  loading: boolean
  errorMessage: string
  loadedAt: number
}

const state: CookingSessionState = {
  session: null,
  loading: false,
  errorMessage: '',
  loadedAt: 0
}

function cloneSession(session: CookingSession | null): CookingSession | null {
  if (!session) {
    return null
  }

  return {
    ...session,
    recipeSnapshot: {
      ...session.recipeSnapshot,
      ingredientIds: [...session.recipeSnapshot.ingredientIds],
      steps: session.recipeSnapshot.steps.map((step) => ({ ...step }))
    },
    activeTimer: session.activeTimer ? { ...session.activeTimer } : null
  }
}

export function getCookingSessionState(): CookingSessionState {
  return {
    ...state,
    session: cloneSession(state.session)
  }
}

function applySessionResult(
  result: CookingSessionResult<CookingSession>
): CookingSessionResult<CookingSession> {
  if (!result.ok) {
    state.errorMessage = result.message
    return result
  }

  state.session = result.data
  state.errorMessage = ''
  state.loadedAt = Date.now()
  return result
}

function noActiveSessionResult(): CookingSessionResult<CookingSession> {
  const result: CookingSessionResult<CookingSession> = {
    ok: false,
    message: '当前没有可继续的料理进度。'
  }
  state.errorMessage = result.message
  return result
}

export async function startOrResumeCookingSessionStore(
  input: StartCookingSessionInput
): Promise<CookingSessionResult<StartCookingSessionResult>> {
  state.loading = true
  state.errorMessage = ''
  const result = await startOrResumeCookingSession(input)
  state.loading = false

  if (!result.ok) {
    state.session = null
    state.errorMessage = result.message
    return result
  }

  state.session = result.data.session
  state.loadedAt = Date.now()
  return result
}

export async function loadCookingSessionStore(
  id: string
): Promise<CookingSessionResult<CookingSession>> {
  state.loading = true
  state.errorMessage = ''
  const result = await loadCookingSession(id)
  state.loading = false

  if (!result.ok) {
    state.session = null
    state.errorMessage = result.message
    return result
  }

  state.session = result.data
  state.loadedAt = Date.now()
  return result
}

export async function resetCookingSessionsStore(): Promise<CookingSessionResult<CookingSession[]>> {
  state.loading = true
  state.errorMessage = ''
  const result = await resetCookingSessions()
  state.loading = false

  if (!result.ok) {
    state.errorMessage = result.message
    return result
  }

  state.session = null
  state.loadedAt = Date.now()
  return result
}

export async function setCookingSessionStepStore(
  index: number
): Promise<CookingSessionResult<CookingSession>> {
  if (!state.session) {
    return noActiveSessionResult()
  }

  return applySessionResult(await setCookingSessionStep(state.session.id, index))
}

export async function setCookingSessionTimerStore(
  timer: CookingTimer | null
): Promise<CookingSessionResult<CookingSession>> {
  if (!state.session) {
    return noActiveSessionResult()
  }

  return applySessionResult(await setCookingSessionTimer(state.session.id, timer))
}

export async function pauseCookingSessionStore(): Promise<CookingSessionResult<CookingSession>> {
  if (!state.session) {
    return noActiveSessionResult()
  }

  return applySessionResult(await pauseCookingSession(state.session.id))
}

export async function completeCookingSessionStore(
  note?: string
): Promise<CookingSessionResult<CookingSession>> {
  if (!state.session) {
    return noActiveSessionResult()
  }

  return applySessionResult(await completeCookingSession(state.session.id, note))
}

export async function updateCookingSessionNoteStore(
  note: string
): Promise<CookingSessionResult<CookingSession>> {
  if (!state.session) {
    return noActiveSessionResult()
  }

  return applySessionResult(await updateCookingSessionNote(state.session.id, note))
}
