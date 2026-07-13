const ERROR_MESSAGES = {
  INVALID_ACTION: 'Unsupported AI gateway action.',
  INVALID_INPUT: 'Request input is invalid.',
  AUTH_REQUIRED: 'Cloud user identity is required.',
  AI_KEY_MISSING: 'OpenAI API key is not configured.',
  AI_MODEL_MISSING: 'OpenAI model is not configured.',
  AI_RATE_LIMIT: 'Daily AI request limit reached.',
  AI_UNAVAILABLE: 'AI service is unavailable.',
  AI_TIMEOUT: 'AI request timed out.',
  AI_UPSTREAM_ERROR: 'AI service request failed.',
  AI_BAD_RESPONSE: 'AI response is invalid.',
  AI_SCHEMA_INVALID: 'AI response schema validation failed.',
  RECIPE_VALIDATION_FAILED: 'Generated recipe did not pass business validation.',
  RECIPE_SAVE_FAILED: 'Generated recipe could not be saved.',
  INTERNAL_ERROR: 'AI gateway internal error.'
}

function publicMessage(code) {
  return ERROR_MESSAGES[code] || ERROR_MESSAGES.INTERNAL_ERROR
}

function fromOpenAIStatus(statusCode) {
  if (statusCode === 401 || statusCode === 403) {
    return 'AI_KEY_MISSING'
  }

  if (statusCode === 429) {
    return 'AI_UNAVAILABLE'
  }

  if (statusCode === 408 || statusCode === 504) {
    return 'AI_TIMEOUT'
  }

  if (statusCode >= 500 && statusCode <= 599) {
    return 'AI_UNAVAILABLE'
  }

  return 'AI_UPSTREAM_ERROR'
}

module.exports = {
  publicMessage,
  fromOpenAIStatus
}
