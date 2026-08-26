const assert = require('assert')
const fs = require('fs')
const Module = require('module')
const path = require('path')
const ts = require('typescript')

require.extensions['.ts'] = function loadTs(module, filename) {
  const source = fs.readFileSync(filename, 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    },
    fileName: filename
  }).outputText
  module._compile(output, filename)
}

const root = path.resolve(__dirname, '..')
const pagePath = 'miniprogram/packages/recipes/pages/cooking-mode/index.ts'

const realDateNow = Date.now
const realSetInterval = global.setInterval
const realClearInterval = global.clearInterval
const realSetTimeout = global.setTimeout
const realClearTimeout = global.clearTimeout

const fakeClock = {
  now: 1_800_000_000_000,
  nextTimerId: 1,
  intervals: new Map(),
  timeouts: new Map()
}

Date.now = () => fakeClock.now
global.setInterval = (callback, delay) => {
  const id = fakeClock.nextTimerId++
  fakeClock.intervals.set(id, { callback, delay })
  return id
}
global.clearInterval = (id) => {
  fakeClock.intervals.delete(id)
}
global.setTimeout = (callback, delay) => {
  const id = fakeClock.nextTimerId++
  fakeClock.timeouts.set(id, { callback, delay })
  return id
}
global.clearTimeout = (id) => {
  fakeClock.timeouts.delete(id)
}

const wxCalls = {
  keepScreenOn: [],
  enableAlertBeforeUnload: [],
  disableAlertBeforeUnload: [],
  vibrateLong: [],
  toast: [],
  navigateBack: [],
  switchTab: []
}

global.wx = {
  getWindowInfo: () => ({ statusBarHeight: 44, windowWidth: 390 }),
  getMenuButtonBoundingClientRect: () => ({ top: 52, left: 292, height: 32 }),
  setKeepScreenOn: (options) => wxCalls.keepScreenOn.push(options),
  enableAlertBeforeUnload: (options) => wxCalls.enableAlertBeforeUnload.push(options),
  disableAlertBeforeUnload: (options) => wxCalls.disableAlertBeforeUnload.push(options || {}),
  vibrateLong: (options) => wxCalls.vibrateLong.push(options || {}),
  showToast: (options) => wxCalls.toast.push(options),
  navigateBack: (options) => wxCalls.navigateBack.push(options),
  switchTab: (options) => wxCalls.switchTab.push(options)
}
global.getCurrentPages = () => [{ route: 'packages/recipes/pages/recipe-detail/index' }, { route: 'packages/recipes/pages/cooking-mode/index' }]

function clone(value) {
  return value === null || value === undefined
    ? value
    : JSON.parse(JSON.stringify(value))
}

function last(items) {
  return items[items.length - 1]
}

function resetWxCalls() {
  Object.values(wxCalls).forEach((calls) => calls.splice(0, calls.length))
}

function settle() {
  return new Promise((resolve) => setImmediate(resolve))
}

function loadRegisteredDefinition(relativePath, registrationName, mocks = {}) {
  const filename = path.join(root, relativePath)
  const originalLoad = Module._load
  const previousRegistration = global[registrationName]
  let definition

  Module._load = function loadWithMocks(request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(mocks, request)) {
      return mocks[request]
    }
    return originalLoad.call(this, request, parent, isMain)
  }
  global[registrationName] = (registeredDefinition) => {
    definition = registeredDefinition
  }

  try {
    delete require.cache[require.resolve(filename)]
    require(filename)
  } finally {
    Module._load = originalLoad
    if (previousRegistration === undefined) {
      delete global[registrationName]
    } else {
      global[registrationName] = previousRegistration
    }
  }

  assert(definition, `${relativePath} 没有注册 ${registrationName}`)
  return definition
}

function createPage(definition) {
  return {
    ...definition,
    data: clone(definition.data),
    setData(update) {
      Object.assign(this.data, update)
    }
  }
}

function makeSession({
  id = 'session/cooking flow',
  currentStepIndex = 0,
  status = 'active',
  activeTimer = null,
  note = ''
} = {}) {
  const steps = [
    {
      order: 1,
      text: '将番茄切成大小均匀的块。',
      heat: 'none',
      timerSeconds: 3,
      tips: '保留汁水，切好后尽快下锅。',
      image: '/images/cooking/tomato.jpg'
    },
    {
      order: 2,
      text: '中火翻炒，直到番茄开始出汁。',
      heat: 'medium',
      timerSeconds: 0,
      tips: '轻轻翻动，避免压碎。',
      image: ''
    },
    {
      order: 3,
      text: '转小火收汁，盛盘即可。',
      heat: 'low',
      timerSeconds: 2,
      tips: '保留少量汤汁，口感更柔润。',
      image: ''
    }
  ]

  return {
    id,
    recipeId: 'recipe_tomato_test',
    recipeName: '主厨番茄慢炖',
    recipeSource: 'local',
    recipeSnapshot: {
      id: 'recipe_tomato_test',
      name: '主厨番茄慢炖',
      description: '用于沉浸式料理流程测试',
      timeMinutes: 15,
      difficulty: 'easy',
      servings: 2,
      ingredientIds: ['ing_tomato'],
      steps
    },
    currentStepIndex,
    totalSteps: steps.length,
    startedAt: fakeClock.now - 30_000,
    updatedAt: fakeClock.now,
    completedAt: status === 'completed' ? fakeClock.now : null,
    status,
    activeTimer: clone(activeTimer),
    note
  }
}

const storeHarness = {
  session: null,
  calls: {
    load: [],
    step: [],
    timer: [],
    pause: 0,
    reset: 0,
    complete: [],
    note: []
  },
  loadFailure: null,
  timerFailureOnce: false,

  reset(session) {
    this.session = clone(session)
    this.calls.load.length = 0
    this.calls.step.length = 0
    this.calls.timer.length = 0
    this.calls.pause = 0
    this.calls.reset = 0
    this.calls.complete.length = 0
    this.calls.note.length = 0
    this.loadFailure = null
    this.timerFailureOnce = false
  },

  ok() {
    return { ok: true, message: 'ok', data: clone(this.session) }
  },

  getCookingSessionState() {
    return {
      session: clone(this.session),
      loading: false,
      errorMessage: '',
      loadedAt: fakeClock.now
    }
  },

  async loadCookingSessionStore(id) {
    this.calls.load.push(id)
    if (this.loadFailure) return this.loadFailure
    if (!this.session || this.session.id !== id) {
      return { ok: false, message: '没有找到测试料理进度' }
    }
    return this.ok()
  },

  async setCookingSessionStepStore(index) {
    this.calls.step.push(index)
    this.session = {
      ...this.session,
      currentStepIndex: index,
      status: 'active',
      updatedAt: fakeClock.now
    }
    return this.ok()
  },

  async setCookingSessionTimerStore(timer) {
    this.calls.timer.push(clone(timer))
    if (this.timerFailureOnce) {
      this.timerFailureOnce = false
      return { ok: false, message: '测试写入失败' }
    }
    this.session = {
      ...this.session,
      activeTimer: clone(timer),
      status: 'active',
      updatedAt: fakeClock.now
    }
    return this.ok()
  },

  async pauseCookingSessionStore() {
    this.calls.pause += 1
    this.session = {
      ...this.session,
      status: 'paused',
      updatedAt: fakeClock.now
    }
    return this.ok()
  },

  async resetCookingSessionsStore() {
    this.calls.reset += 1
    this.session = null
    return { ok: true, data: [] }
  },

  async completeCookingSessionStore(note) {
    this.calls.complete.push(note)
    this.session = {
      ...this.session,
      status: 'completed',
      activeTimer: null,
      note: note || this.session.note,
      completedAt: fakeClock.now,
      updatedAt: fakeClock.now
    }
    return this.ok()
  },

  async updateCookingSessionNoteStore(note) {
    this.calls.note.push(note)
    this.session = {
      ...this.session,
      note,
      updatedAt: fakeClock.now
    }
    return this.ok()
  }
}

const storeMock = {
  getCookingSessionState: storeHarness.getCookingSessionState.bind(storeHarness),
  loadCookingSessionStore: storeHarness.loadCookingSessionStore.bind(storeHarness),
  setCookingSessionStepStore: storeHarness.setCookingSessionStepStore.bind(storeHarness),
  setCookingSessionTimerStore: storeHarness.setCookingSessionTimerStore.bind(storeHarness),
  pauseCookingSessionStore: storeHarness.pauseCookingSessionStore.bind(storeHarness),
  resetCookingSessionsStore: storeHarness.resetCookingSessionsStore.bind(storeHarness),
  completeCookingSessionStore: storeHarness.completeCookingSessionStore.bind(storeHarness),
  updateCookingSessionNoteStore: storeHarness.updateCookingSessionNoteStore.bind(storeHarness)
}

const feedbackHarness = {
  recorded: [],
  submitted: [],
  skipped: [],
  reset() {
    this.recorded.length = 0
    this.submitted.length = 0
    this.skipped.length = 0
  },
  async recordCookingHistoryStore(input) {
    this.recorded.push(clone(input))
    return { ok: true, data: input }
  },
  async submitCookingFeedbackStore(input) {
    this.submitted.push(clone(input))
    return { ok: true, data: { ...input, id: `feedback:${input.sessionId}` } }
  },
  async skipCookingFeedbackStore(input) {
    this.skipped.push(clone(input))
    return { ok: true, data: input }
  }
}

const pageDefinition = loadRegisteredDefinition(pagePath, 'Page', {
  '../../../../stores/cooking-session.store': storeMock,
  '../../../../stores/feedback.store': {
    recordCookingHistoryStore: feedbackHarness.recordCookingHistoryStore.bind(feedbackHarness),
    submitCookingFeedbackStore: feedbackHarness.submitCookingFeedbackStore.bind(feedbackHarness),
    skipCookingFeedbackStore: feedbackHarness.skipCookingFeedbackStore.bind(feedbackHarness)
  },
  '../../../../services/recipe.service': {
    getRecipeById: async () => ({
      tags: ['家常'],
      ingredientIds: ['ing_tomato']
    })
  }
})
const timerComponentDefinition = loadRegisteredDefinition(
  'miniprogram/components/step-timer/index.ts',
  'Component'
)
const stepCardComponentDefinition = loadRegisteredDefinition(
  'miniprogram/components/cooking-step-card/index.ts',
  'Component'
)

async function loadPage(session, options = {}) {
  storeHarness.reset(session)
  feedbackHarness.reset()
  resetWxCalls()
  const page = createPage(pageDefinition)
  page.onLoad({
    sessionId: encodeURIComponent(session.id),
    resumed: '0',
    ...options
  })
  await settle()
  return page
}

function unloadPage(page) {
  page.onUnload()
  assert.strictEqual(page.timerInterval, null, '页面卸载后不得残留 interval')
}

async function testSessionLoadAndRestore() {
  const session = makeSession({ currentStepIndex: 1, status: 'paused' })
  const page = await loadPage(session, { resumed: '1' })

  assert.deepStrictEqual(storeHarness.calls.load, [session.id], '应解码 sessionId 并按 id 读取会话')
  assert.strictEqual(page.data.loading, false)
  assert.strictEqual(page.data.currentStepIndex, 1)
  assert.strictEqual(page.data.currentStepNumber, 2)
  assert.strictEqual(page.data.totalSteps, 3)
  assert.strictEqual(page.data.currentStep.text, session.recipeSnapshot.steps[1].text)
  assert.strictEqual(page.data.currentStep.heatText, '中火')
  assert.strictEqual(page.data.restoredVisible, true, '恢复会话应显示恢复提示')
  assert.strictEqual(last(wxCalls.keepScreenOn).keepScreenOn, true, '进入页面应尝试保持屏幕常亮')
  assert(wxCalls.enableAlertBeforeUnload.length > 0, '活动会话应启用离页提醒能力')

  unloadPage(page)
  assert.strictEqual(last(wxCalls.keepScreenOn).keepScreenOn, false, '卸载页面应关闭屏幕常亮')
}

async function testStepNavigationBoundaries() {
  const page = await loadPage(makeSession())

  assert.strictEqual(page.data.isFirstStep, true)
  page.onPreviousStep()
  await settle()
  assert.deepStrictEqual(storeHarness.calls.step, [], '第一步点击上一步不得写入越界步骤')
  assert.strictEqual(page.data.currentStepIndex, 0)

  page.onNextStep()
  await settle()
  assert.deepStrictEqual(storeHarness.calls.step, [1])
  assert.strictEqual(page.data.currentStepIndex, 1)
  assert.strictEqual(page.data.currentStepNumber, 2)
  assert.strictEqual(page.data.isFirstStep, false)
  assert.strictEqual(page.data.isLastStep, false)

  page.onPreviousStep()
  await settle()
  assert.deepStrictEqual(storeHarness.calls.step, [1, 0])
  assert.strictEqual(page.data.currentStepIndex, 0)

  await page.changeStep(2)
  assert.strictEqual(page.data.currentStepNumber, 3)
  assert.strictEqual(page.data.isLastStep, true)
  unloadPage(page)
}

async function testTimerControlsAndFinishedAlert() {
  const page = await loadPage(makeSession())

  await page.onTimerStart({})
  assert.strictEqual(page.data.timerStatus, 'running')
  assert.strictEqual(page.data.timerRemainingSeconds, 3)
  assert.strictEqual(fakeClock.intervals.size, 1, '开始计时应创建唯一 interval')
  assert(last(wxCalls.enableAlertBeforeUnload).message.includes('计时仍在进行'))

  fakeClock.now += 1_000
  await page.onTimerPause({})
  assert.strictEqual(page.data.timerStatus, 'paused')
  assert.strictEqual(page.data.timerRemainingSeconds, 2)
  assert.strictEqual(fakeClock.intervals.size, 0, '暂停计时应清理 interval')

  fakeClock.now += 5_000
  await page.onTimerResume({})
  assert.strictEqual(page.data.timerStatus, 'running')
  assert.strictEqual(page.data.timerRemainingSeconds, 2, '暂停期间不应消耗剩余时间')
  assert.strictEqual(fakeClock.intervals.size, 1)

  await page.onTimerReset({})
  assert.strictEqual(page.data.timerStatus, 'idle')
  assert.strictEqual(page.data.timerRemainingSeconds, 3)
  assert.strictEqual(storeHarness.session.activeTimer, null)
  assert.strictEqual(last(storeHarness.calls.timer), null)
  assert.strictEqual(fakeClock.intervals.size, 0)

  await page.onTimerStart({})
  fakeClock.now += 3_000
  await page.onTimerTick()
  assert.strictEqual(page.data.timerStatus, 'finished')
  assert.strictEqual(page.data.timerRemainingSeconds, 0)
  assert.strictEqual(fakeClock.intervals.size, 0, '计时完成应清理 interval')
  assert.strictEqual(wxCalls.vibrateLong.length, 1, '计时完成应尝试震动')
  assert.strictEqual(last(wxCalls.toast).title, '计时完成，可以进入下一步了')

  await page.notifyTimerFinished(page.session.activeTimer)
  assert.strictEqual(wxCalls.vibrateLong.length, 1, '同一个完成计时不得重复提醒')
  unloadPage(page)
}

async function testFinishedAlertSurvivesWriteFailure() {
  const page = await loadPage(makeSession())
  await page.onTimerStart({})
  storeHarness.timerFailureOnce = true
  fakeClock.now += 3_000
  await page.onTimerTick()

  assert.strictEqual(page.data.timerStatus, 'finished')
  assert.strictEqual(page.data.timerSavePending, true)
  assert.strictEqual(wxCalls.vibrateLong.length, 1, '完成落盘失败也必须立即提醒')
  assert.strictEqual(last(wxCalls.toast).title, '计时完成，可以进入下一步了')
  assert.strictEqual(fakeClock.intervals.size, 1, '完成状态应保留后台重试')

  await page.onTimerTick()
  assert.strictEqual(page.data.timerSavePending, false)
  assert.strictEqual(typeof storeHarness.session.activeTimer.notifiedAt, 'number')
  assert.strictEqual(fakeClock.intervals.size, 0)
  unloadPage(page)
}

async function testTimerWriteFailureKeepsConsistentState() {
  const page = await loadPage(makeSession())
  storeHarness.timerFailureOnce = true
  await page.onTimerStart({})
  assert.strictEqual(page.data.timerStatus, 'idle', '开始写入失败时 UI 应保持未开始')
  assert.strictEqual(storeHarness.session.activeTimer, null)
  assert.strictEqual(fakeClock.intervals.size, 0)

  await page.onTimerStart({})
  assert.strictEqual(page.data.timerStatus, 'running')
  storeHarness.timerFailureOnce = true
  await page.onTimerPause({})
  assert.strictEqual(page.data.timerStatus, 'running', '暂停写入失败时 UI 应保留运行态')
  assert.strictEqual(storeHarness.session.activeTimer.status, 'running')
  assert.strictEqual(fakeClock.intervals.size, 1, '暂停失败后应恢复计时循环')
  unloadPage(page)
}

async function testFinishedTimerNotifiesOnceAfterRestore() {
  const finishedTimer = {
    stepIndex: 0,
    durationSeconds: 3,
    remainingSeconds: 0,
    status: 'finished',
    startedAt: fakeClock.now - 3_000,
    targetAt: null,
    finishedAt: fakeClock.now,
    notifiedAt: null,
    updatedAt: fakeClock.now
  }
  const page = await loadPage(makeSession({ activeTimer: finishedTimer }))
  assert.strictEqual(wxCalls.vibrateLong.length, 1, '后台到点后恢复应提醒')
  assert.strictEqual(last(wxCalls.toast).title, '计时完成，可以进入下一步了')
  assert.strictEqual(typeof storeHarness.session.activeTimer.notifiedAt, 'number')

  page.onShow()
  await settle()
  assert.strictEqual(wxCalls.vibrateLong.length, 1, '已确认的完成计时不得重复提醒')
  unloadPage(page)
}

async function testExitConfirmationAndSavedProgress() {
  const page = await loadPage(makeSession())
  await page.onTimerStart({})

  page.onRequestExit()
  assert.strictEqual(page.data.exitModalVisible, true)
  assert.strictEqual(page.data.exitTimerRunning, true)

  await page.onConfirmExit()
  assert.strictEqual(storeHarness.calls.pause, 1)
  assert.strictEqual(storeHarness.session.status, 'paused')
  assert.strictEqual(storeHarness.session.activeTimer.status, 'paused')
  assert.strictEqual(last(wxCalls.toast).title, '已为你保存当前进度')
  assert.deepStrictEqual(last(wxCalls.navigateBack), { delta: 1 })
  assert.strictEqual(last(wxCalls.keepScreenOn).keepScreenOn, false)
  assert(wxCalls.disableAlertBeforeUnload.length > 0)
  assert.strictEqual(fakeClock.intervals.size, 0)

  unloadPage(page)
}

async function testCompletionFeedbackNoteAndSkip() {
  const page = await loadPage(makeSession({ currentStepIndex: 2 }))
  assert.strictEqual(page.data.isLastStep, true)

  page.onNextStep()
  await settle()
  assert.strictEqual(storeHarness.calls.complete.length, 1, '末步下一步操作应完成料理')
  assert.strictEqual(storeHarness.session.status, 'completed')
  assert.strictEqual(page.data.completionVisible, true, '完成后应进入内嵌反馈层')
  assert.strictEqual(feedbackHarness.recorded.length, 1, '完成料理后应写入结构化料理历史')
  assert(wxCalls.disableAlertBeforeUnload.length > 0, '完成后应关闭离页保护')

  await page.onFeedbackSubmit({
    detail: {
      rating: 5,
      tags: ['好吃', '下次还会做'],
      note: '下次少放一点盐，火候正好。'
    }
  })
  assert.strictEqual(feedbackHarness.submitted.length, 1)
  assert.deepStrictEqual(feedbackHarness.submitted[0].tags, ['好吃', '下次还会做'])
  assert.strictEqual(last(wxCalls.toast).title, '已记录你的口味偏好')
  assert(wxCalls.navigateBack.length > 0, '保存反馈后应离开做菜页')

  wxCalls.navigateBack.length = 0
  await page.onFeedbackSkip()
  assert.strictEqual(feedbackHarness.skipped.length, 1)
  assert.deepStrictEqual(last(wxCalls.navigateBack), { delta: 1 }, '稍后反馈应允许离开')
  unloadPage(page)
}

async function testDamagedProgressResetConfirmation() {
  const session = makeSession()
  storeHarness.reset(session)
  storeHarness.loadFailure = {
    ok: false,
    message: '料理进度中有异常数据，原数据已保留。',
    canReset: true
  }
  resetWxCalls()
  const page = createPage(pageDefinition)
  page.onLoad({ sessionId: encodeURIComponent(session.id) })
  await settle()

  assert.strictEqual(page.data.canResetProgress, true)
  page.onRetry()
  assert.strictEqual(page.data.resetModalVisible, true)
  await page.onConfirmResetProgress()
  assert.strictEqual(storeHarness.calls.reset, 1)
  assert.strictEqual(storeHarness.session, null)
  assert.deepStrictEqual(last(wxCalls.navigateBack), { delta: 1 })
  unloadPage(page)
}

async function testLeaveProtectionCapabilityFallback() {
  const enableAlertBeforeUnload = global.wx.enableAlertBeforeUnload
  delete global.wx.enableAlertBeforeUnload
  try {
    const page = await loadPage(makeSession())
    assert.strictEqual(last(wxCalls.toast).title, '请用左上角退出')
    unloadPage(page)
  } finally {
    global.wx.enableAlertBeforeUnload = enableAlertBeforeUnload
  }
}

function assertMarkers(source, markers, sourceName) {
  markers.forEach((marker) => {
    assert(source.includes(marker), `${sourceName} 缺少标记：${marker}`)
  })
}

function testPageAndComponentRegistration() {
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/app.json'), 'utf8'))
  const pageJson = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/packages/recipes/pages/cooking-mode/index.json'), 'utf8'))
  const timerJson = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/components/step-timer/index.json'), 'utf8'))
  const cardJson = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/components/cooking-step-card/index.json'), 'utf8'))

  assert(appJson.subPackages.some((pkg) => pkg.root === 'packages/recipes' && pkg.pages.includes('pages/cooking-mode/index')), 'app.json 应注册 cooking-mode 分包页面')
  assert.strictEqual(pageJson.usingComponents['step-timer'], '/components/step-timer/index')
  assert.strictEqual(pageJson.usingComponents['cooking-step-card'], '/components/cooking-step-card/index')
  assert.strictEqual(timerJson.component, true)
  assert.strictEqual(cardJson.component, true)
  assert.strictEqual(typeof pageDefinition.onLoad, 'function')
  assert.strictEqual(typeof timerComponentDefinition.methods.onStart, 'function')
  assert.strictEqual(typeof timerComponentDefinition.methods.onPause, 'function')
  assert.strictEqual(typeof timerComponentDefinition.methods.onResume, 'function')
  assert.strictEqual(typeof timerComponentDefinition.methods.onReset, 'function')
  assert.strictEqual(typeof stepCardComponentDefinition.methods.onImageError, 'function')

  const pageWxml = fs.readFileSync(path.join(root, 'miniprogram/packages/recipes/pages/cooking-mode/index.wxml'), 'utf8')
  const timerWxml = fs.readFileSync(path.join(root, 'miniprogram/components/step-timer/index.wxml'), 'utf8')
  const cardWxml = fs.readFileSync(path.join(root, 'miniprogram/components/cooking-step-card/index.wxml'), 'utf8')

  assertMarkers(pageWxml, [
    'disabled="{{isFirstStep || busy || timerSavePending}}"',
    "{{isLastStep ? '完成料理' : '下一步'}}",
    '确认退出当前料理流程吗？',
    '已为你保存当前进度',
    '保存并退出',
    '修复料理进度',
    '确认重置',
    '计时已完成，保存状态正在重试',
    '<feedback-modal',
    'bind:submit="onFeedbackSubmit"',
    'bind:skip="onFeedbackSkip"'
  ], 'cooking-mode/index.wxml')
  assertMarkers(timerWxml, ['开始计时', '暂停', '继续', '重置'], 'step-timer/index.wxml')
  assertMarkers(cardWxml, [
    '第 {{stepNumber}} / {{totalSteps}} 步',
    'wx:if="{{image && !imageFailed}}"',
    '火候',
    '主厨提示'
  ], 'cooking-step-card/index.wxml')
}

function restoreRuntime() {
  fakeClock.intervals.clear()
  fakeClock.timeouts.clear()
  Date.now = realDateNow
  global.setInterval = realSetInterval
  global.clearInterval = realClearInterval
  global.setTimeout = realSetTimeout
  global.clearTimeout = realClearTimeout
}

async function run() {
  try {
    testPageAndComponentRegistration()
    await testSessionLoadAndRestore()
    await testStepNavigationBoundaries()
    await testTimerControlsAndFinishedAlert()
    await testFinishedAlertSurvivesWriteFailure()
    await testTimerWriteFailureKeepsConsistentState()
    await testFinishedTimerNotifiesOnceAfterRestore()
    await testExitConfirmationAndSavedProgress()
    await testCompletionFeedbackNoteAndSkip()
    await testDamagedProgressResetConfirmation()
    await testLeaveProtectionCapabilityFallback()
    assert.strictEqual(fakeClock.intervals.size, 0, '全部场景结束后不得残留 interval')
    assert.strictEqual(fakeClock.timeouts.size, 0, '全部场景结束后不得残留 timeout')
  } finally {
    restoreRuntime()
  }
}

run()
  .then(() => {
    console.log('沉浸式做菜流程测试通过：恢复、步骤边界、计时、退出保存、完成反馈、常亮/离页能力与组件文案均正常。')
  })
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
