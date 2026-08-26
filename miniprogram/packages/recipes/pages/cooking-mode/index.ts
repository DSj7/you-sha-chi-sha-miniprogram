import type {
  CookingSession,
  CookingStepSnapshot,
  CookingTimer
} from '../../../../models/cooking'
import type { RecipeHeat } from '../../../../models/recipe'
import {
  completeCookingSessionStore,
  getCookingSessionState,
  loadCookingSessionStore,
  pauseCookingSessionStore,
  resetCookingSessionsStore,
  setCookingSessionStepStore,
  setCookingSessionTimerStore,
  updateCookingSessionNoteStore
} from '../../../../stores/cooking-session.store'
import {
  recordCookingHistoryStore,
  skipCookingFeedbackStore,
  submitCookingFeedbackStore
} from '../../../../stores/feedback.store'
import { getRecipeById } from '../../../../services/recipe.service'
import type { CookingFeedbackRating, CookingFeedbackTag } from '../../../../models/cooking'
import {
  createCookingTimer,
  pauseCookingTimer,
  resetCookingTimer,
  startCookingTimer,
  syncCookingTimer
} from '../../../../utils/cooking-timer'

type TimerViewStatus = 'idle' | CookingTimer['status']

interface CookingStepView {
  order: number
  text: string
  image: string
  heatText: string
  tips: string
  timerSeconds: number
}

interface CookingModeData {
  statusBarHeight: number
  navBarHeight: number
  capsuleReserveWidth: number
  loading: boolean
  errorTitle: string
  errorMessage: string
  canResetProgress: boolean
  sessionId: string
  recipeName: string
  currentStepIndex: number
  currentStepNumber: number
  totalSteps: number
  currentStep: CookingStepView
  isFirstStep: boolean
  isLastStep: boolean
  restoredVisible: boolean
  timerDurationSeconds: number
  timerRemainingSeconds: number
  timerStatus: TimerViewStatus
  timerSavePending: boolean
  otherTimerStepNumber: number
  otherTimerText: string
  busy: boolean
  exitModalVisible: boolean
  exitTimerRunning: boolean
  exiting: boolean
  completionVisible: boolean
  completionNote: string
  savingNote: boolean
  feedbackSubmitting: boolean
  resetModalVisible: boolean
  resettingProgress: boolean
}

interface CookingModePageInstance {
  data: CookingModeData
  session: CookingSession | null
  pendingTimer: CookingTimer | null
  timerInterval: ReturnType<typeof setInterval> | null
  restoreHintTimer: ReturnType<typeof setTimeout> | null
  timerTicking: boolean
  pageActive: boolean
  notifiedTimerKey: string
  leaveCapabilityWarned: boolean
  setData(data: Partial<CookingModeData>): void
  loadSession(sessionId: string, explicitResume?: boolean): Promise<void>
  applySession(session: CookingSession): void
  showRestoreHint(): void
  syncTimerFromClock(): Promise<void>
  retryPendingTimer(): Promise<boolean>
  saveTimer(timer: CookingTimer, showFailure?: boolean): Promise<boolean>
  startTimerLoop(): void
  stopTimerLoop(): void
  onTimerTick(): Promise<void>
  notifyTimerFinished(timer: CookingTimer, persist?: boolean): Promise<CookingTimer>
  refreshLeaveProtection(): void
  showLeaveCapabilityHint(): void
  disableLeaveProtection(): void
  setScreenAwake(keepScreenOn: boolean): void
  pauseRunningTimer(): Promise<boolean>
  changeStep(nextIndex: number): Promise<void>
  onCompleteCooking(): Promise<void>
  onFeedbackSubmit(event: {
    detail?: {
      rating?: CookingFeedbackRating
      tags?: CookingFeedbackTag[]
      note?: string
    }
  }): Promise<void>
  onFeedbackSkip(): Promise<void>
  navigateAway(): void
}

interface TimerComponentEvent {
  detail?: {
    activeStepNumber?: number
    durationSeconds?: number
    remainingSeconds?: number
    timerStatus?: TimerViewStatus
  }
}

interface CookingWxCapabilities {
  setKeepScreenOn?: (options: {
    keepScreenOn: boolean
    fail?: () => void
  }) => void
  enableAlertBeforeUnload?: (options: {
    message: string
    fail?: () => void
  }) => void
  disableAlertBeforeUnload?: (options?: {
    fail?: () => void
  }) => void
  vibrateLong?: (options?: {
    fail?: () => void
  }) => void
}

const EMPTY_STEP: CookingStepView = {
  order: 1,
  text: '',
  image: '',
  heatText: '',
  tips: '',
  timerSeconds: 0
}

const HEAT_TEXT: Record<RecipeHeat, string> = {
  none: '无需开火',
  low: '小火',
  medium: '中火',
  high: '大火'
}

function safeRouteValue(value: string | undefined): string {
  if (!value) return ''
  try {
    return decodeURIComponent(value)
  } catch (_error) {
    return value
  }
}

function getCookingLayoutMetrics(): Pick<CookingModeData, 'statusBarHeight' | 'navBarHeight' | 'capsuleReserveWidth'> {
  const windowInfo = wx.getWindowInfo()
  const statusBarHeight = windowInfo.statusBarHeight || 0
  const windowWidth = typeof windowInfo.windowWidth === 'number' ? windowInfo.windowWidth : 375
  const getMenuButtonRect = (wx as unknown as {
    getMenuButtonBoundingClientRect?: () => { top: number; left: number; height: number }
  }).getMenuButtonBoundingClientRect

  if (typeof getMenuButtonRect !== 'function') {
    return { statusBarHeight, navBarHeight: 48, capsuleReserveWidth: 112 }
  }

  const menuRect = getMenuButtonRect()
  const verticalGap = Math.max(menuRect.top - statusBarHeight, 4)
  return {
    statusBarHeight,
    navBarHeight: menuRect.height + verticalGap * 2,
    capsuleReserveWidth: Math.max(windowWidth - menuRect.left + 10, 112)
  }
}

function toStepView(step: CookingStepSnapshot | undefined): CookingStepView {
  if (!step) return EMPTY_STEP
  return {
    order: step.order,
    text: step.text,
    image: step.image || '',
    heatText: HEAT_TEXT[step.heat] || '',
    tips: step.tips || '',
    timerSeconds: Math.max(0, Math.floor(step.timerSeconds || 0))
  }
}

function formatTimerShort(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(safeSeconds / 60)
  const rest = safeSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

function timerKey(timer: CookingTimer): string {
  return `${timer.stepIndex}:${timer.startedAt || 0}:${timer.finishedAt || timer.targetAt || 0}`
}

function sameTimerState(left: CookingTimer, right: CookingTimer): boolean {
  return left.remainingSeconds === right.remainingSeconds
    && left.status === right.status
    && left.startedAt === right.startedAt
    && left.targetAt === right.targetAt
    && left.finishedAt === right.finishedAt
    && left.notifiedAt === right.notifiedAt
}

Page({
  session: null as CookingSession | null,
  pendingTimer: null as CookingTimer | null,
  timerInterval: null as ReturnType<typeof setInterval> | null,
  restoreHintTimer: null as ReturnType<typeof setTimeout> | null,
  timerTicking: false,
  pageActive: false,
  notifiedTimerKey: '',
  leaveCapabilityWarned: false,

  data: {
    statusBarHeight: 0,
    navBarHeight: 48,
    capsuleReserveWidth: 112,
    loading: true,
    errorTitle: '料理流程暂时没有打开',
    errorMessage: '',
    canResetProgress: false,
    sessionId: '',
    recipeName: '',
    currentStepIndex: 0,
    currentStepNumber: 1,
    totalSteps: 1,
    currentStep: EMPTY_STEP,
    isFirstStep: true,
    isLastStep: false,
    restoredVisible: false,
    timerDurationSeconds: 0,
    timerRemainingSeconds: 0,
    timerStatus: 'idle' as TimerViewStatus,
    timerSavePending: false,
    otherTimerStepNumber: 0,
    otherTimerText: '',
    busy: false,
    exitModalVisible: false,
    exitTimerRunning: false,
    exiting: false,
    completionVisible: false,
    completionNote: '',
    savingNote: false,
    feedbackSubmitting: false,
    resetModalVisible: false,
    resettingProgress: false
  },

  onLoad(this: CookingModePageInstance, options: Record<string, string | undefined>) {
    this.pageActive = true
    const sessionId = safeRouteValue(options.sessionId)
    this.setData({
      ...getCookingLayoutMetrics(),
      sessionId
    })
    this.setScreenAwake(true)

    if (!sessionId) {
      this.setData({
        loading: false,
        errorTitle: '没有找到料理进度',
        errorMessage: '请从菜谱详情或 AI 生成菜谱点击“开始料理”。'
      })
      return
    }

    void this.loadSession(sessionId, options.resumed === '1')
  },

  onShow(this: CookingModePageInstance) {
    this.pageActive = true
    this.setScreenAwake(true)
    const storeState = getCookingSessionState()
    if (storeState.session?.id === this.data.sessionId) {
      this.session = storeState.session
      this.applySession(storeState.session)
    }
    if (this.session && this.session.status !== 'completed') {
      void this.syncTimerFromClock()
    }
  },

  onHide(this: CookingModePageInstance) {
    this.pageActive = false
    this.stopTimerLoop()
    const timer = this.pendingTimer || this.session?.activeTimer
    if (timer && (this.pendingTimer || timer.status === 'running')) {
      const pending = this.pendingTimer || syncCookingTimer(timer)
      void setCookingSessionTimerStore(pending)
    }
  },

  onUnload(this: CookingModePageInstance) {
    this.pageActive = false
    this.stopTimerLoop()
    if (this.restoreHintTimer) {
      clearTimeout(this.restoreHintTimer)
      this.restoreHintTimer = null
    }
    const timer = this.pendingTimer || this.session?.activeTimer
    if (timer && (this.pendingTimer || timer.status === 'running')) {
      void setCookingSessionTimerStore(this.pendingTimer || syncCookingTimer(timer))
    }
    this.disableLeaveProtection()
    this.setScreenAwake(false)
  },

  async loadSession(this: CookingModePageInstance, sessionId: string, explicitResume = false) {
    this.setData({ loading: true, errorMessage: '' })
    const result = await loadCookingSessionStore(sessionId)
    if (!this.pageActive) return

    if (!result.ok) {
      this.session = null
      this.setData({
        loading: false,
        errorTitle: '料理进度暂时没有打开',
        errorMessage: result.message,
        canResetProgress: result.canReset === true
      })
      return
    }

    const session = result.data
    if (session.recipeSnapshot.steps.length === 0) {
      this.session = null
      this.setData({
        loading: false,
        errorTitle: '这份菜谱还没有步骤',
        errorMessage: '返回菜谱页确认料理步骤后，再开始料理。'
      })
      return
    }

    if (session.status === 'cancelled') {
      this.session = null
      this.setData({
        loading: false,
        errorTitle: '这次料理已经结束',
        errorMessage: '可以返回菜谱，再开启一次新的料理。'
      })
      return
    }

    this.session = session
    this.applySession(session)
    this.refreshLeaveProtection()

    if (session.status === 'completed') {
      const historyResult = await recordCookingHistoryStore({
        sessionId: session.id,
        recipeId: session.recipeId,
        recipeName: session.recipeName,
        completedAt: session.completedAt || session.updatedAt
      })
      if (!historyResult.ok) {
        wx.showToast({ title: historyResult.message, icon: 'none' })
      }
      this.setData({ completionVisible: true })
      return
    }

    const restored = explicitResume
      || session.currentStepIndex > 0
      || session.status === 'paused'
      || Boolean(session.activeTimer)
    if (restored) this.showRestoreHint()
    await this.syncTimerFromClock()
  },

  applySession(this: CookingModePageInstance, session: CookingSession) {
    const steps = session.recipeSnapshot.steps
    const maxIndex = Math.max(steps.length - 1, 0)
    const currentStepIndex = Math.min(Math.max(session.currentStepIndex, 0), maxIndex)
    const currentStep = toStepView(steps[currentStepIndex])
    const timer = this.pendingTimer || session.activeTimer
    const timerBelongsToStep = Boolean(timer && timer.stepIndex === currentStepIndex)
    const totalSteps = Math.max(session.totalSteps || steps.length, steps.length, 1)

    this.setData({
      loading: false,
      errorMessage: '',
      canResetProgress: false,
      sessionId: session.id,
      recipeName: session.recipeName || session.recipeSnapshot.name,
      currentStepIndex,
      currentStepNumber: currentStepIndex + 1,
      totalSteps,
      currentStep,
      isFirstStep: currentStepIndex === 0,
      isLastStep: currentStepIndex === steps.length - 1,
      timerDurationSeconds: currentStep.timerSeconds,
      timerRemainingSeconds: timerBelongsToStep && timer
        ? timer.remainingSeconds
        : currentStep.timerSeconds,
      timerStatus: timerBelongsToStep && timer ? timer.status : 'idle',
      timerSavePending: Boolean(this.pendingTimer),
      otherTimerStepNumber: timer && !timerBelongsToStep ? timer.stepIndex + 1 : 0,
      otherTimerText: timer && !timerBelongsToStep
        ? `${timer.status === 'running' ? '正在计时' : timer.status === 'finished' ? '计时已完成' : '计时已暂停'} · ${formatTimerShort(timer.remainingSeconds)}`
        : '',
      completionNote: session.note || '',
      completionVisible: session.status === 'completed' || this.data.completionVisible,
      busy: false
    })
  },

  showRestoreHint(this: CookingModePageInstance) {
    if (this.restoreHintTimer) clearTimeout(this.restoreHintTimer)
    this.setData({ restoredVisible: true })
    this.restoreHintTimer = setTimeout(() => {
      if (this.pageActive) this.setData({ restoredVisible: false })
      this.restoreHintTimer = null
    }, 2600)
  },

  async syncTimerFromClock(this: CookingModePageInstance) {
    if (this.pendingTimer) {
      await this.retryPendingTimer()
      return
    }

    const timer = this.session?.activeTimer
    if (!timer) {
      this.stopTimerLoop()
      if (this.session) this.applySession(this.session)
      return
    }

    if (timer.status === 'finished') {
      this.stopTimerLoop()
      this.applySession(this.session as CookingSession)
      await this.notifyTimerFinished(timer)
      return
    }

    if (timer.status !== 'running') {
      this.stopTimerLoop()
      if (this.session) this.applySession(this.session)
      return
    }

    const synced = syncCookingTimer(timer)
    const finishedNow = synced.status === 'finished'
    if (!sameTimerState(timer, synced)) {
      const saved = await this.saveTimer(synced, false)
      if (!saved) {
        if (finishedNow) {
          const acknowledged = await this.notifyTimerFinished(synced, false)
          this.pendingTimer = acknowledged
          this.setData({
            timerRemainingSeconds: 0,
            timerStatus: 'finished',
            timerSavePending: true
          })
        } else {
          this.setData({ timerRemainingSeconds: synced.remainingSeconds })
        }
        this.startTimerLoop()
        return
      }
    }
    if (finishedNow) {
      this.stopTimerLoop()
      await this.notifyTimerFinished(this.session?.activeTimer || synced)
      this.refreshLeaveProtection()
      return
    }
    this.startTimerLoop()
  },

  async retryPendingTimer(this: CookingModePageInstance): Promise<boolean> {
    const pending = this.pendingTimer
    if (!pending) return true
    const saved = await this.saveTimer(pending, false)
    if (!saved) {
      this.setData({
        timerRemainingSeconds: pending.remainingSeconds,
        timerStatus: pending.status,
        timerSavePending: true
      })
      this.startTimerLoop()
      return false
    }

    this.pendingTimer = null
    this.setData({ timerSavePending: false })
    if (pending.status === 'finished') this.stopTimerLoop()
    this.refreshLeaveProtection()
    return true
  },

  async saveTimer(this: CookingModePageInstance, timer: CookingTimer, showFailure = true): Promise<boolean> {
    const result = await setCookingSessionTimerStore(timer)
    if (!result.ok) {
      if (showFailure) wx.showToast({ title: result.message, icon: 'none' })
      return false
    }
    this.session = result.data
    this.applySession(result.data)
    return true
  },

  startTimerLoop(this: CookingModePageInstance) {
    this.stopTimerLoop()
    if (!this.pageActive || (!this.pendingTimer && this.session?.activeTimer?.status !== 'running')) return
    this.timerInterval = setInterval(() => {
      void this.onTimerTick()
    }, 1000)
  },

  stopTimerLoop(this: CookingModePageInstance) {
    if (this.timerInterval) {
      clearInterval(this.timerInterval)
      this.timerInterval = null
    }
  },

  async onTimerTick(this: CookingModePageInstance) {
    if (this.timerTicking || !this.pageActive) return
    if (this.pendingTimer) {
      this.timerTicking = true
      await this.retryPendingTimer()
      this.timerTicking = false
      return
    }
    const timer = this.session?.activeTimer
    if (!timer || timer.status !== 'running') {
      this.stopTimerLoop()
      return
    }

    this.timerTicking = true
    const synced = syncCookingTimer(timer)
    const finishedNow = synced.status === 'finished'
    const saved = await this.saveTimer(synced, false)
    this.timerTicking = false

    if (!saved) {
      if (finishedNow) {
        const acknowledged = await this.notifyTimerFinished(synced, false)
        this.pendingTimer = acknowledged
        this.setData({
          timerRemainingSeconds: 0,
          timerStatus: 'finished',
          timerSavePending: true
        })
      } else {
        this.setData({ timerRemainingSeconds: synced.remainingSeconds })
      }
      return
    }

    if (finishedNow) {
      this.stopTimerLoop()
      await this.notifyTimerFinished(this.session?.activeTimer || synced)
      this.refreshLeaveProtection()
    }
  },

  async notifyTimerFinished(
    this: CookingModePageInstance,
    timer: CookingTimer,
    persist = true
  ): Promise<CookingTimer> {
    if (timer.status !== 'finished' || timer.notifiedAt != null) return timer
    const key = timerKey(timer)
    if (this.notifiedTimerKey === key) return timer
    this.notifiedTimerKey = key
    const vibrateLong = (wx as unknown as CookingWxCapabilities).vibrateLong
    if (typeof vibrateLong === 'function') {
      try {
        vibrateLong({ fail: () => undefined })
      } catch (_error) {
        // Toast below is the universal fallback.
      }
    }
    wx.showToast({ title: '计时完成，可以进入下一步了', icon: 'none', duration: 2600 })
    const notifiedAt = Date.now()
    const acknowledged = {
      ...timer,
      notifiedAt,
      updatedAt: notifiedAt
    }
    if (persist) {
      const saved = await this.saveTimer(acknowledged, false)
      if (!saved) {
        this.pendingTimer = acknowledged
        this.setData({ timerSavePending: true })
        this.startTimerLoop()
      }
    }
    return acknowledged
  },

  refreshLeaveProtection(this: CookingModePageInstance) {
    if (!this.session || this.session.status === 'completed' || this.session.status === 'cancelled') {
      this.disableLeaveProtection()
      return
    }
    const enableAlert = (wx as unknown as CookingWxCapabilities).enableAlertBeforeUnload
    if (typeof enableAlert !== 'function') {
      this.showLeaveCapabilityHint()
      return
    }
    const running = (this.pendingTimer || this.session.activeTimer)?.status === 'running'
    try {
      enableAlert({
        message: running
          ? '计时仍在进行。确认离开吗？当前料理进度会为你保留。'
          : '确认离开当前料理流程吗？当前进度会为你保留。',
        fail: () => this.showLeaveCapabilityHint()
      })
    } catch (_error) {
      this.showLeaveCapabilityHint()
    }
  },

  showLeaveCapabilityHint(this: CookingModePageInstance) {
    if (this.leaveCapabilityWarned) return
    this.leaveCapabilityWarned = true
    wx.showToast({ title: '请用左上角退出', icon: 'none', duration: 2600 })
  },

  disableLeaveProtection(this: CookingModePageInstance) {
    const disableAlert = (wx as unknown as CookingWxCapabilities).disableAlertBeforeUnload
    if (typeof disableAlert !== 'function') return
    try {
      disableAlert({ fail: () => undefined })
    } catch (_error) {
      // Optional capability.
    }
  },

  setScreenAwake(this: CookingModePageInstance, keepScreenOn: boolean) {
    const setKeepScreenOn = (wx as unknown as CookingWxCapabilities).setKeepScreenOn
    if (typeof setKeepScreenOn !== 'function') return
    try {
      setKeepScreenOn({ keepScreenOn, fail: () => undefined })
    } catch (_error) {
      // Optional capability.
    }
  },

  async onTimerStart(this: CookingModePageInstance, _event: TimerComponentEvent) {
    if (!this.session || this.data.busy || this.data.timerSavePending || this.data.timerDurationSeconds <= 0) return
    this.setData({ busy: true })
    const timer = startCookingTimer(createCookingTimer(
      this.data.currentStepIndex,
      this.data.timerDurationSeconds
    ))
    const saved = await this.saveTimer(timer)
    this.setData({ busy: false })
    if (!saved) return
    this.notifiedTimerKey = ''
    this.refreshLeaveProtection()
    this.startTimerLoop()
  },

  async onTimerPause(this: CookingModePageInstance, _event: TimerComponentEvent) {
    const timer = this.session?.activeTimer
    if (!timer || timer.stepIndex !== this.data.currentStepIndex || timer.status !== 'running' || this.data.busy || this.data.timerSavePending) return
    this.setData({ busy: true })
    this.stopTimerLoop()
    const saved = await this.saveTimer(pauseCookingTimer(syncCookingTimer(timer)))
    this.setData({ busy: false })
    if (!saved) this.startTimerLoop()
    this.refreshLeaveProtection()
  },

  async onTimerResume(this: CookingModePageInstance, _event: TimerComponentEvent) {
    const timer = this.session?.activeTimer
    if (!timer || timer.stepIndex !== this.data.currentStepIndex || timer.status !== 'paused' || this.data.busy || this.data.timerSavePending) return
    this.setData({ busy: true })
    const saved = await this.saveTimer(startCookingTimer(timer))
    this.setData({ busy: false })
    if (!saved) return
    this.notifiedTimerKey = ''
    this.refreshLeaveProtection()
    this.startTimerLoop()
  },

  async onTimerReset(this: CookingModePageInstance, _event: TimerComponentEvent) {
    const timer = this.session?.activeTimer
    if (!timer || timer.stepIndex !== this.data.currentStepIndex || this.data.busy || this.data.timerSavePending) return
    this.setData({ busy: true })
    this.stopTimerLoop()
    // Keep the domain reset behavior covered while presenting reset as a fresh,
    // idle timer in the first version of the single-timer UI.
    resetCookingTimer(timer)
    const result = await setCookingSessionTimerStore(null)
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      if (timer.status === 'running') this.startTimerLoop()
    } else {
      this.session = result.data
      this.applySession(result.data)
    }
    this.setData({ busy: false })
    this.notifiedTimerKey = ''
    this.refreshLeaveProtection()
  },

  async pauseRunningTimer(this: CookingModePageInstance): Promise<boolean> {
    if (this.pendingTimer) {
      return this.retryPendingTimer()
    }
    const timer = this.session?.activeTimer
    if (!timer || timer.status !== 'running') return true
    this.stopTimerLoop()
    const saved = await this.saveTimer(pauseCookingTimer(syncCookingTimer(timer)))
    if (!saved && this.pageActive) this.startTimerLoop()
    return saved
  },

  async changeStep(this: CookingModePageInstance, nextIndex: number) {
    if (!this.session || this.data.busy || this.data.timerSavePending || nextIndex === this.data.currentStepIndex) return
    const maxIndex = this.session.recipeSnapshot.steps.length - 1
    if (nextIndex < 0 || nextIndex > maxIndex) return

    this.setData({ busy: true })
    const wasRunning = this.session.activeTimer?.status === 'running'
    if (wasRunning) {
      const paused = await this.pauseRunningTimer()
      if (!paused) {
        this.setData({ busy: false })
        return
      }
    }

    const result = await setCookingSessionStepStore(nextIndex)
    if (!result.ok) {
      this.setData({ busy: false })
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    this.session = result.data
    this.applySession(result.data)
    this.refreshLeaveProtection()
    if (wasRunning) {
      wx.showToast({ title: '计时已暂停，返回本步可继续', icon: 'none' })
    }
  },

  onPreviousStep(this: CookingModePageInstance) {
    if (this.data.isFirstStep) return
    void this.changeStep(this.data.currentStepIndex - 1)
  },

  onNextStep(this: CookingModePageInstance) {
    if (this.data.isLastStep) {
      void this.onCompleteCooking()
      return
    }
    void this.changeStep(this.data.currentStepIndex + 1)
  },

  onReturnToTimedStep(this: CookingModePageInstance) {
    const timer = this.session?.activeTimer
    if (!timer) return
    void this.changeStep(timer.stepIndex)
  },

  async onCompleteCooking(this: CookingModePageInstance) {
    if (!this.session || this.data.busy || this.data.timerSavePending) return
    this.setData({ busy: true })
    const paused = await this.pauseRunningTimer()
    if (!paused) {
      this.setData({ busy: false })
      return
    }
    const result = await completeCookingSessionStore(this.data.completionNote.trim())
    if (!result.ok) {
      this.setData({ busy: false })
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    this.session = result.data
    const historyResult = await recordCookingHistoryStore({
      sessionId: result.data.id,
      recipeId: result.data.recipeId,
      recipeName: result.data.recipeName,
      completedAt: result.data.completedAt || Date.now()
    })
    if (!historyResult.ok) {
      wx.showToast({ title: historyResult.message, icon: 'none' })
    }
    this.disableLeaveProtection()
    this.applySession(result.data)
    this.setData({
      busy: false,
      exitModalVisible: false,
      completionVisible: true
    })
  },

  onRequestExit(this: CookingModePageInstance) {
    if (!this.session || this.session.status === 'completed') {
      this.disableLeaveProtection()
      this.navigateAway()
      return
    }
    this.setData({
      exitModalVisible: true,
      exitTimerRunning: (this.pendingTimer || this.session.activeTimer)?.status === 'running'
    })
  },

  onCancelExit(this: CookingModePageInstance) {
    if (!this.data.exiting) this.setData({ exitModalVisible: false })
  },

  async onConfirmExit(this: CookingModePageInstance) {
    if (!this.session || this.data.exiting) return
    this.setData({ exiting: true })
    const pausedTimer = await this.pauseRunningTimer()
    if (!pausedTimer) {
      this.setData({ exiting: false })
      return
    }
    const result = await pauseCookingSessionStore()
    if (!result.ok) {
      this.setData({ exiting: false })
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    this.session = result.data
    this.applySession(result.data)
    this.disableLeaveProtection()
    wx.showToast({ title: '已为你保存当前进度', icon: 'none', duration: 1600 })
    this.navigateAway()
  },

  onCompletionNoteInput(this: CookingModePageInstance, event: { detail?: { value?: string } }) {
    this.setData({ completionNote: event.detail?.value || '' })
  },

  async onSaveCompletionNote(this: CookingModePageInstance) {
    if (this.data.savingNote) return
    this.setData({ savingNote: true })
    const result = await updateCookingSessionNoteStore(this.data.completionNote.trim())
    if (!result.ok) {
      this.setData({ savingNote: false })
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    this.session = result.data
    this.setData({ savingNote: false })
    wx.showToast({ title: '这份料理心意已记下', icon: 'none' })
    this.navigateAway()
  },

  onSkipCompletionNote(this: CookingModePageInstance) {
    if (this.data.savingNote) return
    this.navigateAway()
  },

  async onFeedbackSubmit(
    this: CookingModePageInstance,
    event: {
      detail?: {
        rating?: CookingFeedbackRating
        tags?: CookingFeedbackTag[]
        note?: string
      }
    }
  ) {
    if (!this.session || this.data.feedbackSubmitting || !event.detail?.rating) return
    this.setData({ feedbackSubmitting: true })
    const recipe = await getRecipeById(this.session.recipeId)
    const result = await submitCookingFeedbackStore({
      sessionId: this.session.id,
      recipeId: this.session.recipeId,
      recipeName: this.session.recipeName,
      rating: event.detail.rating,
      tags: event.detail.tags || [],
      note: event.detail.note || '',
      recipeTags: recipe?.tags || [],
      ingredientIds: recipe?.ingredientIds || this.session.recipeSnapshot.ingredientIds
    })
    this.setData({ feedbackSubmitting: false })
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    wx.showToast({ title: '已记录你的口味偏好', icon: 'success' })
    this.navigateAway()
  },

  async onFeedbackSkip(this: CookingModePageInstance) {
    if (!this.session || this.data.feedbackSubmitting) return
    this.setData({ feedbackSubmitting: true })
    const result = await skipCookingFeedbackStore({
      sessionId: this.session.id,
      recipeId: this.session.recipeId,
      recipeName: this.session.recipeName,
      completedAt: this.session.completedAt || Date.now()
    })
    this.setData({ feedbackSubmitting: false })
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    this.navigateAway()
  },

  onRetry(this: CookingModePageInstance) {
    if (this.data.canResetProgress) {
      this.setData({ resetModalVisible: true })
      return
    }
    if (this.data.sessionId) void this.loadSession(this.data.sessionId)
  },

  onCancelResetProgress(this: CookingModePageInstance) {
    if (!this.data.resettingProgress) this.setData({ resetModalVisible: false })
  },

  async onConfirmResetProgress(this: CookingModePageInstance) {
    if (this.data.resettingProgress) return
    this.setData({ resettingProgress: true })
    const result = await resetCookingSessionsStore()
    if (!result.ok) {
      this.setData({ resettingProgress: false })
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    this.setData({ resettingProgress: false, resetModalVisible: false })
    this.disableLeaveProtection()
    wx.showToast({ title: '料理进度已重置，可重新开始', icon: 'none' })
    this.navigateAway()
  },

  onErrorBack(this: CookingModePageInstance) {
    this.disableLeaveProtection()
    this.navigateAway()
  },

  navigateAway(this: CookingModePageInstance) {
    this.stopTimerLoop()
    this.disableLeaveProtection()
    this.setScreenAwake(false)
    if (getCurrentPages().length > 1) {
      wx.navigateBack({ delta: 1 })
      return
    }
    wx.switchTab({ url: '/pages/index/index' })
  },

  noop() {
    // Prevent modal taps and touch movement from reaching the page beneath.
  }
})
