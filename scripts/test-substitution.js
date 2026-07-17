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

const { localSubstitutionRules } = require('../miniprogram/mock/substitutions.ts')
const { getSubstituteSuggestions } = require('../miniprogram/utils/substitution.ts')
const { recommendRecipes } = require('../miniprogram/utils/recommend.ts')
const { mergeAiRecommendations } = require('../miniprogram/services/ai.service.ts')

function recipe(overrides) {
  const base = {
    id: 'recipe_substitution_test',
    name: '替代规则测试菜谱',
    description: '测试替代食材',
    image: '',
    category: 'home',
    tags: ['家常菜'],
    timeMinutes: 20,
    difficulty: 'easy',
    servings: 2,
    score: 4.5,
    cookedCount: 100,
    requiredIngredientIds: [],
    optionalIngredientIds: [],
    seasoningIds: [],
    ingredients: [],
    steps: [],
    requiredTools: [],
    allergenTags: [],
    ingredientIds: [],
    mainIngredientIds: [],
    cookTime: 20,
    rating: 4.5
  }
  const item = { ...base, ...overrides }
  item.mainIngredientIds = item.requiredIngredientIds
  item.ingredientIds = [...item.requiredIngredientIds, ...item.seasoningIds]
  return item
}

function testLocalTableCoverage() {
  assert(localSubstitutionRules.length >= 12)
  const ids = new Set(localSubstitutionRules.map((item) => item.missingIngredientId))
  for (const id of [
    'ing_oyster_sauce', 'ing_butter', 'ing_chicken_breast', 'ing_milk',
    'ing_onion', 'ing_green_pepper', 'ing_cornstarch', 'ing_rice',
    'ing_shrimp', 'ing_coriander', 'ing_cooking_wine', 'ing_sugar'
  ]) {
    assert(ids.has(id), `本地替代表缺少 ${id}`)
  }
}

function testCompositeSuggestion() {
  const [suggestion] = getSubstituteSuggestions(['ing_oyster_sauce'])
  assert.strictEqual(suggestion.substituteText, '生抽 + 少量白糖')
  assert(suggestion.impact.includes('鲜味略弱'))
}

function testAllergenAndDislikeFiltering() {
  assert.deepStrictEqual(
    getSubstituteSuggestions(['ing_oyster_sauce'], { allergenTags: ['soy'] }),
    []
  )
  assert.deepStrictEqual(
    getSubstituteSuggestions(['ing_chicken_breast'], { dislikedIngredientIds: ['ing_chicken_thigh'] }),
    []
  )
  assert.deepStrictEqual(
    getSubstituteSuggestions(['ing_milk'], { dislikedIngredients: ['豆浆'] }),
    []
  )

  const [sugarSuggestion] = getSubstituteSuggestions(['ing_sugar'], {
    dislikedIngredients: ['蜂蜜']
  })
  assert.strictEqual(sugarSuggestion.substituteText, '代糖')
  assert.deepStrictEqual(sugarSuggestion.substituteIngredientIds, ['ing_sweetener'])
}

function testOwnedSubstituteKeepsRecommendation() {
  const chicken = recipe({
    id: 'recipe_chicken',
    requiredIngredientIds: ['ing_chicken_breast'],
    ingredients: [{ ingredientId: 'ing_chicken_breast', name: '鸡胸肉', amount: '1块' }]
  })
  const results = recommendRecipes([chicken], { ingredientIds: ['ing_chicken_thigh'] })
  assert.strictEqual(results.length, 1)
  assert.strictEqual(results[0].substituteSuggestions[0].missingIngredientId, 'ing_chicken_breast')
}

function testSeasoningPenaltyIsLower() {
  const seasoningMissing = recipe({
    id: 'recipe_seasoning_missing',
    requiredIngredientIds: ['ing_chicken_breast'],
    seasoningIds: ['ing_oyster_sauce'],
    ingredients: [
      { ingredientId: 'ing_chicken_breast', name: '鸡胸肉', amount: '1块' },
      { ingredientId: 'ing_oyster_sauce', name: '蚝油', amount: '1勺' }
    ]
  })
  const mainMissing = recipe({
    id: 'recipe_main_missing',
    requiredIngredientIds: ['ing_chicken_breast', 'ing_onion'],
    ingredients: [
      { ingredientId: 'ing_chicken_breast', name: '鸡胸肉', amount: '1块' },
      { ingredientId: 'ing_onion', name: '洋葱', amount: '半个' }
    ]
  })
  const results = recommendRecipes([mainMissing, seasoningMissing], {
    ingredientIds: ['ing_chicken_breast']
  })
  assert.strictEqual(results[0].recipe.id, 'recipe_seasoning_missing')
  assert(results[0].matchScore > results[1].matchScore)
}

function testAiFailureKeepsSafeLocalSuggestions() {
  const dish = recipe({
    requiredIngredientIds: ['ing_chicken_breast'],
    seasoningIds: ['ing_oyster_sauce'],
    ingredients: [
      { ingredientId: 'ing_chicken_breast', name: '鸡胸肉', amount: '1块' },
      { ingredientId: 'ing_oyster_sauce', name: '蚝油', amount: '1勺' }
    ]
  })
  const [local] = recommendRecipes([dish], { ingredientIds: ['ing_chicken_breast'] })
  const [fallback] = mergeAiRecommendations([local], { ok: false, error: 'AI_UNAVAILABLE' })
  assert.strictEqual(fallback.source, 'fallback')
  assert.strictEqual(fallback.substituteSuggestions[0].substituteText, '生抽 + 少量白糖')
  assert(fallback.alternativeSuggestions[0].includes('鲜味略弱'))
}

function testUnsafeAiSuggestionIsRejected() {
  const dish = recipe({
    requiredIngredientIds: ['ing_chicken_breast'],
    seasoningIds: ['ing_oyster_sauce'],
    ingredients: [
      { ingredientId: 'ing_chicken_breast', name: '鸡胸肉', amount: '1块' },
      { ingredientId: 'ing_oyster_sauce', name: '蚝油', amount: '1勺' }
    ]
  })
  const [local] = recommendRecipes([dish], {
    ingredientIds: ['ing_chicken_breast'],
    allergenTags: ['soy']
  })
  const aiResponse = {
    ok: true,
    data: [{
      recipeId: dish.id,
      rank: 1,
      reason: 'AI 推荐理由',
      alternativeSuggestions: [],
      confidence: 0.8,
      substituteSuggestions: [{
        missingIngredientId: 'ing_oyster_sauce',
        missingIngredientName: '蚝油',
        substituteIngredientIds: ['ing_soy_sauce'],
        substituteText: '生抽',
        explanation: '以生抽代替。',
        impact: '鲜味稍弱。',
        source: 'ai',
        risk: 'low'
      }]
    }]
  }
  const [merged] = mergeAiRecommendations([local], aiResponse, { allergenTags: ['soy'] })
  assert.deepStrictEqual(merged.substituteSuggestions, [])
}

testLocalTableCoverage()
testCompositeSuggestion()
testAllergenAndDislikeFiltering()
testOwnedSubstituteKeepsRecommendation()
testSeasoningPenaltyIsLower()
testAiFailureKeepsSafeLocalSuggestions()
testUnsafeAiSuggestionIsRejected()

console.log('替代食材规则测试通过：12 条本地规则、组合替代、过敏/不喜欢过滤、主料替代保留、调味低惩罚与 AI 降级。')
