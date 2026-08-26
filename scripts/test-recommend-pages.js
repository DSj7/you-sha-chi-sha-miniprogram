const assert = require('assert')
const fs = require('fs')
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
const ingredientStore = require('../miniprogram/stores/ingredient.store.ts')
const userStore = require('../miniprogram/stores/user.store.ts')
const ingredientService = require('../miniprogram/services/ingredient.service.ts')
const recipeService = require('../miniprogram/services/recipe.service.ts')

let selectedIds = []
let recommendations = []
let navigatedUrl = ''

ingredientStore.readSelectedIngredientIds = async () => selectedIds
userStore.readUserProfile = async () => ({})
userStore.readBrowsingHistoryRecipeIds = async () => []
userStore.toRecommendationPreferences = () => ({})
ingredientService.getIngredientsByIds = async (ids) => ids.map((id) => ({
  id,
  name: id === 'ing_tomato' ? '番茄' : '鸡蛋',
  icon: id === 'ing_tomato' ? '🍅' : '🥚'
}))
recipeService.getRecommendedRecipes = async () => recommendations

global.wx = {
  getWindowInfo: () => ({ statusBarHeight: 44 }),
  navigateTo: ({ url }) => { navigatedUrl = url },
  navigateBack: () => {},
  switchTab: () => {}
}
global.getCurrentPages = () => [{}, {}]

let pageDefinition
global.Page = (definition) => { pageDefinition = definition }
require('../miniprogram/packages/ai/pages/ai-recommend/index.ts')

function createPage() {
  return {
    ...pageDefinition,
    data: JSON.parse(JSON.stringify(pageDefinition.data)),
    setData(update) {
      Object.assign(this.data, update)
    }
  }
}

function makeRecommendation(source = 'ai') {
  return {
    recipe: {
      id: 'recipe_tomato_egg',
      name: '番茄炒蛋',
      description: '酸甜鲜香',
      image: '/assets/recipes/recipe_tomato_egg.jpg',
      category: 'quick',
      tags: ['家常菜', '下饭菜'],
      timeMinutes: 15,
      difficulty: 'easy',
      servings: 2,
      score: 4.8,
      cookedCount: 100,
      requiredIngredientIds: ['ing_tomato', 'ing_egg'],
      optionalIngredientIds: [],
      seasoningIds: ['ing_salt'],
      ingredients: [
        { ingredientId: 'ing_tomato', name: '番茄', amount: '2个' },
        { ingredientId: 'ing_egg', name: '鸡蛋', amount: '2个' },
        { ingredientId: 'ing_salt', name: '盐', amount: '少许' }
      ],
      steps: [],
      requiredTools: [],
      allergenTags: [],
      ingredientIds: ['ing_tomato', 'ing_egg', 'ing_salt'],
      mainIngredientIds: ['ing_tomato', 'ing_egg'],
      cookTime: 15,
      rating: 4.8
    },
    matchScore: 95,
    matchRate: 95,
    matchedIngredientIds: ['ing_tomato', 'ing_egg'],
    missingRequiredIngredientIds: [],
    missingSeasoningIds: ['ing_salt'],
    reason: '主厨建议',
    source
  }
}

async function testAiSuccess() {
  selectedIds = ['ing_tomato', 'ing_egg']
  recommendations = [makeRecommendation('ai')]
  const page = createPage()
  await page.loadRecommendations()

  assert.strictEqual(page.data.recipes.length, 1)
  assert.strictEqual(page.data.recipes[0].sourceText, 'AI CURATED')
  assert.strictEqual(page.data.recipes[0].matchRateText, '95%')
  assert.strictEqual(page.data.sourceNoticeClass, 'notice-ai')
}

async function testAiFailureUsesFallback() {
  selectedIds = ['ing_tomato', 'ing_egg']
  recommendations = [makeRecommendation('fallback')]
  const page = createPage()
  await page.loadRecommendations()

  assert.strictEqual(page.data.recipes.length, 1)
  assert.strictEqual(page.data.sourceNoticeText, '当前呈现主厨推荐')
  assert.strictEqual(page.data.sourceNoticeClass, 'notice-basic')
}

async function testNoSelectedIngredients() {
  selectedIds = []
  recommendations = []
  const page = createPage()
  await page.loadRecommendations()

  assert.strictEqual(page.data.noSelected, true)
  assert.deepStrictEqual(page.data.recipes, [])
}

async function testNoRecommendations() {
  selectedIds = ['ing_tomato']
  recommendations = []
  const page = createPage()
  await page.loadRecommendations()

  assert.strictEqual(page.data.noRecommendation, true)
  assert.deepStrictEqual(page.data.recipes, [])
}

function testOpenDetail() {
  navigatedUrl = ''
  const page = createPage()
  page.onRecipeTap({ currentTarget: { dataset: { id: 'recipe_tomato_egg' } } })
  assert.strictEqual(navigatedUrl, '/packages/recipes/pages/recipe-detail/index?recipeId=recipe_tomato_egg')
}

function testMenuCardMarkup() {
  for (const page of ['packages/ai/pages/ai-recommend', 'packages/recipes/pages/recipe-list']) {
    const wxml = fs.readFileSync(path.join(root, `miniprogram/${page}/index.wxml`), 'utf8')
    for (const requiredText of [
      '为你精选',
      '根据你已有的食材生成的推荐菜单',
      '匹配度',
      '已有食材',
      '仍需准备',
      '查看详情'
    ]) {
      assert(wxml.includes(requiredText), `${page} 缺少 ${requiredText}`)
    }
  }
}

Promise.resolve()
  .then(testAiSuccess)
  .then(testAiFailureUsesFallback)
  .then(testNoSelectedIngredients)
  .then(testNoRecommendations)
  .then(testOpenDetail)
  .then(testMenuCardMarkup)
  .then(() => {
    console.log('推荐页面测试通过：AI 成功、AI 失败降级、未选食材、无推荐结果、详情跳转和双页面菜单卡片。')
  })
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
