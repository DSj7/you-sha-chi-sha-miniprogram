const assert = require('assert')
const fs = require('fs')
const path = require('path')
const ts = require('typescript')

require.extensions['.ts'] = function loadTs(module, filename) {
  const source = fs.readFileSync(filename, 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    fileName: filename
  }).outputText
  module._compile(output, filename)
}

const root = path.resolve(__dirname, '..')
const ingredientStore = require('../miniprogram/stores/ingredient.store.ts')
const userStore = require('../miniprogram/stores/user.store.ts')
const recipeService = require('../miniprogram/services/recipe.service.ts')

const recipe = {
  id: 'recipe_detail_test', name: '蚝油鸡胸', description: '鲜香家常', image: '', category: 'home', tags: ['家常菜'],
  timeMinutes: 20, difficulty: 'easy', servings: 2, score: 4.6, cookedCount: 88,
  requiredIngredientIds: ['ing_chicken_breast'], optionalIngredientIds: [], seasoningIds: ['ing_oyster_sauce'],
  ingredients: [
    { ingredientId: 'ing_chicken_breast', name: '鸡胸肉', amount: '1块' },
    { ingredientId: 'ing_oyster_sauce', name: '蚝油', amount: '1勺' }
  ],
  steps: [{ order: 1, text: '鸡胸肉炒熟。', heat: 'medium', timerSeconds: 60, tips: '不要过火', image: '' }],
  requiredTools: [], allergenTags: [], ingredientIds: ['ing_chicken_breast', 'ing_oyster_sauce'],
  mainIngredientIds: ['ing_chicken_breast'], cookTime: 20, rating: 4.6
}

const recommendation = {
  recipe,
  matchScore: 90,
  matchRate: 100,
  matchedIngredientIds: ['ing_chicken_breast'],
  missingRequiredIngredientIds: [],
  missingSeasoningIds: ['ing_oyster_sauce'],
  substituteSuggestions: [{
    missingIngredientId: 'ing_oyster_sauce', missingIngredientName: '蚝油',
    substituteIngredientIds: ['ing_soy_sauce', 'ing_sugar'], substituteText: '生抽 + 少量白糖',
    explanation: '先用生抽建立咸鲜味。', impact: '风味会更清淡，鲜味略弱。', source: 'local', risk: 'low'
  }],
  reason: '主料已齐，只需调整调味。', source: 'fallback'
}

ingredientStore.readSelectedIngredientIds = async () => ['ing_chicken_breast']
userStore.readUserProfile = async () => ({})
userStore.readBrowsingHistoryRecipeIds = async () => []
userStore.toRecommendationPreferences = () => ({})
userStore.isFavoriteRecipe = async () => false
userStore.recordRecipeHistory = async () => {}
recipeService.getRecipeAvailability = async () => recommendation

global.wx = {
  getWindowInfo: () => ({ statusBarHeight: 44, windowWidth: 375 }),
  getMenuButtonBoundingClientRect: () => ({ top: 52, left: 280, height: 32 }),
  showToast: () => {}
}

let pageDefinition
global.Page = (definition) => { pageDefinition = definition }
require('../miniprogram/packages/recipes/pages/recipe-detail/index.ts')

function createPage() {
  return {
    ...pageDefinition,
    data: JSON.parse(JSON.stringify(pageDefinition.data)),
    setData(update) { Object.assign(this.data, update) }
  }
}

async function testDetailDataAndConsistency() {
  const page = createPage()
  await page.loadRecipeDetail(recipe.id)
  assert.strictEqual(page.data.ownedIngredientCount, 1)
  assert.strictEqual(page.data.missingIngredientCount, 0)
  assert.strictEqual(page.data.missingSeasoningCount, 1)
  assert.strictEqual(page.data.alternativeSuggestions.length, 1)
  assert.strictEqual(page.data.alternativeSuggestions[0].substituteText, recommendation.substituteSuggestions[0].substituteText)
  assert.strictEqual(page.data.alternativeSuggestions[0].impact, recommendation.substituteSuggestions[0].impact)
}

function testDetailMarkup() {
  const wxml = fs.readFileSync(path.join(root, 'miniprogram/packages/recipes/pages/recipe-detail/index.wxml'), 'utf8')
  for (const text of ['已有食材', '仍需准备', '调味料', '可替代食材', '主厨建议', '缺少', '可替代', '影响']) {
    assert(wxml.includes(text), `详情页缺少 ${text}`)
  }
  assert(!wxml.includes('缺少食材'))
}

Promise.resolve()
  .then(testDetailDataAndConsistency)
  .then(testDetailMarkup)
  .then(() => console.log('菜谱详情页回归测试通过：五区展示、调味缺失、替代影响与推荐数据一致。'))
  .catch((error) => { console.error(error); process.exit(1) })
