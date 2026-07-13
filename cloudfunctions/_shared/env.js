function numberFromEnv(name, fallback, min, max) {
  const raw = process.env[name]
  const value = Number(raw)

  if (!Number.isFinite(value)) {
    return fallback
  }

  return Math.max(min, Math.min(max, value))
}

function getConfig() {
  return {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || '',
    visionModel: process.env.OPENAI_VISION_MODEL || process.env.OPENAI_MODEL || '',
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL || '',
    timeoutMs: numberFromEnv('AI_REQUEST_TIMEOUT_MS', 12000, 1000, 30000),
    dailyUserLimit: numberFromEnv('AI_DAILY_USER_LIMIT', 50, 1, 500),
    limitTimezone: process.env.AI_LIMIT_TIMEZONE || 'Asia/Shanghai',
    maxOutputTokens: numberFromEnv('AI_MAX_OUTPUT_TOKENS', 1000, 100, 4000)
  }
}

function assertOpenAIConfig(config) {
  if (!config.apiKey) {
    return 'AI_KEY_MISSING'
  }

  if (!config.model) {
    return 'AI_MODEL_MISSING'
  }

  return ''
}

module.exports = {
  getConfig,
  assertOpenAIConfig
}
