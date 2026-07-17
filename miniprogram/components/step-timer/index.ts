type TimerStatus = 'idle' | 'running' | 'paused' | 'finished'

function normalizeSeconds(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.floor(value))
}

function formatSeconds(value: number): string {
  const seconds = normalizeSeconds(value)
  const minutesPart = Math.floor(seconds / 60)
  const secondsPart = seconds % 60
  return `${String(minutesPart).padStart(2, '0')}:${String(secondsPart).padStart(2, '0')}`
}

function normalizeStatus(value: string): TimerStatus {
  if (value === 'running' || value === 'paused' || value === 'finished') {
    return value
  }
  return 'idle'
}

interface TimerDisplayData {
  displayTime: string
  hasDuration: boolean
  normalizedStatus: TimerStatus
  statusText: string
}

function buildDisplayData(
  durationValue: number,
  remainingValue: number,
  statusValue: string
): TimerDisplayData {
  const durationSeconds = normalizeSeconds(durationValue)
  const remainingSeconds = normalizeSeconds(remainingValue)
  const normalizedStatus = normalizeStatus(statusValue)
  const secondsToDisplay = normalizedStatus === 'idle' && remainingSeconds === 0
    ? durationSeconds
    : remainingSeconds
  const statusTextMap: Record<TimerStatus, string> = {
    idle: '本步骤建议用时',
    running: '计时进行中',
    paused: '计时已暂停',
    finished: '计时完成'
  }

  return {
    displayTime: formatSeconds(secondsToDisplay),
    hasDuration: durationSeconds > 0,
    normalizedStatus,
    statusText: statusTextMap[normalizedStatus]
  }
}

function buildEventDetail(
  activeStepNumber: number,
  durationSeconds: number,
  remainingSeconds: number,
  timerStatus: string
) {
  return {
    activeStepNumber,
    durationSeconds: normalizeSeconds(durationSeconds),
    remainingSeconds: normalizeSeconds(remainingSeconds),
    timerStatus: normalizeStatus(timerStatus)
  }
}

Component({
  properties: {
    durationSeconds: { type: Number, value: 0 },
    remainingSeconds: { type: Number, value: 0 },
    timerStatus: { type: String, value: 'idle' },
    disabled: { type: Boolean, value: false },
    activeStepNumber: { type: Number, value: 0 }
  },

  data: {
    displayTime: '00:00',
    hasDuration: false,
    normalizedStatus: 'idle' as TimerStatus,
    statusText: '本步骤建议用时'
  },

  observers: {
    'durationSeconds, remainingSeconds, timerStatus'() {
      this.setData(buildDisplayData(
        this.data.durationSeconds,
        this.data.remainingSeconds,
        this.data.timerStatus
      ))
    }
  },

  lifetimes: {
    attached() {
      this.setData(buildDisplayData(
        this.data.durationSeconds,
        this.data.remainingSeconds,
        this.data.timerStatus
      ))
    }
  },

  methods: {
    onStart() {
      if (this.data.disabled || normalizeSeconds(this.data.durationSeconds) === 0) return
      this.triggerEvent('start', buildEventDetail(
        this.data.activeStepNumber,
        this.data.durationSeconds,
        this.data.remainingSeconds,
        this.data.timerStatus
      ))
    },

    onPause() {
      if (this.data.disabled || normalizeSeconds(this.data.durationSeconds) === 0) return
      this.triggerEvent('pause', buildEventDetail(
        this.data.activeStepNumber,
        this.data.durationSeconds,
        this.data.remainingSeconds,
        this.data.timerStatus
      ))
    },

    onResume() {
      if (this.data.disabled || normalizeSeconds(this.data.durationSeconds) === 0) return
      this.triggerEvent('resume', buildEventDetail(
        this.data.activeStepNumber,
        this.data.durationSeconds,
        this.data.remainingSeconds,
        this.data.timerStatus
      ))
    },

    onReset() {
      if (this.data.disabled || normalizeSeconds(this.data.durationSeconds) === 0) return
      this.triggerEvent('reset', buildEventDetail(
        this.data.activeStepNumber,
        this.data.durationSeconds,
        this.data.remainingSeconds,
        this.data.timerStatus
      ))
    }
  }
})
