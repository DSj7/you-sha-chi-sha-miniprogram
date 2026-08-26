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
const navigationCalls = []
const toastCalls = []

global.wx = {
  getWindowInfo: () => ({ statusBarHeight: 44, windowWidth: 375 }),
  getMenuButtonBoundingClientRect: () => ({ top: 52, left: 280, height: 32 }),
  navigateTo: ({ url }) => navigationCalls.push(url),
  navigateBack: () => {},
  switchTab: () => {},
  showToast: (options) => toastCalls.push(options)
}
global.getCurrentPages = () => [{}, {}]

function loadPageDefinition(relativePath, mocks) {
  const filename = path.join(root, relativePath)
  const originalLoad = Module._load
  const previousPage = global.Page
  let definition

  Module._load = function loadWithMocks(request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(mocks, request)) {
      return mocks[request]
    }
    return originalLoad.call(this, request, parent, isMain)
  }
  global.Page = (pageDefinition) => {
    definition = pageDefinition
  }

  try {
    delete require.cache[require.resolve(filename)]
    require(filename)
  } finally {
    Module._load = originalLoad
    if (previousPage === undefined) {
      delete global.Page
    } else {
      global.Page = previousPage
    }
  }

  assert(definition, `${relativePath} 没有注册 Page`)
  return definition
}

function createPage(definition, data = {}) {
  return {
    ...definition,
    data: {
      ...JSON.parse(JSON.stringify(definition.data)),
      ...data
    },
    setData(update) {
      Object.assign(this.data, update)
    }
  }
}

function last(items) {
  return items[items.length - 1]
}

const localRecipe = {
  id: 'recipe_local_entry',
  name: '香煎鸡胸',
  steps: [{ order: 1, text: '中火煎至两面金黄。', heat: 'medium', timerSeconds: 180 }]
}
const generatedRecipe = {
  title: 'AI 番茄浓汤',
  steps: [{ order: 1, text: '小火慢煮。', heat: 'low', timerSeconds: 300 }]
}

const entryState = {
  local: { resumed: false, sessionId: '', failure: false, recipeIds: [], snapshots: [], sessionInputs: [] },
  generated: { resumed: false, sessionId: '', failure: false, snapshots: [], sessionInputs: [] }
}

const cookingStoreMock = {
  async startOrResumeCookingSessionStore(input) {
    const state = input.recipeSource === 'generated' ? entryState.generated : entryState.local
    state.sessionInputs.push(input)
    if (state.failure) {
      return { ok: false, message: '料理进度异常', canReset: true }
    }
    return {
      ok: true,
      message: state.resumed ? '已恢复进度' : '已开始料理',
      data: {
        session: {
          id: state.sessionId,
          currentStepIndex: input.recipeSource === 'local' ? 1 : 0
        },
        resumed: state.resumed
      }
    }
  }
}

const snapshotMock = {
  createLocalRecipeSnapshot(recipe) {
    const snapshot = { kind: 'local', recipeId: recipe.id, recipeName: recipe.name, steps: recipe.steps }
    entryState.local.snapshots.push({ recipe, snapshot })
    return snapshot
  },
  createGeneratedRecipeSnapshot(recipeId, recipe) {
    const snapshot = { kind: 'generated', recipeId, recipeName: recipe.title, steps: recipe.steps }
    entryState.generated.snapshots.push({ recipeId, recipe, snapshot })
    return snapshot
  }
}

const recipeDetailDefinition = loadPageDefinition('miniprogram/packages/recipes/pages/recipe-detail/index.ts', {
  '../../../../services/ingredient.service': { getIngredientsByIds: async () => [] },
  '../../../../services/recipe.service': {
    getRecipeAvailability: async () => null,
    async getRecipeById(recipeId) {
      entryState.local.recipeIds.push(recipeId)
      return localRecipe
    }
  },
  '../../../../stores/ingredient.store': { readSelectedIngredientIds: async () => [] },
  '../../../../stores/cooking-session.store': cookingStoreMock,
  '../../../../stores/shopping-list.store': { addShoppingListStoreItems: async () => ({ ok: true, data: {} }) },
  '../../../../utils/recipe-snapshot': snapshotMock,
  '../../../../stores/user.store': {
    isFavoriteRecipe: async () => false,
    readBrowsingHistoryRecipeIds: async () => [],
    readUserProfile: async () => ({}),
    recordRecipeHistory: async () => {},
    toRecommendationPreferences: () => ({}),
    toggleFavoriteRecipe: async () => true
  }
})

const generatedRecipeDefinition = loadPageDefinition('miniprogram/packages/ai/pages/generated-recipe/index.ts', {
  '../../../../services/ingredient.service': { getIngredientsByIds: async () => [] },
  '../../../../services/generated-recipe.service': { generateRecipe: async () => ({ ok: false }) },
  '../../../../stores/cooking-session.store': cookingStoreMock,
  '../../../../stores/ingredient.store': {
    readSelectedIngredientIds: async () => [],
    toggleIngredientSelection: async () => {}
  },
  '../../../../stores/user.store': { readUserProfile: async () => ({}) },
  '../../../../utils/status-feedback': { resolveFailureFeedback: () => ({}) },
  '../../../../utils/recipe-snapshot': snapshotMock
})

async function testRecipeDetailEntry(resumed) {
  entryState.local.resumed = resumed
  entryState.local.sessionId = resumed ? 'local session/resumed' : 'local session/new'
  navigationCalls.length = 0
  toastCalls.length = 0

  const page = createPage(recipeDetailDefinition, {
    recipeId: localRecipe.id,
    startingCooking: false,
    cookingStarted: false
  })
  await page.onStartCooking()

  assert.strictEqual(last(entryState.local.recipeIds), localRecipe.id)
  const snapshotCall = last(entryState.local.snapshots)
  assert.strictEqual(snapshotCall.recipe, localRecipe, '详情页应由本地菜谱创建快照')
  const sessionInput = last(entryState.local.sessionInputs)
  assert.strictEqual(sessionInput.recipeId, localRecipe.id)
  assert.strictEqual(sessionInput.recipeSource, 'local')
  assert.strictEqual(sessionInput.recipeSnapshot, snapshotCall.snapshot)
  assert.strictEqual(page.data.startingCooking, false)
  assert.strictEqual(page.data.cookingStarted, true)
  assert.strictEqual(page.data.activeStepOrder, 2)
  assert.strictEqual(toastCalls.length, 0)
  assert.strictEqual(
    last(navigationCalls),
    `/packages/recipes/pages/cooking-mode/index?sessionId=${encodeURIComponent(entryState.local.sessionId)}&resumed=${resumed ? '1' : '0'}`
  )
}

async function testGeneratedRecipeEntry(resumed) {
  entryState.generated.resumed = resumed
  entryState.generated.sessionId = resumed ? 'generated session/resumed' : 'generated session/new'
  navigationCalls.length = 0
  toastCalls.length = 0

  const generatedRecipeId = 'generated_recipe_entry'
  const page = createPage(generatedRecipeDefinition, {
    state: 'result',
    generatedRecipeId,
    recipe: generatedRecipe,
    startingCooking: false
  })
  await page.onStartCooking()

  const snapshotCall = last(entryState.generated.snapshots)
  assert.strictEqual(snapshotCall.recipeId, generatedRecipeId)
  assert.strictEqual(snapshotCall.recipe, generatedRecipe, 'AI 入口应从当前结果创建快照')
  const sessionInput = last(entryState.generated.sessionInputs)
  assert.strictEqual(sessionInput.recipeId, generatedRecipeId)
  assert.strictEqual(sessionInput.recipeSource, 'generated')
  assert.strictEqual(sessionInput.recipeSnapshot, snapshotCall.snapshot)
  assert.strictEqual(page.data.startingCooking, false)
  assert.strictEqual(toastCalls.length, 0)
  assert.strictEqual(
    last(navigationCalls),
    `/packages/recipes/pages/cooking-mode/index?sessionId=${encodeURIComponent(entryState.generated.sessionId)}&resumed=${resumed ? '1' : '0'}`
  )
}

async function testDamagedProgressRecoveryEntry() {
  navigationCalls.length = 0
  entryState.local.failure = true
  const detailPage = createPage(recipeDetailDefinition, {
    recipeId: localRecipe.id,
    startingCooking: false,
    cookingStarted: false
  })
  await detailPage.onStartCooking()
  assert.strictEqual(last(navigationCalls), '/packages/recipes/pages/cooking-mode/index?sessionId=repair-cooking-progress')
  entryState.local.failure = false

  navigationCalls.length = 0
  entryState.generated.failure = true
  const generatedPage = createPage(generatedRecipeDefinition, {
    state: 'result',
    generatedRecipeId: 'generated_recipe_repair',
    recipe: generatedRecipe,
    startingCooking: false
  })
  await generatedPage.onStartCooking()
  assert.strictEqual(last(navigationCalls), '/packages/recipes/pages/cooking-mode/index?sessionId=repair-cooking-progress')
  entryState.generated.failure = false
}

function assertMarkers(source, markers, sourceName) {
  markers.forEach((marker) => {
    assert(source.includes(marker), `${sourceName} 缺少标记：${marker}`)
  })
}

function testRoutesAndLegacyEntries() {
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/app.json'), 'utf8'))
  for (const route of [
    'packages/recipes/pages/cooking-mode/index',
    'packages/account/pages/favorites/index',
    'packages/account/pages/history/index',
    'packages/ai/pages/ai-chat/index'
  ]) {
    assert(appJson.subPackages.some((pkg) => pkg.pages.some((page) => `${pkg.root}/${page}` === route)), `app.json 缺少页面注册：${route}`)
  }

  const detailTs = fs.readFileSync(path.join(root, 'miniprogram/packages/recipes/pages/recipe-detail/index.ts'), 'utf8')
  const detailWxml = fs.readFileSync(path.join(root, 'miniprogram/packages/recipes/pages/recipe-detail/index.wxml'), 'utf8')
  const generatedTs = fs.readFileSync(path.join(root, 'miniprogram/packages/ai/pages/generated-recipe/index.ts'), 'utf8')
  const generatedWxml = fs.readFileSync(path.join(root, 'miniprogram/packages/ai/pages/generated-recipe/index.wxml'), 'utf8')
  const profileTs = fs.readFileSync(path.join(root, 'miniprogram/pages/profile/index.ts'), 'utf8')
  const profileWxml = fs.readFileSync(path.join(root, 'miniprogram/pages/profile/index.wxml'), 'utf8')

  assertMarkers(detailTs, [
    'onStartCooking',
    'createLocalRecipeSnapshot',
    'startOrResumeCookingSessionStore',
    'toggleFavoriteRecipe',
    'recordRecipeHistory',
    '/packages/ai/pages/ai-chat/index'
  ], 'recipe-detail/index.ts')
  assertMarkers(detailWxml, [
    'bindtap="onStartCooking"',
    '开始料理',
    'bindtap="onFavoriteTap"',
    'bindtap="onAskAiTap"'
  ], 'recipe-detail/index.wxml')
  assertMarkers(generatedTs, [
    'onStartCooking',
    'createGeneratedRecipeSnapshot',
    'startOrResumeCookingSessionStore'
  ], 'generated-recipe/index.ts')
  assertMarkers(generatedWxml, ['bindtap="onStartCooking"', '开始料理'], 'generated-recipe/index.wxml')
  assertMarkers(profileTs, [
    "url: '/packages/account/pages/favorites/index'",
    "url: '/packages/account/pages/history/index'",
    "url: '/packages/ai/pages/ai-chat/index'"
  ], 'profile/index.ts')
  assertMarkers(profileWxml, [
    'bindtap="goToFavorites"',
    'bindtap="goToHistory"',
    'bindtap="goToAiChat"'
  ], 'profile/index.wxml')
}

async function run() {
  testRoutesAndLegacyEntries()
  await testRecipeDetailEntry(false)
  await testRecipeDetailEntry(true)
  await testGeneratedRecipeEntry(false)
  await testGeneratedRecipeEntry(true)
  await testDamagedProgressRecoveryEntry()
  console.log('料理入口测试通过：路由注册、本地/AI 新建与恢复、会话参数，以及收藏/AI/历史入口均正常。')
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
