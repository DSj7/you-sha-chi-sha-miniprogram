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

const {
  calculateRecommendation,
  normalizeIngredientId,
  recommendRecipes
} = require('../miniprogram/utils/recommend.ts')

function recipe(overrides) {
  const base = {
    id: 'recipe_base',
    name: '测试菜谱',
    description: '用于推荐算法测试',
    image: '/assets/recipes/test.jpg',
    category: 'quick',
    tags: ['测试'],
    timeMinutes: 15,
    difficulty: 'easy',
    servings: 2,
    score: 4.5,
    cookedCount: 100,
    requiredIngredientIds: [],
    optionalIngredientIds: [],
    seasoningIds: [],
    ingredients: [],
    steps: [
      {
        order: 1,
        text: '测试步骤',
        heat: 'medium',
        timerSeconds: 60,
        tips: '测试提示',
        image: '/assets/steps/test.jpg'
      }
    ],
    requiredTools: ['炒锅'],
    allergenTags: [],
    ingredientIds: [],
    mainIngredientIds: [],
    cookTime: 15,
    rating: 4.5
  }
  const item = { ...base, ...overrides }
  item.mainIngredientIds = item.mainIngredientIds.length > 0
    ? item.mainIngredientIds
    : item.requiredIngredientIds
  item.ingredientIds = Array.from(new Set([
    ...item.requiredIngredientIds,
    ...item.optionalIngredientIds,
    ...item.seasoningIds
  ]))
  item.cookTime = item.cookTime || item.timeMinutes
  item.rating = item.rating || item.score
  return item
}

const tomatoEgg = recipe({
  id: 'recipe_tomato_egg',
  name: '番茄炒蛋',
  requiredIngredientIds: ['ing_tomato', 'ing_egg'],
  mainIngredientIds: ['ing_tomato', 'ing_egg'],
  optionalIngredientIds: ['ing_green_onion'],
  seasoningIds: ['ing_salt', 'ing_sugar'],
  allergenTags: ['egg'],
  score: 4.8,
  cookedCount: 500
})

const eggToast = recipe({
  id: 'recipe_egg_toast',
  name: '鸡蛋吐司',
  requiredIngredientIds: ['ing_egg', 'ing_toast'],
  mainIngredientIds: ['ing_egg', 'ing_toast'],
  seasoningIds: ['ing_salt'],
  allergenTags: ['egg', 'gluten'],
  score: 4.4,
  cookedCount: 180
})

const tofuDish = recipe({
  id: 'recipe_mapo_tofu',
  name: '麻婆豆腐',
  requiredIngredientIds: ['ing_tofu', 'ing_pork_mince'],
  mainIngredientIds: ['ing_tofu', 'ing_pork_mince'],
  seasoningIds: ['ing_chili_bean_paste', 'ing_soy_sauce'],
  allergenTags: ['soy'],
  score: 4.9,
  cookedCount: 620
})

const porkDish = recipe({
  id: 'recipe_braised_pork',
  name: '红烧肉',
  requiredIngredientIds: ['ing_pork_belly'],
  mainIngredientIds: ['ing_pork_belly'],
  seasoningIds: ['ing_soy_sauce', 'ing_sugar'],
  timeMinutes: 55,
  cookTime: 55,
  score: 4.7,
  cookedCount: 700
})

const lightTofu = recipe({
  id: 'recipe_light_tofu',
  name: '清淡豆腐汤',
  category: 'light',
  tags: ['清淡', '汤'],
  requiredIngredientIds: ['ing_tofu'],
  mainIngredientIds: ['ing_tofu'],
  seasoningIds: ['ing_salt'],
  servings: 4,
  score: 4.3,
  cookedCount: 100
})

const potatoBeef = recipe({
  id: 'recipe_potato_beef',
  name: '土豆炖牛肉',
  requiredIngredientIds: ['ing_potato', 'ing_beef'],
  mainIngredientIds: ['ing_potato', 'ing_beef'],
  seasoningIds: ['ing_salt', 'ing_soy_sauce'],
  timeMinutes: 45,
  cookTime: 45,
  difficulty: 'medium',
  score: 4.6,
  cookedCount: 300
})

const tripleIngredientDish = recipe({
  id: 'recipe_tomato_egg_potato',
  name: '番茄鸡蛋土豆',
  requiredIngredientIds: ['ing_tomato', 'ing_egg', 'ing_potato'],
  mainIngredientIds: ['ing_tomato', 'ing_egg', 'ing_potato'],
  seasoningIds: ['ing_salt'],
  score: 4.1,
  cookedCount: 90
})

const tomatoEggQuick = recipe({
  id: 'recipe_tomato_egg_quick',
  name: '快手番茄炒蛋',
  requiredIngredientIds: ['ing_tomato', 'ing_egg'],
  mainIngredientIds: ['ing_tomato', 'ing_egg'],
  seasoningIds: ['ing_salt'],
  allergenTags: ['egg'],
  score: 4.7,
  cookedCount: 460
})

const recipes = [eggToast, potatoBeef, tomatoEgg, tofuDish, porkDish]

function ids(results) {
  return results.map((item) => item.recipe.id)
}

function testSingleIngredientMatch() {
  const results = recommendRecipes(recipes, { ingredientIds: ['ing_egg'] })

  assert(results.length > 0)
  assert(results.every((item) => item.matchedIngredientIds.includes('ing_egg')))
  assert(!ids(results).includes('recipe_potato_beef'))
}

function testMultipleIngredientMatch() {
  const results = recommendRecipes(recipes, {
    ingredientIds: ['ing_tomato', 'ing_egg']
  })

  assert.strictEqual(results[0].recipe.id, 'recipe_tomato_egg')
  assert(results[0].matchRate >= 90)
  assert.deepStrictEqual(results[0].missingRequiredIngredientIds, [])
}

function testFullMatchSortsBeforePartial() {
  const results = recommendRecipes([eggToast, tomatoEgg], {
    ingredientIds: ['ing_tomato', 'ing_egg']
  })

  assert.deepStrictEqual(ids(results), ['recipe_tomato_egg', 'recipe_egg_toast'])
}

function testPartialMatchSorting() {
  const results = recommendRecipes([eggToast, tripleIngredientDish], {
    ingredientIds: ['ing_tomato', 'ing_egg']
  })

  assert.strictEqual(results[0].recipe.id, 'recipe_tomato_egg_potato')
  assert.deepStrictEqual(results[0].missingRequiredIngredientIds, ['ing_potato'])
  assert(results[0].matchRate >= results[1].matchRate)
}

function testNoMatchReturnsEmpty() {
  const results = recommendRecipes(recipes, {
    ingredientIds: ['ing_cucumber']
  })

  assert.deepStrictEqual(results, [])
}

function testAliasNormalization() {
  assert.strictEqual(normalizeIngredientId('番茄'), 'ing_tomato')
  assert.strictEqual(normalizeIngredientId('西红柿'), 'ing_tomato')

  const result = calculateRecommendation(tomatoEgg, ['番茄', '鸡蛋'])
  assert.strictEqual(result.recipe.id, 'recipe_tomato_egg')
  assert(result.matchRate >= 90)
}

function testSeasoningDoesNotDriveMainRanking() {
  const saltOnly = recommendRecipes([tomatoEgg, eggToast], {
    ingredientIds: ['ing_salt']
  })
  assert.deepStrictEqual(saltOnly, [])

  const withoutSeasoning = calculateRecommendation(tomatoEgg, [
    'ing_tomato',
    'ing_egg'
  ])
  assert.deepStrictEqual(withoutSeasoning.missingRequiredIngredientIds, [])
  assert(withoutSeasoning.matchRate >= 90)
}

function testMatchRateRange() {
  const results = recommendRecipes(recipes, {
    ingredientIds: ['ing_tomato', 'ing_egg', 'ing_tofu', 'ing_pork_belly']
  })

  assert(results.length > 0)
  results.forEach((item) => {
    assert(item.matchRate >= 0)
    assert(item.matchRate <= 100)
  })
}

function testClearIngredientsReturnsHotList() {
  const results = recommendRecipes(recipes, { ingredientIds: [] })

  assert.strictEqual(results.length, recipes.length)
  assert(results.every((item) => item.matchRate === 0))
  assert(results.every((item) => item.matchedIngredientIds.length === 0))
}

function testStableSorting() {
  const first = ids(recommendRecipes(recipes, {
    ingredientIds: ['ing_tomato', 'ing_egg', 'ing_pork_belly']
  }))
  const second = ids(recommendRecipes(recipes, {
    ingredientIds: ['ing_tomato', 'ing_egg', 'ing_pork_belly']
  }))

  assert.deepStrictEqual(first, second)
}

function testHardFilters() {
  const allergenResults = recommendRecipes([tomatoEgg, eggToast, tofuDish], {
    ingredientIds: ['ing_egg', 'ing_tofu'],
    allergenTags: ['egg']
  })
  assert(!ids(allergenResults).includes('recipe_tomato_egg'))
  assert(!ids(allergenResults).includes('recipe_egg_toast'))
  assert(ids(allergenResults).includes('recipe_mapo_tofu'))

  const dislikedResults = recommendRecipes([tomatoEgg, eggToast], {
    ingredientIds: ['ing_tomato', 'ing_egg'],
    dislikedIngredientIds: ['ing_tomato']
  })
  assert(!ids(dislikedResults).includes('recipe_tomato_egg'))
  assert(ids(dislikedResults).includes('recipe_egg_toast'))

  const timeResults = recommendRecipes([porkDish, tomatoEgg], {
    ingredientIds: ['ing_pork_belly', 'ing_egg'],
    maxTimeMinutes: 30
  })
  assert(!ids(timeResults).includes('recipe_braised_pork'))

  const difficultyResults = recommendRecipes([potatoBeef, tomatoEgg], {
    ingredientIds: ['ing_potato', 'ing_tomato'],
    maxDifficulty: 'easy'
  })
  assert(!ids(difficultyResults).includes('recipe_potato_beef'))
}

function testTastePreferenceBoost() {
  const results = recommendRecipes([tomatoEgg, lightTofu], {
    ingredientIds: [],
    tasteTags: ['清淡']
  })

  assert.strictEqual(results[0].recipe.id, 'recipe_light_tofu')
}

function testRecentRecipesAreDemoted() {
  const results = recommendRecipes([tomatoEgg, tomatoEggQuick], {
    ingredientIds: ['ing_tomato', 'ing_egg'],
    recentRecipeIds: ['recipe_tomato_egg']
  })

  assert(ids(results).indexOf('recipe_tomato_egg') > ids(results).indexOf('recipe_tomato_egg_quick'))
}

function testCommonIngredientAndFamilySizeBoost() {
  const results = recommendRecipes([tomatoEgg, lightTofu], {
    ingredientIds: [],
    commonIngredientIds: ['ing_tofu'],
    familySize: 4
  })

  assert.strictEqual(results[0].recipe.id, 'recipe_light_tofu')
}

testSingleIngredientMatch()
testMultipleIngredientMatch()
testFullMatchSortsBeforePartial()
testPartialMatchSorting()
testNoMatchReturnsEmpty()
testAliasNormalization()
testSeasoningDoesNotDriveMainRanking()
testMatchRateRange()
testClearIngredientsReturnsHotList()
testStableSorting()
testHardFilters()
testTastePreferenceBoost()
testRecentRecipesAreDemoted()
testCommonIngredientAndFamilySizeBoost()

console.log('推荐算法测试通过：单食材、多食材、完全匹配、部分匹配、无结果、别名、调料权重、匹配度范围、清空热门、稳定排序、硬过滤、口味加权、最近浏览降权、常用食材和家庭人数加权。')
