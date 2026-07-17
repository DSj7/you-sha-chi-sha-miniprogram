const assert = require('assert')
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

const storage = new Map()
global.wx = {
  getStorageInfoSync: () => ({ keys: Array.from(storage.keys()) }),
  getStorageSync: (key) => storage.has(key) ? storage.get(key) : '',
  setStorageSync: (key, value) => storage.set(key, JSON.parse(JSON.stringify(value))),
  removeStorageSync: (key) => storage.delete(key)
}

const {
  readCookingFeedback,
  readCookingHistory,
  skipCookingFeedback,
  submitCookingFeedback
} = require('../miniprogram/services/feedback.service.ts')
const { readUserProfile } = require('../miniprogram/stores/user.store.ts')

async function run() {
  const baseInput = {
    id: 'feedback-session-1',
    sessionId: 'session-1',
    recipeId: 'recipe_mapo_tofu',
    recipeName: '麻婆豆腐',
    rating: 3,
    tags: ['太辣', '下次还会做'],
    note: '香气很好，但辣度可以再低一点。',
    recipeTags: ['川味', '下饭'],
    ingredientIds: ['ing_tofu', 'ing_doubanjiang']
  }

  const first = await submitCookingFeedback(baseInput, 1_900_000_000_000)
  assert(first.ok, first.message)
  assert.strictEqual(first.data.recipeName, '麻婆豆腐')
  assert.deepStrictEqual(first.data.tags, ['太辣', '下次还会做'])

  const profileAfterFirst = await readUserProfile()
  assert(profileAfterFirst.tasteSignalWeights.spicy < 0, '太辣应降低辣味信号权重')
  assert(profileAfterFirst.recipeTagWeights['川味'] > 0, '下次还会做应提高相似标签权重')
  const spicyWeight = profileAfterFirst.tasteSignalWeights.spicy

  const duplicate = await submitCookingFeedback(baseInput, 1_900_000_001_000)
  assert(duplicate.ok, duplicate.message)
  const profileAfterDuplicate = await readUserProfile()
  assert.strictEqual(
    profileAfterDuplicate.tasteSignalWeights.spicy,
    spicyWeight,
    '同一 feedback id 重复提交不得重复学习'
  )

  const feedback = await readCookingFeedback()
  assert(feedback.ok, feedback.message)
  assert.strictEqual(feedback.data.length, 1)
  assert.strictEqual(feedback.data[0].note, baseInput.note)

  const submittedHistory = await readCookingHistory()
  assert(submittedHistory.ok, submittedHistory.message)
  assert.strictEqual(submittedHistory.data[0].feedbackStatus, 'submitted')
  assert.strictEqual(submittedHistory.data[0].feedbackId, baseInput.id)

  const skipped = await skipCookingFeedback({
    sessionId: 'session-2',
    recipeId: 'recipe_tomato_egg',
    recipeName: '番茄炒蛋',
    completedAt: 1_900_000_002_000
  }, 1_900_000_002_000)
  assert(skipped.ok, skipped.message)
  assert.strictEqual(skipped.data.feedbackStatus, 'skipped')

  const finalHistory = await readCookingHistory()
  assert(finalHistory.ok, finalHistory.message)
  assert.strictEqual(finalHistory.data.length, 2)
  assert(finalHistory.data.some((item) => item.feedbackStatus === 'skipped'))

  const componentWxml = fs.readFileSync(
    path.join(__dirname, '../miniprogram/components/feedback-modal/index.wxml'),
    'utf8'
  )
  const componentSource = fs.readFileSync(
    path.join(__dirname, '../miniprogram/components/feedback-modal/index.ts'),
    'utf8'
  )
  ;[
    '这道料理还合口味吗？',
    '下次会为你推荐更合适的菜单。',
    '完成',
    '跳过'
  ].forEach((text) => assert(componentWxml.includes(text), `反馈卡片缺少文案：${text}`))
  assert(
    componentSource.includes('observers') && componentSource.includes('selectedTags: []'),
    '反馈卡片每次重新打开时必须清空上一次选择'
  )
}

run()
  .then(() => console.log('反馈提交测试通过：提交、幂等、备注、跳过、历史写入与偏好学习均正常。'))
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
