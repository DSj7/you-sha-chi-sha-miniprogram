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

const { ingredientCategories, mockIngredients } = require('../miniprogram/mock/ingredients.ts')
const { mockRecipes } = require('../miniprogram/mock/recipes.ts')

const errors = []

function fail(message) {
  errors.push(message)
}

function findDuplicates(items, label) {
  const seen = new Set()
  const duplicates = new Set()

  for (const item of items) {
    if (!item.id) {
      fail(`${label} 存在缺失 id 的记录`)
      continue
    }

    if (seen.has(item.id)) {
      duplicates.add(item.id)
    }
    seen.add(item.id)
  }

  for (const id of duplicates) {
    fail(`${label} ID 重复：${id}`)
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

findDuplicates(mockIngredients, '食材')
findDuplicates(mockRecipes, '菜谱')

const ingredientById = new Map(mockIngredients.map((ingredient) => [ingredient.id, ingredient]))
const recipeById = new Map(mockRecipes.map((recipe) => [recipe.id, recipe]))

if (mockIngredients.length < 100) {
  fail(`食材数量不足 100：当前 ${mockIngredients.length}`)
}

if (mockRecipes.length < 50) {
  fail(`菜谱数量不足 50：当前 ${mockRecipes.length}`)
}

const ingredientCategoryIds = new Set(ingredientCategories.map((category) => category.id))
for (const category of ingredientCategories) {
  const count = mockIngredients.filter((ingredient) => ingredient.categoryId === category.id).length
  if (count === 0) {
    fail(`食材分类未覆盖：${category.name}(${category.id})`)
  }
}

for (const ingredient of mockIngredients) {
  if (!ingredientCategoryIds.has(ingredient.categoryId)) {
    fail(`食材 ${ingredient.id} 使用了不存在的分类：${ingredient.categoryId}`)
  }
}

const requiredAliasCases = [
  ['ing_tomato', ['番茄']],
  ['ing_potato', ['土豆']],
  ['ing_green_onion', ['小葱']],
  ['ing_bok_choy', ['上海青', '小白菜']]
]

for (const [id, aliases] of requiredAliasCases) {
  const ingredient = ingredientById.get(id)
  if (!ingredient) {
    fail(`指定别名食材不存在：${id}`)
    continue
  }

  for (const alias of aliases) {
    if (!ingredient.aliases.includes(alias)) {
      fail(`食材 ${id} 缺少指定别名：${alias}`)
    }
  }
}

const requiredRecipeCategories = [
  'quick',
  'home',
  'rice_killer',
  'soup',
  'breakfast',
  'staple',
  'vegetarian',
  'seafood',
  'light',
  'air_fryer'
]

for (const category of requiredRecipeCategories) {
  const count = mockRecipes.filter((recipe) => recipe.category === category).length
  if (count === 0) {
    fail(`菜谱分类未覆盖：${category}`)
  }
}

for (const ingredient of mockIngredients) {
  const requiredFields = [
    'id',
    'name',
    'categoryId',
    'icon',
    'image',
    'searchableText'
  ]

  for (const field of requiredFields) {
    if (!isNonEmptyString(ingredient[field])) {
      fail(`食材 ${ingredient.id || ingredient.name} 缺少字段：${field}`)
    }
  }

  if (!Array.isArray(ingredient.aliases)) {
    fail(`食材 ${ingredient.id} aliases 必须是数组`)
  }

  if (typeof ingredient.isCommon !== 'boolean') {
    fail(`食材 ${ingredient.id} isCommon 必须是布尔值`)
  }

  if (typeof ingredient.isSeasoning !== 'boolean') {
    fail(`食材 ${ingredient.id} isSeasoning 必须是布尔值`)
  }

  if (!Array.isArray(ingredient.allergenTags)) {
    fail(`食材 ${ingredient.id} allergenTags 必须是数组`)
  }
}

for (const recipe of mockRecipes) {
  if (!isNonEmptyString(recipe.image)) {
    fail(`菜谱 ${recipe.id} 缺少图片`)
  }

  if (!Number.isFinite(recipe.timeMinutes) || recipe.timeMinutes <= 0) {
    fail(`菜谱 ${recipe.id} 缺少有效时间`)
  }

  if (!['easy', 'medium', 'hard'].includes(recipe.difficulty)) {
    fail(`菜谱 ${recipe.id} 缺少有效难度`)
  }

  if (!Array.isArray(recipe.requiredIngredientIds) || recipe.requiredIngredientIds.length === 0) {
    fail(`菜谱 ${recipe.id} 缺少主要食材`)
  } else {
    const hasMajorIngredient = recipe.requiredIngredientIds.some((id) => {
      const ingredient = ingredientById.get(id)
      return ingredient && !ingredient.isSeasoning
    })

    if (!hasMajorIngredient) {
      fail(`菜谱 ${recipe.id} 主要食材不能全部是调味料`)
    }
  }

  const referenceGroups = [
    ['requiredIngredientIds', recipe.requiredIngredientIds],
    ['optionalIngredientIds', recipe.optionalIngredientIds],
    ['seasoningIds', recipe.seasoningIds],
    ['ingredients', recipe.ingredients.map((item) => item.ingredientId)]
  ]

  for (const [field, ids] of referenceGroups) {
    if (!Array.isArray(ids)) {
      fail(`菜谱 ${recipe.id} ${field} 必须是数组`)
      continue
    }

    for (const id of ids) {
      if (!ingredientById.has(id)) {
        fail(`菜谱 ${recipe.id} 引用了不存在的食材 ID：${field}.${id}`)
      }
    }
  }

  const amountIds = new Set(recipe.ingredients.map((item) => item.ingredientId))
  for (const id of recipe.requiredIngredientIds) {
    if (!amountIds.has(id)) {
      fail(`菜谱 ${recipe.id} requiredIngredientIds 中的 ${id} 未出现在 ingredients 用量列表`)
    }
  }

  if (!Array.isArray(recipe.steps) || recipe.steps.length === 0) {
    fail(`菜谱 ${recipe.id} 缺少步骤`)
  } else {
    const orders = recipe.steps.map((item) => item.order)
    const uniqueOrders = new Set(orders)

    if (uniqueOrders.size !== orders.length) {
      fail(`菜谱 ${recipe.id} 步骤序号重复`)
    }

    for (let index = 0; index < recipe.steps.length; index += 1) {
      const expected = index + 1
      if (!uniqueOrders.has(expected)) {
        fail(`菜谱 ${recipe.id} 步骤不连续，缺少第 ${expected} 步`)
      }
    }

    for (const item of recipe.steps) {
      if (!isNonEmptyString(item.text)) {
        fail(`菜谱 ${recipe.id} 第 ${item.order} 步缺少 text`)
      }

      if (!isNonEmptyString(item.heat)) {
        fail(`菜谱 ${recipe.id} 第 ${item.order} 步缺少 heat`)
      }

      if (!Number.isFinite(item.timerSeconds) || item.timerSeconds < 0) {
        fail(`菜谱 ${recipe.id} 第 ${item.order} 步缺少有效 timerSeconds`)
      }

      if (!isNonEmptyString(item.image)) {
        fail(`菜谱 ${recipe.id} 第 ${item.order} 步缺少 image`)
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`数据校验失败，共 ${errors.length} 个问题：`)
  for (const error of errors) {
    console.error(`- ${error}`)
  }
  process.exit(1)
}

console.log(`数据校验通过：${mockIngredients.length} 种食材，${mockRecipes.length} 道菜谱。`)
console.log(`食材 ID 唯一：${ingredientById.size === mockIngredients.length ? '是' : '否'}`)
console.log(`菜谱 ID 唯一：${recipeById.size === mockRecipes.length ? '是' : '否'}`)
