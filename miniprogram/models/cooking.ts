import type { RecipeDifficulty, RecipeHeat } from './recipe'

export type CookingRecipeSource = 'local' | 'generated'
export type CookingSessionStatus = 'active' | 'paused' | 'completed' | 'cancelled'
export type CookingTimerStatus = 'running' | 'paused' | 'finished'
export type CookingFeedbackRating = 1 | 2 | 3 | 4 | 5
export type CookingFeedbackTag =
  | '好吃'
  | '一般'
  | '太咸'
  | '太辣'
  | '太淡'
  | '步骤太难'
  | '时间太长'
  | '下次还会做'
  | '不符合我的口味'
export type CookingHistoryFeedbackStatus = 'pending' | 'submitted' | 'skipped'

export interface CookingStepSnapshot {
  order: number
  text: string
  heat: RecipeHeat
  timerSeconds: number
  tips: string
  image?: string
}

export interface CookingRecipeSnapshot {
  id: string
  name: string
  description: string
  timeMinutes: number
  difficulty: RecipeDifficulty
  servings: number
  ingredientIds: string[]
  steps: CookingStepSnapshot[]
}

export interface CookingTimer {
  stepIndex: number
  durationSeconds: number
  remainingSeconds: number
  status: CookingTimerStatus
  startedAt: number | null
  targetAt: number | null
  finishedAt: number | null
  notifiedAt: number | null
  updatedAt: number
}

export interface CookingSession {
  id: string
  recipeId: string
  recipeName: string
  recipeSource: CookingRecipeSource
  recipeSnapshot: CookingRecipeSnapshot
  currentStepIndex: number
  totalSteps: number
  status: CookingSessionStatus
  startedAt: number
  updatedAt: number
  completedAt: number | null
  activeTimer: CookingTimer | null
  note: string
}

export interface CookingFeedback {
  id: string
  sessionId?: string
  recipeId: string
  recipeName: string
  rating: CookingFeedbackRating
  tags: CookingFeedbackTag[]
  note: string
  recipeTags: string[]
  ingredientIds: string[]
  createdAt: number
  updatedAt: number
}

export interface CookingHistoryEntry {
  id: string
  sessionId?: string
  recipeId: string
  recipeName: string
  completedAt: number
  feedbackStatus: CookingHistoryFeedbackStatus
  feedbackId?: string
  updatedAt: number
}
