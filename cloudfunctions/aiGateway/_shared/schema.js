function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isString(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength
}

function isOptionalString(value, maxLength) {
  return value === undefined || value === '' || isString(value, maxLength)
}

function isStringArray(value, maxItems, maxLength) {
  return Array.isArray(value)
    && value.length <= maxItems
    && value.every((item) => isString(item, maxLength))
}

function isNumber(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function validateRecognizeInput(event) {
  const textValid = event.text === undefined || isString(event.text, 1000)
  const imageFileIdValid = event.imageFileId === undefined || isString(event.imageFileId, 1000)

  return textValid
    && imageFileIdValid
    && event.imageUrl === undefined
    && event.imageBase64 === undefined
    && event.mimeType === undefined
    && Boolean(event.text || event.imageFileId)
}

function validateRecommendInput(event) {
  return isStringArray(event.selectedIngredientIds || [], 80, 80)
    && Array.isArray(event.selectedIngredients || [])
    && (event.selectedIngredients || []).length <= 80
    && Array.isArray(event.candidates)
    && event.candidates.length > 0
    && event.candidates.length <= 20
    && event.candidates.every((item) => (
      isObject(item)
      && isString(item.recipeId, 120)
      && isString(item.name, 120)
      && isOptionalString(item.description, 500)
      && isStringArray(item.tags || [], 20, 60)
      && isNumber(Number(item.matchScore || 0), 0, 100)
      && isNumber(Number(item.matchRate || 0), 0, 100)
      && isStringArray(item.matchedIngredientIds || [], 80, 80)
      && isStringArray(item.matchedIngredientNames || [], 80, 120)
      && isStringArray(item.missingRequiredIngredientIds || [], 80, 80)
      && isStringArray(item.missingRequiredIngredientNames || [], 80, 120)
      && isStringArray(item.missingSeasoningIds || [], 80, 80)
      && isStringArray(item.missingSeasoningNames || [], 80, 120)
    ))
}

function validateGenerateInput(event) {
  return isStringArray(event.availableIngredientIds, 80, 80)
    && event.availableIngredientIds.length > 0
    && isStringArray(event.tastePreferences || [], 12, 40)
    && isStringArray(event.dislikedIngredientIds || [], 80, 80)
    && isStringArray(event.dislikedIngredients || [], 20, 80)
    && isStringArray(event.allergenTags || [], 20, 40)
    && Number.isInteger(event.maxTimeMinutes)
    && isNumber(event.maxTimeMinutes, 5, 240)
    && ['easy', 'medium', 'hard'].includes(event.maxDifficulty)
    && Number.isInteger(event.servings)
    && isNumber(event.servings, 1, 20)
    && isStringArray(event.availableTools, 30, 80)
    && event.availableTools.length > 0
    && Array.isArray(event.ingredientCatalog)
    && event.ingredientCatalog.length > 0
    && event.ingredientCatalog.length <= 200
    && event.ingredientCatalog.every((item) => (
      isObject(item)
      && isString(item.id, 80)
      && isString(item.name, 80)
      && isStringArray(item.aliases || [], 10, 80)
      && typeof item.isSeasoning === 'boolean'
      && isStringArray(item.allergenTags || [], 20, 40)
    ))
}

function validateChatInput(event) {
  return Array.isArray(event.messages)
    && event.messages.length > 0
    && event.messages.length <= 20
    && event.messages.every((item) => (
      isObject(item)
      && ['system', 'user', 'assistant'].includes(item.role)
      && isString(item.content, 2000)
    ))
}

function validateAiRecommendation(value) {
  return isObject(value)
    && isString(value.recipeId, 120)
    && Number.isInteger(value.rank)
    && value.rank >= 1
    && isString(value.reason, 240)
    && isStringArray(value.alternativeSuggestions, 5, 160)
    && isNumber(value.confidence, 0, 1)
}

function validateRecognizedIngredient(value) {
  return isObject(value)
    && isString(value.name, 80)
    && isOptionalString(value.ingredientId, 120)
    && isNumber(value.confidence, 0, 1)
    && isStringArray(value.aliases || [], 10, 80)
}

function validateGeneratedRecipe(value) {
  const validateIngredient = (item) => isObject(item)
    && isString(item.ingredientId, 80)
    && isString(item.name, 80)
    && isString(item.amount, 80)
  const validateStep = (item) => isObject(item)
    && Number.isInteger(item.order)
    && item.order >= 1
    && isString(item.text, 600)
    && isStringArray(item.ingredientIds, 30, 80)
    && ['none', 'low', 'medium', 'high'].includes(item.heat)
    && Number.isInteger(item.timerSeconds)
    && isNumber(item.timerSeconds, 0, 14400)
    && isString(item.tips, 240)
  const validateSubstitution = (item) => isObject(item)
    && isString(item.ingredientId, 80)
    && isString(item.ingredientName, 80)
    && isString(item.substituteIngredientId, 80)
    && isString(item.substituteName, 80)
    && isString(item.note, 240)

  return isObject(value)
    && isString(value.title, 120)
    && isString(value.description, 500)
    && Number.isInteger(value.timeMinutes)
    && isNumber(value.timeMinutes, 1, 240)
    && ['easy', 'medium', 'hard'].includes(value.difficulty)
    && Number.isInteger(value.servings)
    && isNumber(value.servings, 1, 20)
    && Array.isArray(value.ingredients)
    && value.ingredients.length > 0
    && value.ingredients.length <= 50
    && value.ingredients.every(validateIngredient)
    && Array.isArray(value.seasonings)
    && value.seasonings.length > 0
    && value.seasonings.length <= 30
    && value.seasonings.every(validateIngredient)
    && Array.isArray(value.steps)
    && value.steps.length > 0
    && value.steps.length <= 30
    && value.steps.every(validateStep)
    && isStringArray(value.requiredTools, 30, 80)
    && value.requiredTools.length > 0
    && isStringArray(value.allergenTags || [], 20, 40)
    && Array.isArray(value.substitutions)
    && value.substitutions.length > 0
    && value.substitutions.length <= 20
    && value.substitutions.every(validateSubstitution)
    && isStringArray(value.cookingTips, 12, 240)
    && value.cookingTips.length > 0
}

function validateChatOutput(value) {
  return isObject(value) && isString(value.reply, 2000)
}

function validateOutput(action, value) {
  if (action === 'recommendRecipes') {
    return Array.isArray(value.recommendations)
      && value.recommendations.length > 0
      && value.recommendations.length <= 20
      && value.recommendations.every(validateAiRecommendation)
  }

  if (action === 'recognizeIngredients') {
    return Array.isArray(value.ingredients)
      && value.ingredients.length <= 50
      && value.ingredients.every(validateRecognizedIngredient)
  }

  if (action === 'generateRecipe') {
    return validateGeneratedRecipe(value.recipe)
  }

  if (action === 'chat') {
    return validateChatOutput(value)
  }

  return false
}

const outputJsonSchemas = {
  recommendRecipes: {
    type: 'object',
    additionalProperties: false,
    properties: {
      recommendations: {
        type: 'array',
        minItems: 1,
        maxItems: 20,
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            recipeId: { type: 'string' },
            rank: { type: 'integer', minimum: 1 },
            reason: { type: 'string', maxLength: 240 },
            alternativeSuggestions: {
              type: 'array',
              maxItems: 5,
              items: { type: 'string', maxLength: 160 }
            },
            confidence: { type: 'number', minimum: 0, maximum: 1 },
            tags: { type: 'array', items: { type: 'string' } }
          },
          required: ['recipeId', 'rank', 'reason', 'alternativeSuggestions', 'confidence', 'tags']
        }
      }
    },
    required: ['recommendations']
  },
  recognizeIngredients: {
    type: 'object',
    additionalProperties: false,
    properties: {
      ingredients: {
        type: 'array',
        maxItems: 50,
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string' },
            ingredientId: { type: 'string' },
            confidence: { type: 'number', minimum: 0, maximum: 1 },
            aliases: { type: 'array', items: { type: 'string' } }
          },
          required: ['name', 'confidence', 'aliases']
        }
      }
    },
    required: ['ingredients']
  },
  generateRecipe: {
    type: 'object',
    additionalProperties: false,
    properties: {
      recipe: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string', maxLength: 120 },
          description: { type: 'string', maxLength: 500 },
          timeMinutes: { type: 'integer', minimum: 1, maximum: 240 },
          difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
          servings: { type: 'integer', minimum: 1, maximum: 20 },
          ingredients: {
            type: 'array',
            minItems: 1,
            maxItems: 50,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                ingredientId: { type: 'string', maxLength: 80 },
                name: { type: 'string', maxLength: 80 },
                amount: { type: 'string', maxLength: 80 }
              },
              required: ['ingredientId', 'name', 'amount']
            }
          },
          seasonings: {
            type: 'array',
            minItems: 1,
            maxItems: 30,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                ingredientId: { type: 'string', maxLength: 80 },
                name: { type: 'string', maxLength: 80 },
                amount: { type: 'string', maxLength: 80 }
              },
              required: ['ingredientId', 'name', 'amount']
            }
          },
          steps: {
            type: 'array',
            minItems: 1,
            maxItems: 30,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                order: { type: 'integer', minimum: 1 },
                text: { type: 'string', maxLength: 600 },
                ingredientIds: {
                  type: 'array',
                  maxItems: 30,
                  items: { type: 'string', maxLength: 80 }
                },
                heat: { type: 'string', enum: ['none', 'low', 'medium', 'high'] },
                timerSeconds: { type: 'integer', minimum: 0, maximum: 14400 },
                tips: { type: 'string', maxLength: 240 }
              },
              required: ['order', 'text', 'ingredientIds', 'heat', 'timerSeconds', 'tips']
            }
          },
          requiredTools: {
            type: 'array',
            minItems: 1,
            maxItems: 30,
            items: { type: 'string', maxLength: 80 }
          },
          allergenTags: {
            type: 'array',
            maxItems: 20,
            items: { type: 'string', maxLength: 40 }
          },
          substitutions: {
            type: 'array',
            minItems: 1,
            maxItems: 20,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                ingredientId: { type: 'string', maxLength: 80 },
                ingredientName: { type: 'string', maxLength: 80 },
                substituteIngredientId: { type: 'string', maxLength: 80 },
                substituteName: { type: 'string', maxLength: 80 },
                note: { type: 'string', maxLength: 240 }
              },
              required: ['ingredientId', 'ingredientName', 'substituteIngredientId', 'substituteName', 'note']
            }
          },
          cookingTips: {
            type: 'array',
            minItems: 1,
            maxItems: 12,
            items: { type: 'string', maxLength: 240 }
          }
        },
        required: [
          'title',
          'description',
          'timeMinutes',
          'difficulty',
          'servings',
          'ingredients',
          'seasonings',
          'steps',
          'requiredTools',
          'allergenTags',
          'substitutions',
          'cookingTips'
        ]
      }
    },
    required: ['recipe']
  },
  chat: {
    type: 'object',
    additionalProperties: false,
    properties: {
      reply: { type: 'string' }
    },
    required: ['reply']
  }
}

module.exports = {
  validateRecognizeInput,
  validateRecommendInput,
  validateGenerateInput,
  validateChatInput,
  validateOutput,
  outputJsonSchemas
}
