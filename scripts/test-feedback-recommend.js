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

const { recommendRecipes } = require('../miniprogram/utils/recommend.ts')
const { applyCookingFeedbackToProfile } = require('../miniprogram/utils/preference-learning.ts')

function recipe(overrides) {
  return {
    id: 'base',
    name: '测试料理',
    description: '',
    image: '',
    category: 'home',
    tags: [],
    timeMinutes: 25,
    difficulty: 'easy',
    servings: 2,
    score: 4.5,
    rating: 4.5,
    cookedCount: 100,
    ingredientIds: [],
    mainIngredientIds: [],
    requiredIngredientIds: [],
    optionalIngredientIds: [],
    seasoningIds: [],
    ingredients: [],
    steps: [],
    requiredTools: [],
    allergenTags: [],
    cookTime: 25,
    ...overrides
  }
}

const spicy = recipe({
  id: 'spicy',
  name: '香辣豆腐',
  tags: ['川味', '下饭'],
  ingredientIds: ['ing_tofu', 'ing_dried_chili'],
  seasoningIds: ['ing_dried_chili'],
  score: 4.9,
  rating: 4.9,
  cookedCount: 800
})
const mild = recipe({
  id: 'mild',
  name: '清炖豆腐',
  tags: ['清淡', '家常'],
  category: 'light',
  ingredientIds: ['ing_tofu'],
  score: 4.2,
  rating: 4.2
})
const similar = recipe({
  id: 'similar',
  name: '川味茄子',
  tags: ['川味', '下饭'],
  ingredientIds: ['ing_eggplant'],
  score: 4.1,
  rating: 4.1
})

const profile = {
  ingredientWeights: {},
  recipeTagWeights: {},
  tasteSignalWeights: {}
}

function feedback(id, tags, recipeTags) {
  return {
    id,
    recipeId: 'spicy',
    recipeName: '香辣豆腐',
    rating: tags.includes('下次还会做') ? 5 : 3,
    tags,
    note: '',
    recipeTags,
    ingredientIds: ['ing_tofu', 'ing_dried_chili'],
    createdAt: 1,
    updatedAt: 1
  }
}

let learned = profile
for (let index = 0; index < 3; index += 1) {
  learned = applyCookingFeedbackToProfile(learned, feedback(`hot-${index}`, ['太辣'], ['川味']))
}

const afterSpicyFeedback = recommendRecipes([spicy, mild], {
  ingredientIds: [],
  tasteSignalWeights: learned.tasteSignalWeights
})
assert.strictEqual(afterSpicyFeedback[0].recipe.id, 'mild', '多次太辣后辣味菜应降到清淡菜之后')

learned = applyCookingFeedbackToProfile(
  learned,
  feedback('again', ['下次还会做'], ['川味', '下饭'])
)
const afterCookAgain = recommendRecipes([mild, similar], {
  ingredientIds: [],
  recipeTagWeights: learned.recipeTagWeights,
  ingredientWeights: learned.ingredientWeights,
  tasteSignalWeights: {}
})
assert.strictEqual(afterCookAgain[0].recipe.id, 'similar', '下次还会做后相似标签菜应上升')

const allergySafe = recommendRecipes([
  recipe({ id: 'unsafe', name: '花生小菜', allergenTags: ['peanut'], score: 5, rating: 5 }),
  mild
], {
  ingredientIds: [],
  allergenTags: ['peanut'],
  recipeTagWeights: { 'recipe:unsafe': 5, 川味: 5 },
  tasteSignalWeights: { spicy: 5 }
})
assert(!allergySafe.some((item) => item.recipe.id === 'unsafe'), '反馈权重不得绕过过敏硬过滤')

const saltyLearned = applyCookingFeedbackToProfile(
  profile,
  feedback('salty', ['太咸'], [])
)
const richDish = recipe({
  id: 'rich',
  name: '酱香红烧菜',
  ingredientIds: ['ing_dark_soy_sauce'],
  seasoningIds: ['ing_dark_soy_sauce']
})
assert.strictEqual(
  recommendRecipes([richDish, mild], {
    ingredientIds: [],
    tasteSignalWeights: saltyLearned.tasteSignalWeights
  })[0].recipe.id,
  'mild',
  '太咸应降低重口味菜权重'
)

const hardLearned = applyCookingFeedbackToProfile(
  profile,
  feedback('hard', ['步骤太难'], [])
)
assert.strictEqual(
  recommendRecipes([
    recipe({ id: 'hard', difficulty: 'hard', score: 4.9, rating: 4.9 }),
    recipe({ id: 'easy', difficulty: 'easy', score: 4.2, rating: 4.2 })
  ], {
    ingredientIds: [],
    tasteSignalWeights: hardLearned.tasteSignalWeights
  })[0].recipe.id,
  'easy',
  '步骤太难应降低高难度菜权重'
)

const timeLearned = applyCookingFeedbackToProfile(
  profile,
  feedback('long', ['时间太长'], [])
)
assert.strictEqual(
  recommendRecipes([
    recipe({ id: 'long', timeMinutes: 60, cookTime: 60, score: 4.9, rating: 4.9 }),
    recipe({ id: 'short', timeMinutes: 15, cookTime: 15, score: 4.1, rating: 4.1 })
  ], {
    ingredientIds: [],
    tasteSignalWeights: timeLearned.tasteSignalWeights
  })[0].recipe.id,
  'short',
  '时间太长应优先推荐短时间菜'
)

const dislikeLearned = applyCookingFeedbackToProfile(
  profile,
  {
    ...feedback('dislike', ['不符合我的口味'], ['川味']),
    rating: 1
  }
)
assert.strictEqual(
  recommendRecipes([
    similar,
    recipe({ id: 'other', name: '清蒸时蔬', tags: ['清淡'], score: 4, rating: 4 })
  ], {
    ingredientIds: [],
    recipeTagWeights: dislikeLearned.recipeTagWeights
  })[0].recipe.id,
  'other',
  '不符合口味应降低相似标签权重'
)

console.log('推荐反馈权重测试通过：辣/咸/难度/时长/相似口味权重与过敏硬过滤均正常。')
