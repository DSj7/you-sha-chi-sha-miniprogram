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

const { recordRecipeHistory, readBrowsingHistoryRecipeIds } = require('../miniprogram/stores/user.store.ts')
const { recordCookingHistory, readCookingHistory } = require('../miniprogram/services/feedback.service.ts')

async function run() {
  await recordRecipeHistory('recipe_a')
  await recordRecipeHistory('recipe_b')
  await recordRecipeHistory('recipe_a')
  assert.deepStrictEqual(
    await readBrowsingHistoryRecipeIds(),
    ['recipe_a', 'recipe_b'],
    '原浏览历史顺序与去重行为必须保持'
  )

  const cooked = await recordCookingHistory({
    sessionId: 'history-session',
    recipeId: 'recipe_a',
    recipeName: '测试料理',
    completedAt: 1_900_100_000_000
  }, 1_900_100_000_000)
  assert(cooked.ok, cooked.message)
  const cookingHistory = await readCookingHistory()
  assert(cookingHistory.ok, cookingHistory.message)
  assert.strictEqual(cookingHistory.data.length, 1)
  assert.strictEqual(cookingHistory.data[0].feedbackStatus, 'pending')
  assert.deepStrictEqual(
    await readBrowsingHistoryRecipeIds(),
    ['recipe_a', 'recipe_b'],
    '结构化料理历史不得覆盖原浏览历史'
  )

  const root = path.resolve(__dirname, '..')
  const profileTs = fs.readFileSync(path.join(root, 'miniprogram/pages/profile/index.ts'), 'utf8')
  const profileWxml = fs.readFileSync(path.join(root, 'miniprogram/pages/profile/index.wxml'), 'utf8')
  const historyTs = fs.readFileSync(path.join(root, 'miniprogram/pages/history/index.ts'), 'utf8')
  const historyWxml = fs.readFileSync(path.join(root, 'miniprogram/pages/history/index.wxml'), 'utf8')
  assert(profileTs.includes("url: '/pages/history/index?view=feedback'"), '我的页面应提供反馈历史入口')
  assert(profileTs.includes('readPantryItems()'), '我的页面库存数量应读取统一 Pantry 数据')
  assert(profileWxml.includes('反馈历史'))
  assert(historyTs.includes("options.view === 'feedback'"))
  for (const marker of ['口味记忆', '已用于调整后续推荐', '还没有口味反馈']) {
    assert(historyWxml.includes(marker), `反馈历史缺少状态文案：${marker}`)
  }
}

run()
  .then(() => console.log('历史记录回归测试通过：原浏览历史兼容，结构化料理历史独立写入，并可从我的页面查看反馈历史。'))
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
