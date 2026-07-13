const { getConfig, assertOpenAIConfig } = require('./_shared/env')
const { publicMessage } = require('./_shared/errors')
const { ok, fail } = require('./_shared/response')
const { checkUserLimit } = require('./_shared/rate-limit')
const { createJsonResponse } = require('./_shared/openai')
const { prepareRecognizeImage } = require('./_shared/media')
const { validateGeneratedRecipeBusiness } = require('./_shared/generated-recipe')
const logger = require('./_shared/logger')
const {
  validateRecognizeInput,
  validateRecommendInput,
  validateGenerateInput,
  validateChatInput,
  validateOutput,
  outputJsonSchemas
} = require('./_shared/schema')

let cloudSdk = null

function getCloud() {
  if (cloudSdk) {
    return cloudSdk
  }

  try {
    cloudSdk = require('wx-server-sdk')
    cloudSdk.init({
      env: cloudSdk.DYNAMIC_CURRENT_ENV
    })
    return cloudSdk
  } catch (_error) {
    if (process.env.NODE_ENV === 'test') {
      return global.__TEST_WX_CLOUD__
    }

    return null
  }
}

const ACTIONS = new Set([
  'recognizeIngredients',
  'recommendRecipes',
  'generateRecipe',
  'chat'
])

function requestId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function getOpenId(cloud) {
  const context = cloud && typeof cloud.getWXContext === 'function'
    ? cloud.getWXContext()
    : null

  return context && context.OPENID ? context.OPENID : ''
}

function validateInput(action, event) {
  if (action === 'recognizeIngredients') {
    return validateRecognizeInput(event)
  }

  if (action === 'recommendRecipes') {
    return validateRecommendInput(event)
  }

  if (action === 'generateRecipe') {
    return validateGenerateInput(event)
  }

  if (action === 'chat') {
    return validateChatInput(event)
  }

  return false
}

function buildPrompt(action, event, preparedImageDataUrl) {
  if (action === 'recommendRecipes') {
    return [
      {
        role: 'system',
        content: 'You are a cooking recommendation ranker. Only rerank the provided candidate recipe IDs. Do not invent recipe IDs or request full recipes. Return concise Chinese reasons and practical alternative ingredient suggestions.'
      },
      {
        role: 'user',
        content: JSON.stringify({
          selectedIngredientIds: event.selectedIngredientIds || [],
          selectedIngredients: event.selectedIngredients || [],
          candidates: event.candidates || [],
          preference: event.preference || {}
        })
      }
    ]
  }

  if (action === 'recognizeIngredients') {
    const content = [
      {
        type: 'input_text',
        text: JSON.stringify({
          text: event.text || ''
        })
      }
    ]

    if (preparedImageDataUrl) {
      content.push({
        type: 'input_image',
        image_url: preparedImageDataUrl
      })
    }

    return [
      {
        role: 'system',
        content: 'Extract food ingredients from the user input. Return normalized ingredient names and confidence scores.'
      },
      {
        role: 'user',
        content
      }
    ]
  }

  if (action === 'generateRecipe') {
    return [
      {
        role: 'system',
        content: [
          '你是一名严谨的家庭烹饪菜谱生成器。',
          '只能使用 ingredientCatalog 中存在的食材 ID，不得编造 ID。',
          '关键食材只能从 availableIngredientIds 中选择；调味料也必须来自 ingredientCatalog。',
          '严格遵守过敏、忌口、最大时间、最大难度、人数和可用厨具限制。',
          '每个步骤必须列出实际用到的 ingredientIds，且这些食材必须已出现在食材或调味料清单中。',
          '每一步都要提供明确火候、计时秒数和非空烹饪提示。',
          'requiredTools 只能取自 availableTools。',
          '不得包含油锅加水、带压开盖、生食禽畜肉、金属容器进微波炉等危险操作。',
          'allergenTags 必须完整反映所有食材的过敏原。',
          '替代食材同样必须来自 ingredientCatalog，且不能违反过敏和忌口限制。'
        ].join(' ')
      },
      {
        role: 'user',
        content: JSON.stringify({
          availableIngredientIds: event.availableIngredientIds || [],
          tastePreferences: event.tastePreferences || [],
          dislikedIngredientIds: event.dislikedIngredientIds || [],
          dislikedIngredients: event.dislikedIngredients || [],
          allergenTags: event.allergenTags || [],
          maxTimeMinutes: event.maxTimeMinutes,
          maxDifficulty: event.maxDifficulty,
          servings: event.servings,
          availableTools: event.availableTools || [],
          ingredientCatalog: event.ingredientCatalog || []
        })
      }
    ]
  }

  return [
    {
      role: 'system',
      content: 'You are a concise cooking assistant. Avoid medical claims and unsafe food advice.'
    },
    ...event.messages.map((message) => ({
      role: message.role,
      content: message.content
    }))
  ]
}

async function saveGeneratedRecipe(cloud, openid, recipe, event, requestId) {
  const db = cloud.database()
  const now = typeof db.serverDate === 'function' ? db.serverDate() : new Date()
  const result = await db.collection('generated_recipes').add({
    data: {
      ...recipe,
      source: 'ai',
      status: 'generated',
      ownerOpenId: openid,
      requestId,
      constraints: {
        availableIngredientIds: event.availableIngredientIds,
        tastePreferences: event.tastePreferences || [],
        dislikedIngredientIds: event.dislikedIngredientIds || [],
        dislikedIngredients: event.dislikedIngredients || [],
        allergenTags: event.allergenTags || [],
        maxTimeMinutes: event.maxTimeMinutes,
        maxDifficulty: event.maxDifficulty,
        servings: event.servings,
        availableTools: event.availableTools
      },
      validation: {
        passed: true,
        checkedAt: now
      },
      createdAt: now,
      updatedAt: now
    }
  })

  return result && (result._id || result.id) ? (result._id || result.id) : requestId
}

exports.main = async (event) => {
  const startedAt = Date.now()
  const cloud = getCloud()
  const openid = getOpenId(cloud)
  const meta = {
    requestId: requestId(),
    action: event && event.action,
    retryCount: 0
  }

  try {
    const action = event && event.action

    if (!ACTIONS.has(action)) {
      meta.errorCode = 'INVALID_ACTION'
      meta.durationMs = Date.now() - startedAt
      return fail('INVALID_ACTION', publicMessage('INVALID_ACTION'), meta)
    }

    if (!validateInput(action, event || {})) {
      meta.errorCode = 'INVALID_INPUT'
      meta.durationMs = Date.now() - startedAt
      logger.warn('aiGateway invalid input', meta)
      return fail('INVALID_INPUT', publicMessage('INVALID_INPUT'), meta)
    }

    if (!cloud || !openid) {
      meta.errorCode = 'AUTH_REQUIRED'
      meta.durationMs = Date.now() - startedAt
      return fail('AUTH_REQUIRED', publicMessage('AUTH_REQUIRED'), meta)
    }

    const config = getConfig()
    const configError = assertOpenAIConfig(config)

    if (configError) {
      meta.errorCode = configError
      meta.durationMs = Date.now() - startedAt
      return fail(configError, publicMessage(configError), meta)
    }

    let preparedImageDataUrl = ''
    if (action === 'recognizeIngredients') {
      try {
        preparedImageDataUrl = await prepareRecognizeImage(cloud, event)
      } catch (_error) {
        meta.errorCode = 'INVALID_INPUT'
        meta.durationMs = Date.now() - startedAt
        logger.warn('aiGateway invalid media input', meta)
        return fail('INVALID_INPUT', publicMessage('INVALID_INPUT'), meta)
      }
    }

    if (!await checkUserLimit(cloud, openid, config.dailyUserLimit, config.limitTimezone)) {
      meta.errorCode = 'AI_RATE_LIMIT'
      meta.durationMs = Date.now() - startedAt
      return fail('AI_RATE_LIMIT', publicMessage('AI_RATE_LIMIT'), meta)
    }

    const requestConfig = action === 'generateRecipe'
      ? { ...config, maxOutputTokens: Math.max(config.maxOutputTokens, 3000) }
      : config
    const result = await createJsonResponse({
      config: requestConfig,
      model: action === 'recognizeIngredients' && event.imageFileId ? config.visionModel : config.model,
      schemaName: action,
      schema: outputJsonSchemas[action],
      input: buildPrompt(action, event, preparedImageDataUrl)
    })
    const data = result.data
    meta.retryCount = result.retryCount || 0

    if (!validateOutput(action, data)) {
      meta.errorCode = 'AI_SCHEMA_INVALID'
      meta.durationMs = Date.now() - startedAt
      logger.warn('aiGateway schema validation failed', meta)
      return fail('AI_SCHEMA_INVALID', publicMessage('AI_SCHEMA_INVALID'), meta)
    }

    if (action === 'generateRecipe') {
      const recipe = {
        ...data.recipe,
        source: 'ai'
      }
      const validationIssues = validateGeneratedRecipeBusiness(recipe, event)

      if (validationIssues.length > 0) {
        meta.errorCode = 'RECIPE_VALIDATION_FAILED'
        meta.durationMs = Date.now() - startedAt
        logger.warn('aiGateway generated recipe validation failed', {
          ...meta,
          validationIssueCodes: validationIssues.map((item) => item.code)
        })
        return fail(
          'RECIPE_VALIDATION_FAILED',
          publicMessage('RECIPE_VALIDATION_FAILED'),
          meta,
          { validationIssues }
        )
      }

      try {
        const generatedRecipeId = await saveGeneratedRecipe(cloud, openid, recipe, event, meta.requestId)
        meta.durationMs = Date.now() - startedAt
        logger.info('aiGateway generated recipe saved', {
          ...meta,
          generatedRecipeId,
          collection: 'generated_recipes'
        })
        return ok({
          generatedRecipeId,
          recipe
        }, meta)
      } catch (_error) {
        meta.errorCode = 'RECIPE_SAVE_FAILED'
        meta.durationMs = Date.now() - startedAt
        logger.warn('aiGateway generated recipe save failed', meta)
        return fail('RECIPE_SAVE_FAILED', publicMessage('RECIPE_SAVE_FAILED'), meta)
      }
    }

    meta.durationMs = Date.now() - startedAt
    logger.info('aiGateway request completed', meta)
    return ok(data, meta)
  } catch (error) {
    const code = error && error.message && /^[A-Z0-9_]+$/.test(error.message)
      ? error.message
      : 'INTERNAL_ERROR'

    meta.durationMs = Date.now() - startedAt
    meta.errorCode = code
    meta.retryCount = error && typeof error.retryCount === 'number' ? error.retryCount : meta.retryCount
    logger.warn('aiGateway request failed', {
      ...meta
    })

    return fail(code, publicMessage(code), meta)
  }
}
