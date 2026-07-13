const assert = require('assert')
const https = require('https')
const { EventEmitter } = require('events')
const {
  validateGeneratedRecipeBusiness
} = require('../cloudfunctions/aiGateway/_shared/generated-recipe')

process.env.NODE_ENV = 'test'
process.env.OPENAI_API_KEY = 'test-key'
process.env.OPENAI_MODEL = 'test-model'
process.env.AI_REQUEST_TIMEOUT_MS = '1000'
process.env.AI_DAILY_USER_LIMIT = '50'

const ingredientCatalog = [
  { id: 'ing_tomato', name: '西红柿', aliases: ['番茄'], isSeasoning: false, allergenTags: [] },
  { id: 'ing_egg', name: '鸡蛋', aliases: [], isSeasoning: false, allergenTags: ['egg'] },
  { id: 'ing_potato', name: '马铃薯', aliases: ['土豆'], isSeasoning: false, allergenTags: [] },
  { id: 'ing_salt', name: '盐', aliases: ['食盐'], isSeasoning: true, allergenTags: [] },
  { id: 'ing_cooking_oil', name: '食用油', aliases: ['植物油'], isSeasoning: true, allergenTags: [] }
]

const baseRequest = {
  action: 'generateRecipe',
  availableIngredientIds: ['ing_tomato'],
  tastePreferences: ['家常'],
  dislikedIngredientIds: [],
  dislikedIngredients: [],
  allergenTags: [],
  maxTimeMinutes: 30,
  maxDifficulty: 'medium',
  servings: 2,
  availableTools: ['炒锅', '锅铲'],
  ingredientCatalog
}

const baseRecipe = {
  title: '清炒西红柿',
  description: '酸甜清爽的快手家常菜。',
  timeMinutes: 12,
  difficulty: 'easy',
  servings: 2,
  ingredients: [
    { ingredientId: 'ing_tomato', name: '西红柿', amount: '2 个' }
  ],
  seasonings: [
    { ingredientId: 'ing_salt', name: '盐', amount: '2 克' },
    { ingredientId: 'ing_cooking_oil', name: '食用油', amount: '10 毫升' }
  ],
  steps: [
    {
      order: 1,
      text: '将西红柿洗净切块。',
      ingredientIds: ['ing_tomato'],
      heat: 'none',
      timerSeconds: 120,
      tips: '切成大小均匀的块。'
    },
    {
      order: 2,
      text: '炒锅中放食用油，中火炒西红柿，加入盐调味。',
      ingredientIds: ['ing_tomato', 'ing_cooking_oil', 'ing_salt'],
      heat: 'medium',
      timerSeconds: 300,
      tips: '炒到西红柿变软即可。'
    }
  ],
  requiredTools: ['炒锅', '锅铲'],
  allergenTags: [],
  substitutions: [
    {
      ingredientId: 'ing_tomato',
      ingredientName: '西红柿',
      substituteIngredientId: 'ing_potato',
      substituteName: '马铃薯',
      note: '口感会更绵软，需要延长烹饪时间。'
    }
  ],
  cookingTips: ['西红柿切块后尽快下锅，汁水更足。']
}

function copy(value) {
  return JSON.parse(JSON.stringify(value))
}

function issueCodes(recipe, request = baseRequest) {
  return validateGeneratedRecipeBusiness(recipe, request).map((item) => item.code)
}

function testEightBusinessRules() {
  assert.deepStrictEqual(issueCodes(copy(baseRecipe)), [])

  const allergyRecipe = copy(baseRecipe)
  allergyRecipe.ingredients[0] = { ingredientId: 'ing_egg', name: '鸡蛋', amount: '2 个' }
  allergyRecipe.steps[0].ingredientIds = ['ing_egg']
  allergyRecipe.steps[0].text = '将鸡蛋打散。'
  allergyRecipe.substitutions[0].ingredientId = 'ing_egg'
  allergyRecipe.substitutions[0].ingredientName = '鸡蛋'
  allergyRecipe.allergenTags = ['egg']
  const allergyRequest = { ...baseRequest, availableIngredientIds: ['ing_egg'], allergenTags: ['egg'] }
  assert(issueCodes(allergyRecipe, allergyRequest).includes('ALLERGEN_VIOLATION'))

  const missingIdRecipe = copy(baseRecipe)
  missingIdRecipe.ingredients[0].ingredientId = 'ing_missing'
  assert(issueCodes(missingIdRecipe).includes('INGREDIENT_ID_NOT_FOUND'))

  const brokenSteps = copy(baseRecipe)
  brokenSteps.steps[1].order = 3
  assert(issueCodes(brokenSteps).includes('STEP_ORDER_INVALID'))

  const undeclaredStep = copy(baseRecipe)
  undeclaredStep.steps[0].ingredientIds.push('ing_potato')
  assert(issueCodes(undeclaredStep).includes('STEP_UNDECLARED_INGREDIENT'))

  const invalidLimit = copy(baseRecipe)
  invalidLimit.timeMinutes = 45
  invalidLimit.difficulty = 'hard'
  const limitCodes = issueCodes(invalidLimit)
  assert(limitCodes.includes('TIME_INVALID'))
  assert(limitCodes.includes('DIFFICULTY_INVALID'))

  const missingTool = copy(baseRecipe)
  missingTool.requiredTools.push('烤箱')
  assert(issueCodes(missingTool).includes('TOOL_UNAVAILABLE'))

  const dangerousRecipe = copy(baseRecipe)
  dangerousRecipe.steps[1].text = '油锅起火后立即倒水灭火。'
  assert(issueCodes(dangerousRecipe).includes('DANGEROUS_OPERATION'))

  const emptyRecipe = copy(baseRecipe)
  emptyRecipe.title = ''
  assert(issueCodes(emptyRecipe).includes('EMPTY_CONTENT'))
}

function mockOpenAI(recipe) {
  https.request = (_options, callback) => {
    const request = new EventEmitter()
    request.write = () => {}
    request.end = () => {
      const response = new EventEmitter()
      response.statusCode = 200
      callback(response)
      response.emit('data', Buffer.from(JSON.stringify({
        output_text: JSON.stringify({ recipe })
      })))
      response.emit('end')
    }
    return request
  }
}

function makeCloud() {
  const state = { saved: [] }
  const db = {
    command: {
      inc(value) {
        return { __inc: value }
      }
    },
    serverDate() {
      return new Date('2026-07-10T00:00:00.000Z')
    },
    collection(name) {
      return {
        doc(id) {
          return { id }
        },
        async add({ data }) {
          state.saved.push({ name, data })
          return { _id: 'generated-test-id' }
        }
      }
    },
    runTransaction(handler) {
      return handler({
        async get() {
          throw new Error('not found')
        },
        async create() {},
        async update() {}
      })
    }
  }

  return {
    state,
    getWXContext() {
      return { OPENID: 'generated-recipe-test-user' }
    },
    database() {
      return db
    }
  }
}

async function testSaveIsolation() {
  const cloud = makeCloud()
  global.__TEST_WX_CLOUD__ = cloud
  mockOpenAI(baseRecipe)
  delete require.cache[require.resolve('../cloudfunctions/aiGateway/index.js')]
  const gateway = require('../cloudfunctions/aiGateway/index.js')
  const result = await gateway.main(baseRequest)

  assert.strictEqual(result.ok, true)
  assert.strictEqual(result.data.generatedRecipeId, 'generated-test-id')
  assert.strictEqual(cloud.state.saved.length, 1)
  assert.strictEqual(cloud.state.saved[0].name, 'generated_recipes')
  assert.strictEqual(cloud.state.saved[0].data.source, 'ai')
  assert.strictEqual(cloud.state.saved.some((item) => item.name === 'recipes'), false)
}

async function testRejectedRecipeIsNotSaved() {
  const cloud = makeCloud()
  const invalidRecipe = copy(baseRecipe)
  invalidRecipe.steps[1].text = '油锅起火后立即倒水灭火。'
  global.__TEST_WX_CLOUD__ = cloud
  mockOpenAI(invalidRecipe)
  delete require.cache[require.resolve('../cloudfunctions/aiGateway/index.js')]
  const gateway = require('../cloudfunctions/aiGateway/index.js')
  const result = await gateway.main(baseRequest)

  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'RECIPE_VALIDATION_FAILED')
  assert(result.validationIssues.some((item) => item.code === 'DANGEROUS_OPERATION'))
  assert.strictEqual(cloud.state.saved.length, 0)
}

async function run() {
  testEightBusinessRules()
  await testSaveIsolation()
  await testRejectedRecipeIsNotSaved()
  console.log('AI 菜谱测试通过：8 项业务校验、generated_recipes 隔离保存、校验失败不落库。')
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
