import type { CookingFeedback, CookingHistoryEntry } from '../models/cooking'
import {
  readCookingFeedback,
  readCookingHistory,
  recordCookingHistory,
  skipCookingFeedback,
  submitCookingFeedback,
  type FeedbackServiceResult,
  type RecordCookingHistoryInput,
  type SubmitCookingFeedbackInput
} from '../services/feedback.service'

export interface FeedbackState {
  items: CookingFeedback[]
  history: CookingHistoryEntry[]
  loading: boolean
  submitting: boolean
  errorMessage: string
}

const state: FeedbackState = {
  items: [],
  history: [],
  loading: false,
  submitting: false,
  errorMessage: ''
}

export function getFeedbackState(): FeedbackState {
  return {
    ...state,
    items: state.items.map((item) => ({ ...item, tags: [...item.tags] })),
    history: state.history.map((item) => ({ ...item }))
  }
}

export async function loadFeedbackStore(): Promise<FeedbackServiceResult<CookingFeedback[]>> {
  state.loading = true
  const result = await readCookingFeedback()
  state.loading = false
  if (!result.ok) {
    state.errorMessage = result.message
    return result
  }
  state.items = result.data
  state.errorMessage = ''
  return result
}

export async function loadCookingHistoryStore(): Promise<FeedbackServiceResult<CookingHistoryEntry[]>> {
  const result = await readCookingHistory()
  if (!result.ok) {
    state.errorMessage = result.message
    return result
  }
  state.history = result.data
  state.errorMessage = ''
  return result
}

export async function recordCookingHistoryStore(
  input: RecordCookingHistoryInput
): Promise<FeedbackServiceResult<CookingHistoryEntry>> {
  const result = await recordCookingHistory(input)
  if (!result.ok) state.errorMessage = result.message
  return result
}

export async function skipCookingFeedbackStore(
  input: RecordCookingHistoryInput
): Promise<FeedbackServiceResult<CookingHistoryEntry>> {
  const result = await skipCookingFeedback(input)
  if (!result.ok) state.errorMessage = result.message
  return result
}

export async function submitCookingFeedbackStore(
  input: SubmitCookingFeedbackInput
): Promise<FeedbackServiceResult<CookingFeedback>> {
  state.submitting = true
  const result = await submitCookingFeedback(input)
  state.submitting = false
  if (!result.ok) {
    state.errorMessage = result.message
    return result
  }
  state.items = [result.data, ...state.items.filter((item) => item.id !== result.data.id)]
  state.errorMessage = ''
  return result
}
