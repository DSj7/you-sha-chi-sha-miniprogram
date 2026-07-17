const assert = require('assert')
const fs = require('fs')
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

const { STORAGE_KEYS } = require('../miniprogram/utils/constants.ts')
const {
  createCookingTimer,
  pauseCookingTimer,
  resetCookingTimer,
  startCookingTimer,
  syncCookingTimer
} = require('../miniprogram/utils/cooking-timer.ts')
const {
  createGeneratedRecipeSnapshot,
  createLocalRecipeSnapshot
} = require('../miniprogram/utils/recipe-snapshot.ts')
const {
  completeCookingSession,
  loadCookingSession,
  pauseCookingSession,
  readCookingSessions,
  resetCookingSessions,
  setCookingSessionStep,
  setCookingSessionTimer,
  startOrResumeCookingSession,
  updateCookingSessionNote
} = require('../miniprogram/services/cooking-session.service.ts')

const COOKING_SESSIONS_KEY = STORAGE_KEYS.cookingSessionsV1
const COLLECTION_VERSION = 1

function clone(value) {
  return value === undefined ? undefined : structuredClone(value)
}

function installStorage(initial = {}, options = {}) {
  const values = new Map(Object.entries(clone(initial)))
  const failedReadKeys = options.failedReadKeys || new Set()
  const failedWriteKeys = options.failedWriteKeys || new Set()
  const writes = []

  global.wx = {
    getStorageSync(key) {
      if (failedReadKeys.has(key)) throw new Error('read failed')
      return values.has(key) ? clone(values.get(key)) : ''
    },
    getStorageInfoSync() {
      return { keys: Array.from(values.keys()) }
    },
    setStorageSync(key, value) {
      if (failedWriteKeys.has(key)) throw new Error('write failed')
      writes.push({ key, value: clone(value) })
      values.set(key, clone(value))
    },
    removeStorageSync(key) {
      values.delete(key)
    }
  }

  return {
    values,
    writes,
    failedReadKeys,
    failedWriteKeys
  }
}

function localRecipe(id = 'recipe_local') {
  return {
    id,
    name: ' 番茄炒蛋 ',
    description: ' 家常快手菜 ',
    image: '/assets/recipes/tomato-egg.jpg',
    ingredientIds: ['ing_tomato', ' ing_egg ', 'ing_tomato'],
    mainIngredientIds: ['ing_tomato', 'ing_egg'],
    cookTime: 12,
    rating: 4.8,
    category: 'quick',
    tags: ['快手菜'],
    timeMinutes: 12,
    difficulty: 'easy',
    servings: 2,
    score: 4.8,
    cookedCount: 10,
    requiredIngredientIds: ['ing_tomato', 'ing_egg'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_salt'],
    ingredients: [],
    steps: [
      {
        order: 9,
        text: ' 切好番茄，打散鸡蛋。 ',
        heat: 'none',
        timerSeconds: 60,
        tips: ' 鸡蛋中加少量清水。 ',
        image: ' /assets/steps/prep.jpg '
      },
      {
        order: 12,
        text: '中火炒熟后盛出。',
        heat: 'medium',
        timerSeconds: 90,
        tips: '刚凝固即可。',
        image: ''
      },
      {
        order: 18,
        text: '加入番茄和鸡蛋翻炒均匀。',
        heat: 'high',
        timerSeconds: 120,
        tips: '出锅前调味。',
        image: '/assets/steps/finish.jpg'
      }
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['egg']
  }
}

function generatedRecipe() {
  return {
    title: ' AI 香煎豆腐 ',
    description: ' 外焦里嫩 ',
    timeMinutes: 16,
    difficulty: 'medium',
    servings: 2,
    ingredients: [
      { ingredientId: 'ing_tofu', name: '豆腐', amount: '1盒' },
      { ingredientId: ' ing_green_onion ', name: '香葱', amount: '少许' }
    ],
    seasonings: [
      { ingredientId: 'ing_salt', name: '盐', amount: '少许' },
      { ingredientId: 'ing_tofu', name: '豆腐', amount: '1盒' }
    ],
    steps: [
      {
        order: 5,
        text: ' 豆腐切块并擦干。 ',
        ingredientIds: ['ing_tofu'],
        heat: 'none',
        timerSeconds: 0,
        tips: '动作轻一些。'
      },
      {
        order: 8,
        text: '中火煎至两面金黄。',
        ingredientIds: ['ing_tofu'],
        heat: 'medium',
        timerSeconds: 180,
        tips: '定型后再翻面。'
      }
    ],
    requiredTools: ['平底锅'],
    allergenTags: ['soy'],
    substitutions: [],
    cookingTips: [],
    source: 'ai'
  }
}

function localSnapshot(id = 'recipe_local') {
  return createLocalRecipeSnapshot(localRecipe(id))
}

function startInput(id = 'recipe_local', source = 'local') {
  if (source === 'generated') {
    return {
      recipeId: id,
      recipeSource: 'generated',
      recipeSnapshot: createGeneratedRecipeSnapshot(id, generatedRecipe())
    }
  }

  return {
    recipeId: id,
    recipeSource: 'local',
    recipeSnapshot: localSnapshot(id)
  }
}

function assertOk(result, message = 'expected an ok result') {
  assert.strictEqual(result.ok, true, result.message || message)
  return result.data
}

function assertFailure(result, message = 'expected a failure result') {
  assert.strictEqual(result.ok, false, message)
  assert.strictEqual(typeof result.message, 'string')
  assert(result.message.length > 0)
}

function storedCollection(storage) {
  return clone(storage.values.get(COOKING_SESSIONS_KEY))
}

function testRecipeSnapshots() {
  const local = createLocalRecipeSnapshot(localRecipe())
  assert.deepStrictEqual(local, {
    id: 'recipe_local',
    name: '番茄炒蛋',
    description: '家常快手菜',
    timeMinutes: 12,
    difficulty: 'easy',
    servings: 2,
    ingredientIds: ['ing_tomato', 'ing_egg'],
    steps: [
      {
        order: 1,
        text: '切好番茄，打散鸡蛋。',
        heat: 'none',
        timerSeconds: 60,
        tips: '鸡蛋中加少量清水。',
        image: '/assets/steps/prep.jpg'
      },
      {
        order: 2,
        text: '中火炒熟后盛出。',
        heat: 'medium',
        timerSeconds: 90,
        tips: '刚凝固即可。'
      },
      {
        order: 3,
        text: '加入番茄和鸡蛋翻炒均匀。',
        heat: 'high',
        timerSeconds: 120,
        tips: '出锅前调味。',
        image: '/assets/steps/finish.jpg'
      }
    ]
  })

  const localFallback = localRecipe('recipe_fallback')
  localFallback.name = undefined
  localFallback.timeMinutes = 0
  localFallback.cookTime = 18
  localFallback.difficulty = 'unknown'
  localFallback.servings = 0
  localFallback.steps[0].heat = 'invalid'
  localFallback.steps[0].timerSeconds = 100000
  const fallbackSnapshot = createLocalRecipeSnapshot(localFallback)
  assert.strictEqual(fallbackSnapshot.name, '未命名菜谱')
  assert.strictEqual(fallbackSnapshot.timeMinutes, 18)
  assert.strictEqual(fallbackSnapshot.difficulty, 'easy')
  assert.strictEqual(fallbackSnapshot.servings, 1)
  assert.strictEqual(fallbackSnapshot.steps[0].heat, 'none')
  assert.strictEqual(fallbackSnapshot.steps[0].timerSeconds, 24 * 60 * 60)

  const generated = createGeneratedRecipeSnapshot(' generated_001 ', generatedRecipe())
  assert.strictEqual(generated.id, 'generated_001')
  assert.strictEqual(generated.name, 'AI 香煎豆腐')
  assert.strictEqual(generated.description, '外焦里嫩')
  assert.strictEqual(generated.timeMinutes, 16)
  assert.strictEqual(generated.difficulty, 'medium')
  assert.strictEqual(generated.servings, 2)
  assert.deepStrictEqual(generated.ingredientIds, [
    'ing_tofu',
    'ing_green_onion',
    'ing_salt'
  ])
  assert.deepStrictEqual(generated.steps.map((step) => step.order), [1, 2])
  assert.strictEqual(generated.steps[0].text, '豆腐切块并擦干。')
  assert.strictEqual(generated.steps[0].timerSeconds, 0)
  assert.strictEqual(generated.steps[1].timerSeconds, 180)
}

function testCookingTimerLifecycle() {
  const created = createCookingTimer(2, 10, 1000)
  assert.deepStrictEqual(created, {
    stepIndex: 2,
    durationSeconds: 10,
    remainingSeconds: 10,
    status: 'paused',
    startedAt: null,
    targetAt: null,
    finishedAt: null,
    notifiedAt: null,
    updatedAt: 1000
  })

  const started = startCookingTimer(created, 2000)
  assert.strictEqual(started.status, 'running')
  assert.strictEqual(started.startedAt, 2000)
  assert.strictEqual(started.targetAt, 12000)

  const paused = pauseCookingTimer(started, 5000)
  assert.strictEqual(paused.status, 'paused')
  assert.strictEqual(paused.remainingSeconds, 7)
  assert.strictEqual(paused.targetAt, null)

  const continued = startCookingTimer(paused, 9000)
  assert.strictEqual(continued.status, 'running')
  assert.strictEqual(continued.startedAt, 2000, '继续计时应保留首次开始时间')
  assert.strictEqual(continued.targetAt, 16000)

  const reset = resetCookingTimer(continued, 10000)
  assert.deepStrictEqual(reset, {
    stepIndex: 2,
    durationSeconds: 10,
    remainingSeconds: 10,
    status: 'paused',
    startedAt: null,
    targetAt: null,
    finishedAt: null,
    notifiedAt: null,
    updatedAt: 10000
  })

  const zero = createCookingTimer(-1, 0, 11000)
  assert.strictEqual(zero.stepIndex, 0)
  assert.strictEqual(zero.status, 'finished')
  assert.strictEqual(zero.remainingSeconds, 0)
  assert.strictEqual(zero.finishedAt, 11000)

  const clamped = createCookingTimer(0, Number.MAX_SAFE_INTEGER, 12000)
  assert.strictEqual(clamped.durationSeconds, 24 * 60 * 60)
}

function testCookingTimerBackgroundSync() {
  const running = startCookingTimer(createCookingTimer(0, 5, 1000), 1000)
  assert.strictEqual(running.targetAt, 6000)

  const restored = syncCookingTimer(running, 4500)
  assert.strictEqual(restored.status, 'running')
  assert.strictEqual(restored.remainingSeconds, 2)
  assert.strictEqual(restored.targetAt, 6000)

  const finished = syncCookingTimer(running, 6000)
  assert.strictEqual(finished.status, 'finished')
  assert.strictEqual(finished.remainingSeconds, 0)
  assert.strictEqual(finished.targetAt, null)
  assert.strictEqual(finished.finishedAt, 6000)
  assert.strictEqual(finished.notifiedAt, null)
  assert.strictEqual(finished.updatedAt, 6000)

  const damagedRunningTimer = {
    ...running,
    targetAt: null
  }
  const safelyPaused = syncCookingTimer(damagedRunningTimer, 7000)
  assert.strictEqual(safelyPaused.status, 'paused')
  assert.strictEqual(safelyPaused.targetAt, null)
}

async function testSessionCreateAndResume() {
  const storage = installStorage()
  const first = assertOk(await startOrResumeCookingSession(startInput(), 1000))
  assert.strictEqual(first.resumed, false)
  assert.strictEqual(first.session.id, 'cooking_local_recipe_local_1000')
  assert.strictEqual(first.session.recipeId, 'recipe_local')
  assert.strictEqual(first.session.recipeName, '番茄炒蛋')
  assert.strictEqual(first.session.recipeSource, 'local')
  assert.strictEqual(first.session.currentStepIndex, 0)
  assert.strictEqual(first.session.totalSteps, 3)
  assert.strictEqual(first.session.startedAt, 1000)
  assert.strictEqual(first.session.updatedAt, 1000)
  assert.strictEqual(first.session.completedAt, null)
  assert.strictEqual(first.session.status, 'active')
  assert.strictEqual(first.session.activeTimer, null)
  assert.strictEqual(first.session.note, '')

  assertOk(await setCookingSessionStep(first.session.id, 1, 1100))
  assertOk(await updateCookingSessionNote(first.session.id, '  少放盐  ', 1200))

  const changedInput = startInput()
  changedInput.recipeSnapshot.name = '不应替换进行中的快照'
  const resumed = assertOk(await startOrResumeCookingSession(changedInput, 1300))
  assert.strictEqual(resumed.resumed, true)
  assert.strictEqual(resumed.session.id, first.session.id)
  assert.strictEqual(resumed.session.startedAt, 1000)
  assert.strictEqual(resumed.session.updatedAt, 1300)
  assert.strictEqual(resumed.session.currentStepIndex, 1)
  assert.strictEqual(resumed.session.note, '少放盐')
  assert.strictEqual(resumed.session.recipeSnapshot.name, '番茄炒蛋')

  const collection = storedCollection(storage)
  assert.strictEqual(collection.version, COLLECTION_VERSION)
  assert.strictEqual(collection.items.length, 1)
  assert.strictEqual(collection.items[0].id, first.session.id)
}

async function testGeneratedSourceAndCompletedSessionStartsNew() {
  installStorage()
  const local = assertOk(await startOrResumeCookingSession(startInput('shared_recipe'), 2000))
  const generated = assertOk(await startOrResumeCookingSession(
    startInput('shared_recipe', 'generated'),
    2100
  ))
  assert.strictEqual(generated.resumed, false, '不同菜谱来源不应错误恢复')
  assert.notStrictEqual(generated.session.id, local.session.id)
  assert.strictEqual(generated.session.recipeSource, 'generated')

  const completed = assertOk(await completeCookingSession(generated.session.id, undefined, 2200))
  assert.strictEqual(completed.status, 'completed')

  const restarted = assertOk(await startOrResumeCookingSession(
    startInput('shared_recipe', 'generated'),
    2300
  ))
  assert.strictEqual(restarted.resumed, false)
  assert.notStrictEqual(restarted.session.id, generated.session.id)
  assert.strictEqual(restarted.session.status, 'active')

  const sessions = assertOk(await readCookingSessions(2400))
  const oldGenerated = sessions.find((session) => session.id === generated.session.id)
  assert(oldGenerated)
  assert.strictEqual(oldGenerated.status, 'completed')
}

async function testStepBounds() {
  const storage = installStorage()
  const started = assertOk(await startOrResumeCookingSession(startInput('step_bounds'), 3000)).session

  assertFailure(await setCookingSessionStep(started.id, -1, 3100))
  assertFailure(await setCookingSessionStep(started.id, 3, 3200))
  assertFailure(await setCookingSessionStep(started.id, 1.5, 3300))
  assert.strictEqual(storedCollection(storage).items[0].currentStepIndex, 0)

  const middle = assertOk(await setCookingSessionStep(started.id, 1, 3400))
  assert.strictEqual(middle.currentStepIndex, 1)
  const last = assertOk(await setCookingSessionStep(started.id, 2, 3500))
  assert.strictEqual(last.currentStepIndex, 2)
  assert.strictEqual(last.totalSteps, 3)
}

async function testTimerLifecycleThroughService() {
  installStorage()
  const session = assertOk(await startOrResumeCookingSession(startInput('timer_service'), 4000)).session

  const created = createCookingTimer(0, 10, 4100)
  const withTimer = assertOk(await setCookingSessionTimer(session.id, created, 4100))
  assert.strictEqual(withTimer.activeTimer.status, 'paused')
  assert.strictEqual(withTimer.activeTimer.remainingSeconds, 10)

  const runningTimer = startCookingTimer(withTimer.activeTimer, 4200)
  const running = assertOk(await setCookingSessionTimer(session.id, runningTimer, 4200))
  assert.strictEqual(running.activeTimer.status, 'running')
  assert.strictEqual(running.activeTimer.targetAt, 14200)

  const pausedTimer = pauseCookingTimer(running.activeTimer, 7200)
  const paused = assertOk(await setCookingSessionTimer(session.id, pausedTimer, 7200))
  assert.strictEqual(paused.activeTimer.status, 'paused')
  assert.strictEqual(paused.activeTimer.remainingSeconds, 7)

  const continuedTimer = startCookingTimer(paused.activeTimer, 8000)
  const continued = assertOk(await setCookingSessionTimer(session.id, continuedTimer, 8000))
  assert.strictEqual(continued.activeTimer.status, 'running')
  assert.strictEqual(continued.activeTimer.targetAt, 15000)
  assert.strictEqual(continued.activeTimer.startedAt, 4200)

  const resetTimer = resetCookingTimer(continued.activeTimer, 9000)
  const reset = assertOk(await setCookingSessionTimer(session.id, resetTimer, 9000))
  assert.strictEqual(reset.activeTimer.status, 'paused')
  assert.strictEqual(reset.activeTimer.remainingSeconds, 10)
  assert.strictEqual(reset.activeTimer.startedAt, null)
  assert.strictEqual(reset.activeTimer.targetAt, null)
}

async function testTimerBackgroundRestoreAndFinishPersistence() {
  const storage = installStorage()
  const session = assertOk(await startOrResumeCookingSession(startInput('timer_restore'), 10000)).session
  const running = startCookingTimer(createCookingTimer(0, 5, 10100), 10100)
  assertOk(await setCookingSessionTimer(session.id, running, 10100))

  const restored = assertOk(await loadCookingSession(session.id, 13600))
  assert.strictEqual(restored.activeTimer.status, 'running')
  assert.strictEqual(restored.activeTimer.remainingSeconds, 2)
  assert.strictEqual(restored.activeTimer.targetAt, 15100)

  const finished = assertOk(await loadCookingSession(session.id, 15100))
  assert.strictEqual(finished.activeTimer.status, 'finished')
  assert.strictEqual(finished.activeTimer.remainingSeconds, 0)
  assert.strictEqual(finished.activeTimer.targetAt, null)

  const persisted = storedCollection(storage).items.find((item) => item.id === session.id)
  assert.strictEqual(persisted.activeTimer.status, 'finished')
  assert.strictEqual(persisted.activeTimer.remainingSeconds, 0)
  assert.strictEqual(persisted.activeTimer.targetAt, null)
}

async function testSingleTimerAndCrossStepConstraint() {
  const storage = installStorage()
  const session = assertOk(await startOrResumeCookingSession(startInput('timer_constraint'), 16000)).session

  const firstTimer = createCookingTimer(0, 30, 16100)
  assertOk(await setCookingSessionTimer(session.id, firstTimer, 16100))
  const replacementTimer = createCookingTimer(0, 45, 16200)
  const replaced = assertOk(await setCookingSessionTimer(session.id, replacementTimer, 16200))
  assert.strictEqual(replaced.activeTimer.durationSeconds, 45)
  assert.strictEqual(Array.isArray(replaced.activeTimer), false)

  assertOk(await setCookingSessionStep(session.id, 1, 16300))
  const beforeInvalidTimer = storedCollection(storage)
  assertFailure(await setCookingSessionTimer(
    session.id,
    createCookingTimer(0, 20, 16400),
    16400
  ))
  assert.deepStrictEqual(storedCollection(storage), beforeInvalidTimer)

  const currentStepTimer = assertOk(await setCookingSessionTimer(
    session.id,
    createCookingTimer(1, 20, 16500),
    16500
  ))
  assert.strictEqual(currentStepTimer.activeTimer.stepIndex, 1)
  assert.strictEqual(currentStepTimer.activeTimer.durationSeconds, 20)

  const cleared = assertOk(await setCookingSessionTimer(session.id, null, 16600))
  assert.strictEqual(cleared.activeTimer, null)
}

async function testExitPauseAndResume() {
  installStorage()
  const input = startInput('exit_pause')
  const session = assertOk(await startOrResumeCookingSession(input, 17000)).session
  const runningTimer = startCookingTimer(createCookingTimer(0, 10, 17100), 17100)
  assertOk(await setCookingSessionTimer(session.id, runningTimer, 17100))

  const paused = assertOk(await pauseCookingSession(session.id, 19100))
  assert.strictEqual(paused.status, 'paused')
  assert.strictEqual(paused.updatedAt, 19100)
  assert.strictEqual(paused.activeTimer.status, 'paused')
  assert.strictEqual(paused.activeTimer.remainingSeconds, 8)
  assert.strictEqual(paused.activeTimer.targetAt, null)

  const resumed = assertOk(await startOrResumeCookingSession(input, 20100))
  assert.strictEqual(resumed.resumed, true)
  assert.strictEqual(resumed.session.id, session.id)
  assert.strictEqual(resumed.session.status, 'active')
  assert.strictEqual(resumed.session.activeTimer.status, 'paused')
  assert.strictEqual(resumed.session.activeTimer.remainingSeconds, 8)
}

async function testStartingAnotherSessionPausesPreviousTimer() {
  installStorage()
  const first = assertOk(await startOrResumeCookingSession(startInput('first_timer'), 20500)).session
  const runningTimer = startCookingTimer(createCookingTimer(0, 10, 20600), 20600)
  assertOk(await setCookingSessionTimer(first.id, runningTimer, 20600))

  const second = assertOk(await startOrResumeCookingSession(startInput('second_timer'), 22600)).session
  const sessions = assertOk(await readCookingSessions(22600))
  const pausedFirst = sessions.find((session) => session.id === first.id)

  assert.strictEqual(second.status, 'active')
  assert(pausedFirst, '开始另一份料理后应保留前一会话')
  assert.strictEqual(pausedFirst.status, 'paused')
  assert.strictEqual(pausedFirst.activeTimer.status, 'paused')
  assert.strictEqual(pausedFirst.activeTimer.remainingSeconds, 8)
  assert.strictEqual(pausedFirst.activeTimer.targetAt, null)
}

async function testCompleteTimeAndNote() {
  const storage = installStorage()
  const session = assertOk(await startOrResumeCookingSession(startInput('complete'), 21000)).session
  assertOk(await setCookingSessionTimer(
    session.id,
    createCookingTimer(0, 60, 21100),
    21100
  ))
  assertOk(await updateCookingSessionNote(session.id, '  中途记录  ', 21200))

  const completed = assertOk(await completeCookingSession(session.id, '  全家都喜欢  ', 22000))
  assert.strictEqual(completed.status, 'completed')
  assert.strictEqual(completed.completedAt, 22000)
  assert.strictEqual(completed.updatedAt, 22000)
  assert.strictEqual(completed.note, '全家都喜欢')
  assert.strictEqual(completed.activeTimer, null)

  const edited = assertOk(await completeCookingSession(session.id, '  下次少放糖  ', 23000))
  assert.strictEqual(edited.completedAt, 22000, '重复完成不能改写首次完成时间')
  assert.strictEqual(edited.updatedAt, 23000)
  assert.strictEqual(edited.note, '下次少放糖')

  const persisted = storedCollection(storage).items.find((item) => item.id === session.id)
  assert.strictEqual(persisted.status, 'completed')
  assert.strictEqual(persisted.completedAt, 22000)
  assert.strictEqual(persisted.note, '下次少放糖')
}

async function testWriteFailurePreservesOriginalData() {
  const storage = installStorage()
  const session = assertOk(await startOrResumeCookingSession(startInput('write_failure'), 24000)).session
  const original = storedCollection(storage)
  const originalWriteCount = storage.writes.length
  storage.failedWriteKeys.add(COOKING_SESSIONS_KEY)

  assertFailure(await setCookingSessionStep(session.id, 1, 24100))
  assert.deepStrictEqual(storedCollection(storage), original)
  assert.strictEqual(storage.writes.length, originalWriteCount)

  assertFailure(await startOrResumeCookingSession(startInput('another_recipe'), 24200))
  assert.deepStrictEqual(storedCollection(storage), original)
  assert.strictEqual(storage.writes.length, originalWriteCount)
}

async function testDamagedCollectionReturnsErrorWithoutOverwrite() {
  const damagedCollections = [
    {
      version: COLLECTION_VERSION,
      updatedAt: 25000,
      items: 'damaged'
    },
    {
      version: COLLECTION_VERSION,
      updatedAt: 25000,
      items: [{ id: 'broken_session', recipeId: 'broken_recipe' }]
    },
    {
      version: COLLECTION_VERSION,
      updatedAt: 25000,
      items: [
        {
          id: 'duplicate',
          recipeId: 'duplicate_recipe',
          recipeSource: 'local',
          recipeSnapshot: localSnapshot('duplicate_recipe'),
          currentStepIndex: 0,
          totalSteps: 3,
          startedAt: 25000,
          updatedAt: 25000,
          completedAt: null,
          status: 'paused',
          activeTimer: null,
          note: ''
        },
        {
          id: 'duplicate',
          recipeId: 'duplicate_recipe_2',
          recipeSource: 'local',
          recipeSnapshot: localSnapshot('duplicate_recipe_2'),
          currentStepIndex: 0,
          totalSteps: 3,
          startedAt: 24900,
          updatedAt: 24900,
          completedAt: null,
          status: 'paused',
          activeTimer: null,
          note: ''
        }
      ]
    }
  ]

  for (const damaged of damagedCollections) {
    const storage = installStorage({
      [COOKING_SESSIONS_KEY]: damaged
    })
    const original = storedCollection(storage)

    assertFailure(await readCookingSessions(25100))
    assertFailure(await startOrResumeCookingSession(startInput('safe_recipe'), 25200))
    assert.deepStrictEqual(storedCollection(storage), original)
    assert.deepStrictEqual(storage.writes, [])

    const reset = assertOk(await resetCookingSessions())
    assert.deepStrictEqual(reset, [])
    assert.strictEqual(storage.values.has(COOKING_SESSIONS_KEY), false)
    const recovered = assertOk(await startOrResumeCookingSession(startInput('safe_recipe'), 25300))
    assert.strictEqual(recovered.session.recipeId, 'safe_recipe')
  }
}

async function testSessionLimit() {
  const storage = installStorage()

  for (let index = 0; index < 25; index += 1) {
    const recipeId = `limit_${index}`
    const result = await startOrResumeCookingSession(startInput(recipeId), 30000 + index)
    assertOk(result, `failed to create session ${recipeId}`)
  }

  const sessions = assertOk(await readCookingSessions(31000))
  assert.strictEqual(sessions.length, 20)
  assert.deepStrictEqual(
    sessions.map((session) => session.recipeId),
    Array.from({ length: 20 }, (_, index) => `limit_${24 - index}`)
  )
  assert.strictEqual(sessions[0].status, 'active')
  assert(sessions.slice(1).every((session) => session.status === 'paused'))

  const persisted = storedCollection(storage)
  assert.strictEqual(persisted.items.length, 20)
  assert(!persisted.items.some((session) => ['limit_0', 'limit_1', 'limit_2', 'limit_3', 'limit_4'].includes(session.recipeId)))
}

const tests = [
  ['本地与 AI 生成菜谱快照', testRecipeSnapshots],
  ['计时器开始、暂停、继续与重置', testCookingTimerLifecycle],
  ['计时器后台恢复与到点结束', testCookingTimerBackgroundSync],
  ['创建并恢复同一菜谱会话', testSessionCreateAndResume],
  ['生成菜谱来源隔离与完成后新建', testGeneratedSourceAndCompletedSessionStartsNew],
  ['步骤上下界', testStepBounds],
  ['服务层计时器生命周期持久化', testTimerLifecycleThroughService],
  ['后台恢复与结束状态持久化', testTimerBackgroundRestoreAndFinishPersistence],
  ['单计时器覆盖与跨步骤约束', testSingleTimerAndCrossStepConstraint],
  ['退出暂停与进度恢复', testExitPauseAndResume],
  ['新会话暂停上一会话计时', testStartingAnotherSessionPausesPreviousTimer],
  ['完成状态、完成时间与备注', testCompleteTimeAndNote],
  ['写入失败保留原数据', testWriteFailurePreservesOriginalData],
  ['损坏集合保护与确认后恢复', testDamagedCollectionReturnsErrorWithoutOverwrite],
  ['会话数量上限', testSessionLimit]
]

async function run() {
  for (const [name, test] of tests) {
    await test()
    console.log(`✓ ${name}`)
  }

  console.log(`做菜会话测试通过：${tests.length} 组场景全部完成。`)
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
