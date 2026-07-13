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

const root = path.resolve(__dirname, '..')
const errors = []

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8')
}

function exists(relativePath) {
  return fs.existsSync(path.join(root, relativePath))
}

function fail(message) {
  errors.push(message)
}

function assertContains(file, pattern, label) {
  const content = read(file)
  const matched = pattern instanceof RegExp
    ? pattern.test(content)
    : content.includes(pattern)

  if (!matched) {
    fail(`${file} 缺少：${label}`)
  }
}

function assertFile(file) {
  if (!exists(file)) {
    fail(`文件不存在：${file}`)
  }
}

function validateAppPages() {
  const appJson = JSON.parse(read('miniprogram/app.json'))
  const requiredPages = [
    'pages/index/index',
    'pages/ingredients/index',
    'pages/fridge-scan/index',
    'pages/generated-recipe/index',
    'pages/ai-chat/index',
    'pages/recipe-list/index',
    'pages/recipe-detail/index',
    'pages/ranking/index',
    'pages/favorites/index',
    'pages/profile/index'
  ]

  for (const page of requiredPages) {
    if (!appJson.pages.includes(page)) {
      fail(`app.json 未注册页面：${page}`)
    }

    for (const extension of ['ts', 'wxml', 'wxss', 'json']) {
      assertFile(`miniprogram/${page}.${extension}`)
    }
  }
}

function validatePageComponents() {
  const componentPattern = /"([^"]+)":\s*"\/components\/([^"]+)\/index"/g
  const pageJsonFiles = [
    'miniprogram/pages/index/index.json',
    'miniprogram/pages/ingredients/index.json',
    'miniprogram/pages/recipe-list/index.json',
    'miniprogram/pages/recipe-detail/index.json',
    'miniprogram/pages/ranking/index.json',
    'miniprogram/pages/favorites/index.json',
    'miniprogram/pages/profile/index.json',
    'miniprogram/pages/generated-recipe/index.json',
    'miniprogram/pages/ai-chat/index.json'
  ]

  for (const file of pageJsonFiles) {
    const content = read(file)
    let match = componentPattern.exec(content)
    while (match) {
      const componentDir = match[2]
      for (const extension of ['ts', 'wxml', 'wxss', 'json']) {
        assertFile(`miniprogram/components/${componentDir}/index.${extension}`)
      }
      match = componentPattern.exec(content)
    }
    componentPattern.lastIndex = 0
  }
}

function validateAiStates() {
  const checks = [
    {
      name: 'AI 推荐',
      files: ['miniprogram/pages/recipe-list/index.ts', 'miniprogram/pages/recipe-list/index.wxml'],
      required: [
        ['loading', /loading/],
        ['success', /recipes/],
        ['empty', /noSelected|noRecommendation|empty-state/],
        ['failure', /errorMessage|error-state/],
        ['retry', /onRetry|重试/],
        ['fallback', /fallback|基础推荐/]
      ]
    },
    {
      name: '图片识别',
      files: ['miniprogram/pages/fridge-scan/index.ts', 'miniprogram/pages/fridge-scan/index.wxml'],
      required: [
        ['initial', /step:\s*'empty'|empty-result/],
        ['loading', /busy|uploading|recognizing/],
        ['success', /step:\s*'ready'|识别结果/],
        ['empty', /emptyMessage|还没有识别结果/],
        ['failure', /errorMessage|处理失败/],
        ['retry', /onRetryRecognize|重试识别/],
        ['fallback', /fallbackMessage|手动选择食材/]
      ]
    },
    {
      name: 'AI 生成菜谱',
      files: ['miniprogram/pages/generated-recipe/index.ts', 'miniprogram/pages/generated-recipe/index.wxml'],
      required: [
        ['initial', /state:\s*'form'|state === 'form'/],
        ['loading', /generating|正在生成/],
        ['success', /state:\s*'result'|state === 'result'/],
        ['empty', /还没有食材|selectedCount/],
        ['failure', /state:\s*'error'|AI 生成失败/],
        ['retry', /onRetry|重新生成/],
        ['fallback', /goToBasicRecommendations|基础推荐/]
      ]
    },
    {
      name: 'AI 对话',
      files: ['miniprogram/pages/ai-chat/index.ts', 'miniprogram/pages/ai-chat/index.wxml'],
      required: [
        ['initial', /welcome|quickQuestions/],
        ['loading', /loading|generating|正在生成/],
        ['success', /assistant|messages/],
        ['empty', /inputValue|placeholder/],
        ['failure', /hasAiError|type:\s*'error'|errorMessage/],
        ['retry', /onRegenerateTap|重新生成/],
        ['fallback', /onFallbackTap|本地推荐/]
      ]
    }
  ]

  for (const check of checks) {
    const content = check.files.map(read).join('\n')
    for (const [label, pattern] of check.required) {
      if (!pattern.test(content)) {
        fail(`${check.name} 缺少状态或入口：${label}`)
      }
    }
  }
}

function validateAiSecurity() {
  const frontendFiles = listFiles('miniprogram', ['.ts', '.js', '.wxml', '.json'])
  for (const file of frontendFiles) {
    const content = read(file)
    if (/OPENAI_API_KEY|Bearer\s+|sk-[A-Za-z0-9_-]{20,}/.test(content)) {
      fail(`前端疑似包含 AI 密钥或鉴权头：${file}`)
    }
  }

  const scannedFiles = listFiles('.', ['.ts', '.js', '.json', '.md', '.example'])
    .filter((file) => !file.startsWith('node_modules/') && !file.startsWith('.git/'))
  for (const file of scannedFiles) {
    const content = read(file)
    if (/sk-[A-Za-z0-9_-]{20,}/.test(content)) {
      fail(`仓库疑似包含真实 OpenAI Key：${file}`)
    }
  }

  assertContains('cloudfunctions/aiGateway/_shared/logger.js', /sanitize/, '日志脱敏 sanitize')
  assertContains('cloudfunctions/aiGateway/_shared/schema.js', /outputJsonSchemas/, 'AI 输出 JSON Schema')
  assertContains('cloudfunctions/aiGateway/index.js', /validateOutput/, '云函数输出 Schema 校验')
  assertContains('cloudfunctions/aiGateway/index.js', /validateGeneratedRecipeBusiness/, 'AI 菜谱业务校验')
  assertContains('cloudfunctions/aiGateway/_shared/generated-recipe.js', /ALLERGEN_VIOLATION/, '过敏业务校验')
  assertContains('miniprogram/utils/recommend.ts', /allergenTagSet/, '本地推荐过敏硬过滤')
  assertContains('cloudfunctions/aiGateway/_shared/rate-limit.js', /checkUserLimit/, '云函数限流')
  assertContains('cloudfunctions/aiGateway/_shared/openai.js', /AbortController|AI_TIMEOUT/, '上游请求超时')
  assertContains('miniprogram/services/ai.service.ts', /DEFAULT_RECOMMEND_TIMEOUT_MS/, 'AI 推荐前端超时')
  assertContains('miniprogram/services/generated-recipe.service.ts', /GENERATE_TIMEOUT_MS/, 'AI 生成菜谱前端超时')
}

function validateCloudActions() {
  const gateway = read('cloudfunctions/aiGateway/index.js')
  for (const action of ['recognizeIngredients', 'recommendRecipes', 'generateRecipe', 'chat']) {
    if (!gateway.includes(`'${action}'`)) {
      fail(`aiGateway 缺少 action：${action}`)
    }
  }

  assertContains('cloudfunctions/aiGateway/index.js', /ACTIONS/, 'action 白名单')
  assertContains('cloudfunctions/aiGateway/index.js', /INVALID_ACTION/, '非法 action 错误码')
  assertContains('cloudfunctions/aiGateway/_shared/errors.js', /AI_RATE_LIMIT/, 'AI_RATE_LIMIT 错误码')
  assertContains('cloudfunctions/aiGateway/_shared/errors.js', /RECIPE_VALIDATION_FAILED/, 'RECIPE_VALIDATION_FAILED 错误码')
}

function validateDataModelIds() {
  const { mockIngredients } = require('../miniprogram/mock/ingredients.ts')
  const { mockRecipes } = require('../miniprogram/mock/recipes.ts')
  const ingredientIds = new Set()
  const recipeIds = new Set()

  for (const ingredient of mockIngredients) {
    if (!/^ing_[a-z0-9_]+$/.test(ingredient.id)) {
      fail(`食材 ID 格式不规范：${ingredient.id}`)
    }
    if (ingredientIds.has(ingredient.id)) {
      fail(`食材 ID 重复：${ingredient.id}`)
    }
    ingredientIds.add(ingredient.id)
  }

  for (const recipe of mockRecipes) {
    if (!/^recipe_[a-z0-9_]+$/.test(recipe.id)) {
      fail(`菜谱 ID 格式不规范：${recipe.id}`)
    }
    if (recipeIds.has(recipe.id)) {
      fail(`菜谱 ID 重复：${recipe.id}`)
    }
    recipeIds.add(recipe.id)

    for (const id of [
      ...recipe.requiredIngredientIds,
      ...recipe.optionalIngredientIds,
      ...recipe.seasoningIds,
      ...recipe.ingredients.map((item) => item.ingredientId)
    ]) {
      if (!ingredientIds.has(id)) {
        fail(`菜谱 ${recipe.id} 引用不存在的食材 ID：${id}`)
      }
    }
  }
}

function validateModeSwitch() {
  assertContains('miniprogram/utils/ai-config.ts', /DEFAULT_AI_MODE/, 'AI 默认模式')
  assertContains('miniprogram/utils/ai-config.ts', /setAiMode/, 'AI 模式切换写入')
  assertContains('miniprogram/services/ai.service.ts', /mode === 'mock'/, 'mock 模式')
  assertContains('miniprogram/services/recipe.service.ts', /mergeAiRecommendations/, 'AI/本地结果合并')
}

function listFiles(relativeDir, extensions) {
  const start = path.join(root, relativeDir)
  const results = []

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name)
      const relativePath = path.relative(root, fullPath).replace(/\\/g, '/')
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') {
          continue
        }
        walk(fullPath)
      } else if (extensions.some((extension) => relativePath.endsWith(extension))) {
        results.push(relativePath)
      }
    }
  }

  walk(start)
  return results
}

validateAppPages()
validatePageComponents()
validateAiStates()
validateAiSecurity()
validateCloudActions()
validateDataModelIds()
validateModeSwitch()

if (errors.length > 0) {
  console.error(`AI 验收门禁失败，共 ${errors.length} 个问题：`)
  for (const error of errors) {
    console.error(`- ${error}`)
  }
  process.exit(1)
}

console.log('AI 验收门禁通过：页面路径、组件路径、AI 状态、安全边界、云函数 action、错误码、食材/菜谱 ID、本地/云端模式均已覆盖。')
