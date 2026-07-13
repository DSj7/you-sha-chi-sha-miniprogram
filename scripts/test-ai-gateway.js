const assert = require('assert')
const fs = require('fs')
const https = require('https')
const { EventEmitter } = require('events')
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

process.env.NODE_ENV = 'test'

function pngBuffer(width = 16, height = 16, extraBytes = 0) {
  const header = Buffer.alloc(24 + extraBytes)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header, 0)
  header.writeUInt32BE(width, 16)
  header.writeUInt32BE(height, 20)
  return header
}

function clearGateway() {
  delete require.cache[require.resolve('../cloudfunctions/aiGateway/index.js')]
  delete require.cache[require.resolve('../cloudfunctions/aiGateway/_shared/openai.js')]
  return require('../cloudfunctions/aiGateway/index.js')
}

function makeCloud(options = {}) {
  const state = {
    count: options.count || 0,
    updated: false,
    created: false
  }
  const db = {
    command: {
      inc(value) {
        return { __inc: value }
      }
    },
    serverDate() {
      return new Date('2026-07-07T00:00:00.000Z')
    },
    collection(name) {
      return {
        name,
        doc(id) {
          return { id }
        }
      }
    },
    runTransaction(handler) {
      return handler({
        async get() {
          if (options.missing) {
            throw new Error('not found')
          }
          return { data: { count: state.count } }
        },
        async create() {
          state.created = true
          state.count = 1
        },
        async update(_docRef, data) {
          state.updated = true
          state.count += data.count && data.count.__inc ? data.count.__inc : 0
        }
      })
    }
  }

  return {
    state,
    getWXContext() {
      return { OPENID: options.openid || 'openid-test-user-1234567890' }
    },
    async downloadFile() {
      return {
        fileContent: options.fileContent || pngBuffer()
      }
    },
    database() {
      return db
    }
  }
}

function makeConcurrentCloud(options = {}) {
  const state = {
    count: 0,
    creates: 0,
    updates: 0
  }
  let chain = Promise.resolve()
  const db = {
    command: {
      inc(value) {
        return { __inc: value }
      }
    },
    serverDate() {
      return new Date('2026-07-07T00:00:00.000Z')
    },
    collection() {
      return {
        doc(id) {
          return { id }
        }
      }
    },
    runTransaction(handler) {
      const run = chain.then(() => handler({
        async get() {
          if (state.count === 0) {
            throw new Error('not found')
          }
          return { data: { count: state.count } }
        },
        async create() {
          if (state.count !== 0) {
            throw new Error('duplicate')
          }
          state.creates += 1
          state.count = 1
        },
        async update(_docRef, data) {
          state.updates += 1
          state.count += data.count && data.count.__inc ? data.count.__inc : 0
        }
      }))
      chain = run.catch(() => {})
      return run
    }
  }

  return {
    state,
    getWXContext() {
      return { OPENID: options.openid || 'openid-concurrent-test' }
    },
    async downloadFile() {
      return { fileContent: pngBuffer() }
    },
    database() {
      return db
    }
  }
}

function setEnv(values = {}) {
  process.env.OPENAI_API_KEY = values.key || ''
  process.env.OPENAI_MODEL = values.model || ''
  process.env.OPENAI_VISION_MODEL = values.visionModel || ''
  process.env.AI_REQUEST_TIMEOUT_MS = values.timeoutMs || '20'
  process.env.AI_DAILY_USER_LIMIT = values.limit || '50'
}

const recommendEvent = {
  action: 'recommendRecipes',
  selectedIngredientIds: ['ing_egg'],
  selectedIngredients: [],
  candidates: [
    {
      recipeId: 'recipe_egg',
      name: 'Egg',
      description: 'Egg dish',
      tags: ['quick'],
      matchScore: 80,
      matchRate: 90,
      matchedIngredientIds: ['ing_egg'],
      matchedIngredientNames: ['Egg'],
      missingRequiredIngredientIds: [],
      missingRequiredIngredientNames: [],
      missingSeasoningIds: [],
      missingSeasoningNames: []
    }
  ]
}

function mockHttpsResponse(statusCode, body) {
  return { statusCode, body: JSON.stringify(body) }
}

function setHttpsMock(handler) {
  https.request = (options, callback) => {
    const request = new EventEmitter()
    let payload = ''

    request.write = (chunk) => {
      payload += chunk
    }

    request.end = () => {
      setTimeout(() => {
        handler(options, payload, request, callback)
      }, 0)
    }

    if (options.signal) {
      options.signal.addEventListener('abort', () => {
        const error = new Error('aborted')
        error.name = 'AbortError'
        error.code = 'ABORT_ERR'
        request.emit('error', error)
      })
    }

    return request
  }
}

function sendHttpsResponse(callback, response) {
  const stream = new EventEmitter()
  stream.statusCode = response.statusCode
  callback(stream)
  stream.emit('data', Buffer.from(response.body))
  stream.emit('end')
}

function setValidRecommendationMock(counter) {
  setHttpsMock((_options, _payload, _request, callback) => {
    if (counter) {
      counter.count += 1
    }
    sendHttpsResponse(callback, mockHttpsResponse(200, {
      output_text: JSON.stringify({
        recommendations: [
          {
            recipeId: 'recipe_egg',
            rank: 1,
            reason: 'Good match',
            alternativeSuggestions: [],
            confidence: 0.8,
            tags: []
          }
        ]
      })
    }))
  })
}

async function testMissingKey() {
  setEnv({ model: 'test-model' })
  global.__TEST_WX_CLOUD__ = makeCloud()
  const gateway = clearGateway()
  const result = await gateway.main(recommendEvent)
  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'AI_KEY_MISSING')
}

async function testInvalidAction() {
  setEnv({ key: 'test-key', model: 'test-model' })
  global.__TEST_WX_CLOUD__ = makeCloud()
  const gateway = clearGateway()
  const result = await gateway.main({ action: 'badAction' })
  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'INVALID_ACTION')
}

async function testInvalidInput() {
  setEnv({ key: 'test-key', model: 'test-model' })
  global.__TEST_WX_CLOUD__ = makeCloud()
  const gateway = clearGateway()
  const result = await gateway.main({ action: 'chat', messages: [{ role: 'user', content: '' }] })
  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'INVALID_INPUT')
}

async function testSchemaError() {
  setEnv({ key: 'test-key', model: 'test-model' })
  global.__TEST_WX_CLOUD__ = makeCloud()
  setHttpsMock((_options, _payload, _request, callback) => {
    sendHttpsResponse(callback, mockHttpsResponse(200, {
      output_text: JSON.stringify({ recommendations: [{ recipeId: 'x' }] })
    }))
  })
  const gateway = clearGateway()
  const result = await gateway.main(recommendEvent)
  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'AI_SCHEMA_INVALID')
}

async function testTimeout() {
  setEnv({ key: 'test-key', model: 'test-model', timeoutMs: '1' })
  let attempts = 0
  global.__TEST_WX_CLOUD__ = makeCloud()
  setHttpsMock(() => {
    attempts += 1
  })
  const gateway = clearGateway()
  const result = await gateway.main(recommendEvent)
  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'AI_TIMEOUT')
  assert.strictEqual(attempts, 3)
}

async function testRetryLimit() {
  setEnv({ key: 'test-key', model: 'test-model' })
  let attempts = 0
  global.__TEST_WX_CLOUD__ = makeCloud()
  setHttpsMock((_options, _payload, _request, callback) => {
    attempts += 1
    sendHttpsResponse(callback, mockHttpsResponse(500, {}))
  })
  const gateway = clearGateway()
  const result = await gateway.main(recommendEvent)
  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'AI_UNAVAILABLE')
  assert.strictEqual(attempts, 3)
}

async function testDailyLimit() {
  setEnv({ key: 'test-key', model: 'test-model', limit: '1' })
  global.__TEST_WX_CLOUD__ = makeCloud({ count: 1 })
  const gateway = clearGateway()
  const result = await gateway.main(recommendEvent)
  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'AI_RATE_LIMIT')
}

async function testConcurrentDailyLimit() {
  setEnv({ key: 'test-key', model: 'test-model', limit: '3' })
  const cloud = makeConcurrentCloud()
  global.__TEST_WX_CLOUD__ = cloud
  const counter = { count: 0 }
  setValidRecommendationMock(counter)
  const gateway = clearGateway()
  const results = await Promise.all(Array.from({ length: 20 }, () => gateway.main(recommendEvent)))
  const successCount = results.filter((item) => item.ok).length
  const limitedCount = results.filter((item) => item.error === 'AI_RATE_LIMIT').length

  assert.strictEqual(successCount, 3)
  assert.strictEqual(limitedCount, 17)
  assert.strictEqual(cloud.state.count, 3)
  assert.strictEqual(cloud.state.creates, 1)
  assert.strictEqual(counter.count, 3)
}

async function testRecognizeCloudFileImage() {
  setEnv({ key: 'test-key', model: 'test-model', visionModel: 'vision-model' })
  global.__TEST_WX_CLOUD__ = makeCloud()
  setHttpsMock((_options, payload, _request, callback) => {
    assert(payload.includes('data:image/png;base64'))
    sendHttpsResponse(callback, mockHttpsResponse(200, {
      output_text: JSON.stringify({
        ingredients: [
          {
            name: 'tomato',
            confidence: 0.9,
            aliases: []
          }
        ]
      })
    }))
  })
  const gateway = clearGateway()
  const result = await gateway.main({
    action: 'recognizeIngredients',
    imageFileId: 'cloud://env-id/path/image.png'
  })

  assert.strictEqual(result.ok, true)
  assert.strictEqual(result.data.ingredients[0].name, 'tomato')
}

async function testRejectTempImagePathBeforeLimit() {
  setEnv({ key: 'test-key', model: 'test-model' })
  const cloud = makeCloud({ missing: true })
  global.__TEST_WX_CLOUD__ = cloud
  const gateway = clearGateway()
  const result = await gateway.main({
    action: 'recognizeIngredients',
    imageUrl: 'wxfile://tmp_abc'
  })

  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'INVALID_INPUT')
  assert.strictEqual(cloud.state.count, 0)
}

async function assertInvalidImage(event, cloudOptions = {}) {
  setEnv({ key: 'test-key', model: 'test-model', visionModel: 'vision-model' })
  const cloud = makeCloud({ missing: true, ...cloudOptions })
  global.__TEST_WX_CLOUD__ = cloud
  const gateway = clearGateway()
  const result = await gateway.main({
    action: 'recognizeIngredients',
    ...event
  })

  assert.strictEqual(result.ok, false)
  assert.strictEqual(result.error, 'INVALID_INPUT')
  assert.strictEqual(cloud.state.count, 0)
}

async function testRejectRemoteImageInputs() {
  await assertInvalidImage({ imageUrl: 'https://example.com/image.png' })
  await assertInvalidImage({ imageUrl: 'http://127.0.0.1/image.png' })
  await assertInvalidImage({ imageUrl: 'data:image/png;base64,AAAA' })
  await assertInvalidImage({ imageBase64: pngBuffer().toString('base64') })
}

async function testRejectInvalidCloudImages() {
  await assertInvalidImage({ imageFileId: 'wxfile://tmp_abc' })
  await assertInvalidImage({ imageFileId: 'https://example.com/image.png' })
  await assertInvalidImage(
    { imageFileId: 'cloud://env-id/path/fake.png' },
    { fileContent: Buffer.from('not a real image') }
  )
  await assertInvalidImage(
    { imageFileId: 'cloud://env-id/path/large.png' },
    { fileContent: pngBuffer(16, 16, 4 * 1024 * 1024) }
  )
  await assertInvalidImage(
    { imageFileId: 'cloud://env-id/path/pixels.png' },
    { fileContent: pngBuffer(5000, 5000) }
  )
}

async function testFrontendMockMode() {
  global.wx = {}
  const { getAiRecommendations } = require('../miniprogram/services/ai.service.ts')
  const response = await getAiRecommendations({
    mode: 'mock',
    selectedIngredientIds: ['ing_egg'],
    selectedIngredients: [],
    candidates: [
      {
        recipeId: 'recipe_egg',
        name: 'Egg',
        description: 'Egg dish',
        tags: [],
        timeMinutes: 10,
        difficulty: 'easy',
        matchScore: 80,
        matchRate: 90,
        matchedIngredientIds: ['ing_egg'],
        matchedIngredientNames: ['Egg'],
        missingRequiredIngredientIds: [],
        missingRequiredIngredientNames: [],
        missingSeasoningIds: [],
        missingSeasoningNames: []
      }
    ]
  })

  assert.strictEqual(response.ok, true)
  assert.strictEqual(response.message, 'mock ai recommendations')
  assert.strictEqual(response.data[0].recipeId, 'recipe_egg')
  assert(Array.isArray(response.data[0].alternativeSuggestions))
}

async function testFrontendNonFallback() {
  global.wx = {
    cloud: {
      async callFunction() {
        return {
          result: {
            ok: false,
            error: 'INVALID_INPUT',
            message: 'bad input'
          }
        }
      }
    },
    getStorageSync() {
      return ''
    }
  }

  const { getAiRecommendations } = require('../miniprogram/services/ai.service.ts')
  const response = await getAiRecommendations({
    selectedIngredientIds: ['ing_egg'],
    selectedIngredients: [],
    candidates: [
      {
        recipeId: 'recipe_egg',
        name: 'Egg',
        description: 'Egg dish',
        tags: [],
        timeMinutes: 10,
        difficulty: 'easy',
        matchScore: 80,
        matchRate: 90,
        matchedIngredientIds: ['ing_egg'],
        matchedIngredientNames: ['Egg'],
        missingRequiredIngredientIds: [],
        missingRequiredIngredientNames: [],
        missingSeasoningIds: [],
        missingSeasoningNames: []
      }
    ]
  })

  assert.strictEqual(response.ok, false)
  assert.strictEqual(response.error, 'INVALID_INPUT')
}

async function testFrontendRecommendationTimeoutFallback() {
  global.wx = {
    cloud: {
      async callFunction() {
        return new Promise(() => {})
      }
    },
    getStorageSync() {
      return ''
    }
  }

  const { getAiRecommendations, mergeAiRecommendations } = require('../miniprogram/services/ai.service.ts')
  const aiResponse = await getAiRecommendations({
    timeoutMs: 1,
    selectedIngredientIds: ['ing_egg'],
    selectedIngredients: [],
    candidates: [
      {
        recipeId: 'recipe_egg',
        name: 'Egg',
        description: 'Egg dish',
        tags: [],
        timeMinutes: 10,
        difficulty: 'easy',
        matchScore: 80,
        matchRate: 90,
        matchedIngredientIds: ['ing_egg'],
        matchedIngredientNames: ['Egg'],
        missingRequiredIngredientIds: [],
        missingRequiredIngredientNames: [],
        missingSeasoningIds: [],
        missingSeasoningNames: []
      }
    ]
  })
  const merged = mergeAiRecommendations([
    {
      recipe: {
        id: 'recipe_egg',
        name: 'Egg',
        description: 'Egg dish',
        image: '',
        category: 'quick',
        tags: [],
        difficulty: 'easy',
        timeMinutes: 10,
        cookTime: 10,
        servings: 1,
        score: 4.8,
        rating: 4.8,
        cookedCount: 1,
        mainIngredientIds: ['ing_egg'],
        requiredIngredientIds: ['ing_egg'],
        optionalIngredientIds: [],
        seasoningIds: [],
        ingredientIds: ['ing_egg'],
        allergenTags: [],
        requiredTools: [],
        ingredients: [],
        steps: []
      },
      matchScore: 80,
      matchRate: 90,
      matchedIngredientIds: ['ing_egg'],
      missingRequiredIngredientIds: [],
      missingSeasoningIds: [],
      reason: 'local reason',
      source: 'rule'
    }
  ], aiResponse)

  assert.strictEqual(aiResponse.ok, false)
  assert.strictEqual(aiResponse.error, 'AI_TIMEOUT')
  assert.strictEqual(merged[0].source, 'fallback')
}

async function testRecipeServiceLocalFallbackAndCandidateLimit() {
  let candidateCount = 0

  global.wx = {
    cloud: {
      async callFunction(options) {
        candidateCount = options.data.candidates.length
        return {
          result: {
            ok: false,
            error: 'AI_UNAVAILABLE',
            message: 'ai unavailable'
          }
        }
      }
    },
    getStorageSync() {
      return ''
    }
  }

  const { getRecommendedRecipes } = require('../miniprogram/services/recipe.service.ts')
  const response = await getRecommendedRecipes([])

  assert.strictEqual(candidateCount, 20)
  assert.strictEqual(response.length, 20)
  assert(response.every((item) => item.source === 'fallback'))
  assert(response.every((item) => Array.isArray(item.alternativeSuggestions) && item.alternativeSuggestions.length > 0))
}

async function run() {
  await testMissingKey()
  await testInvalidAction()
  await testInvalidInput()
  await testSchemaError()
  await testTimeout()
  await testRetryLimit()
  await testDailyLimit()
  await testConcurrentDailyLimit()
  await testRecognizeCloudFileImage()
  await testRejectTempImagePathBeforeLimit()
  await testRejectRemoteImageInputs()
  await testRejectInvalidCloudImages()
  await testFrontendMockMode()
  await testFrontendNonFallback()
  await testFrontendRecommendationTimeoutFallback()
  await testRecipeServiceLocalFallbackAndCandidateLimit()
  console.log('AI 网关测试通过：缺 Key、非法 action、非法输入、Schema 错误、超时、重试上限、每日限流、服务层本地降级。')
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
