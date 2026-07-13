const https = require('https')
const { fromOpenAIStatus } = require('./errors')

const RESPONSES_PATH = '/v1/responses'

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function postJson(path, body, config) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs)
  const payload = JSON.stringify(body)

  try {
    return await new Promise((resolve, reject) => {
      const request = https.request({
        hostname: 'api.openai.com',
        path,
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        }
      }, (response) => {
        const chunks = []

        response.on('data', (chunk) => chunks.push(chunk))
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')

          if (response.statusCode < 200 || response.statusCode >= 300) {
            const error = new Error(fromOpenAIStatus(response.statusCode))
            error.statusCode = response.statusCode
            reject(error)
            return
          }

          try {
            resolve(JSON.parse(text))
          } catch (_error) {
            const error = new Error('AI_BAD_RESPONSE')
            error.statusCode = response.statusCode
            reject(error)
          }
        })
      })

      request.on('error', reject)
      request.write(payload)
      request.end()
    })
  } catch (error) {
    if (error && (error.name === 'AbortError' || error.code === 'ABORT_ERR')) {
      throw new Error('AI_TIMEOUT')
    }

    if (error && error.statusCode) {
      throw error
    }

    const wrapped = new Error('AI_UNAVAILABLE')
    wrapped.cause = error
    throw wrapped
  } finally {
    clearTimeout(timeout)
  }
}

function extractOutputText(response) {
  if (response.status === 'incomplete' || response.incomplete_details) {
    throw new Error('AI_BAD_RESPONSE')
  }

  if (typeof response.output_text === 'string') {
    return response.output_text
  }

  const output = Array.isArray(response.output) ? response.output : []
  for (const item of output) {
    if (item.type === 'refusal' || item.refusal) {
      throw new Error('AI_BAD_RESPONSE')
    }

    const content = Array.isArray(item.content) ? item.content : []
    for (const part of content) {
      if (part.type === 'refusal' || part.refusal) {
        throw new Error('AI_BAD_RESPONSE')
      }

      if (typeof part.text === 'string') {
        return part.text
      }
    }
  }

  return ''
}

async function createJsonResponse(params) {
  const body = {
    model: params.model,
    input: params.input,
    store: false,
    max_output_tokens: params.config.maxOutputTokens,
    text: {
      format: {
        type: 'json_schema',
        name: params.schemaName,
        schema: params.schema,
        strict: true
      }
    }
  }

  const maxRetries = 2
  const maxAttempts = maxRetries + 1
  let lastError = null
  let retryCount = 0

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await postJson(RESPONSES_PATH, body, params.config)
      const text = extractOutputText(response)

      if (!text) {
        throw new Error('AI_BAD_RESPONSE')
      }

      return {
        data: JSON.parse(text),
        retryCount
      }
    } catch (error) {
      lastError = error
      const code = error && error.message ? error.message : 'AI_UPSTREAM_ERROR'
      const retryable = code === 'AI_TIMEOUT'
        || code === 'AI_UNAVAILABLE'
        || error.statusCode === 429
        || (error.statusCode >= 500 && error.statusCode <= 599)

      if (!retryable || attempt === maxAttempts) {
        error.retryCount = retryCount
        throw error
      }

      retryCount += 1
      await sleep(250 * attempt)
    }
  }

  throw lastError || new Error('AI_UPSTREAM_ERROR')
}

module.exports = {
  createJsonResponse
}
