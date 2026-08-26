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

const { STORAGE_KEYS } = require('../miniprogram/utils/constants.ts')
const {
  addPantryItem,
  deletePantryItem,
  markPantryItemUsed,
  readPantryItems,
  syncPantryWithSelectedIngredientIds,
  updatePantryItem
} = require('../miniprogram/services/pantry.service.ts')
const {
  daysUntilExpiry,
  getExpiryInfo,
  getExpiryRecommendationBonus
} = require('../miniprogram/utils/expiry.ts')
const { recommendRecipes } = require('../miniprogram/utils/recommend.ts')
const { mockRecipes } = require('../miniprogram/mock/recipes.ts')

function clone(value) {
  return value === undefined ? undefined : structuredClone(value)
}

function installStorage(initial = {}, options = {}) {
  const values = new Map(Object.entries(clone(initial)))
  const failedWriteKeys = options.failedWriteKeys || new Set()
  global.wx = {
    getStorageSync(key) {
      return values.has(key) ? clone(values.get(key)) : ''
    },
    getStorageInfoSync() {
      return { keys: Array.from(values.keys()) }
    },
    setStorageSync(key, value) {
      if (failedWriteKeys.has(key)) throw new Error('write failed')
      values.set(key, clone(value))
    },
    removeStorageSync(key) {
      values.delete(key)
    }
  }
  return { values, failedWriteKeys }
}

function formatDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function offsetDate(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return formatDate(date)
}

async function testLegacyMigrationAndCrud() {
  const storage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: ['ing_tomato']
  })

  const migrated = await readPantryItems()
  assert.strictEqual(migrated.ok, true)
  assert.strictEqual(migrated.data.length, 1)
  assert.deepStrictEqual(
    Object.keys(migrated.data[0]).sort(),
    ['addedAt', 'expireDate', 'id', 'ingredientId', 'name', 'note', 'quantity', 'status', 'unit', 'updatedAt'].sort()
  )
  assert.strictEqual(migrated.data[0].name, '西红柿')
  assert.strictEqual(migrated.data[0].status, 'active')

  const added = await addPantryItem({
    ingredientId: 'ing_chicken_breast',
    quantity: 2,
    unit: '块',
    expireDate: offsetDate(1),
    note: '冷藏上层'
  })
  assert.strictEqual(added.ok, true)
  assert.strictEqual(added.data.quantity, 2)
  assert.strictEqual(added.data.unit, '块')
  assert.strictEqual(added.data.note, '冷藏上层')

  const updated = await updatePantryItem(added.data.id, {
    quantity: 3,
    unit: '盒',
    expireDate: offsetDate(0),
    note: '今晚优先'
  })
  assert.strictEqual(updated.ok, true)
  assert.strictEqual(updated.data.quantity, 3)
  assert.strictEqual(updated.data.unit, '盒')
  assert.strictEqual(getExpiryInfo(updated.data.expireDate).level, 'today')

  const used = await markPantryItemUsed(added.data.id)
  assert.strictEqual(used.ok, true)
  assert.strictEqual(used.data.status, 'used')
  assert.strictEqual(used.data.quantity, 0)
  assert.deepStrictEqual(storage.values.get(STORAGE_KEYS.selectedIngredientIds), ['ing_tomato'])

  const egg = await addPantryItem({
    ingredientId: 'ing_egg',
    quantity: 6,
    unit: '个'
  })
  assert.strictEqual(egg.ok, true)
  const deleted = await deletePantryItem(egg.data.id)
  assert.strictEqual(deleted.ok, true)
  assert.strictEqual(deleted.data.status, 'deleted')
  const visible = await readPantryItems()
  assert.strictEqual(visible.ok, true)
  assert.deepStrictEqual(visible.data.map((item) => item.ingredientId), ['ing_tomato'])
}

async function testSelectedIdsCompatibilityMirror() {
  const storage = installStorage()
  const synced = await syncPantryWithSelectedIngredientIds(['ing_tomato', 'ing_egg', 'ing_tomato'])
  assert.strictEqual(synced.ok, true)
  assert.deepStrictEqual(
    new Set(storage.values.get(STORAGE_KEYS.selectedIngredientIds)),
    new Set(['ing_tomato', 'ing_egg'])
  )

  const removed = await syncPantryWithSelectedIngredientIds(['ing_egg'])
  assert.strictEqual(removed.ok, true)
  const visible = await readPantryItems()
  assert.strictEqual(visible.ok, true)
  assert.deepStrictEqual(visible.data.map((item) => item.ingredientId), ['ing_egg'])
}

function testExpiryRules() {
  const now = new Date(2026, 6, 16, 12)
  assert.strictEqual(daysUntilExpiry('2026-07-15', now), -1)
  assert.strictEqual(getExpiryInfo('2026-07-15', now).level, 'expired')
  assert.strictEqual(getExpiryInfo('2026-07-16', now).level, 'today')
  assert.strictEqual(getExpiryInfo('2026-07-17', now).level, 'tomorrow')
  assert.strictEqual(getExpiryInfo('2026-07-19', now).level, 'three-days')
  assert.strictEqual(getExpiryInfo(undefined, now).level, 'none')
  assert(getExpiryInfo('2026-07-16', now).priority > getExpiryInfo('2026-07-17', now).priority)
  assert(getExpiryInfo('2026-07-17', now).priority > getExpiryInfo('2026-07-19', now).priority)
}

function testRecommendationExpiryWeightAndSafety() {
  const tomatoEgg = mockRecipes.find((recipe) => recipe.id === 'recipe_tomato_egg')
  assert(tomatoEgg, '测试菜谱不存在')
  const calmRecipe = {
    ...tomatoEgg,
    id: 'recipe_calm_twin',
    name: '胡萝卜番茄小炒',
    requiredIngredientIds: ['ing_tomato', 'ing_carrot'],
    mainIngredientIds: ['ing_tomato', 'ing_carrot'],
    ingredientIds: ['ing_tomato', 'ing_carrot', 'ing_salt'],
    allergenTags: [],
    ingredients: tomatoEgg.ingredients.map((item) => item.ingredientId === 'ing_egg'
      ? { ...item, ingredientId: 'ing_carrot', name: '胡萝卜' }
      : item)
  }
  const expiringRecipe = {
    ...tomatoEgg,
    id: 'recipe_expiring_twin',
    allergenTags: []
  }
  const expiringEgg = {
    id: 'pantry_expiring_egg',
    ingredientId: 'ing_egg',
    name: '鸡蛋',
    quantity: 2,
    unit: '个',
    expireDate: offsetDate(0),
    addedAt: Date.now(),
    updatedAt: Date.now(),
    note: '',
    status: 'active'
  }

  assert.strictEqual(getExpiryRecommendationBonus(expiringEgg), 4)
  const ranked = recommendRecipes([calmRecipe, expiringRecipe], {
    ingredientIds: ['ing_tomato', 'ing_egg', 'ing_carrot'],
    pantryItems: [expiringEgg]
  })
  assert.strictEqual(ranked[0].recipe.id, 'recipe_expiring_twin')
  assert(ranked[0].matchScore > ranked[1].matchScore)
  assert.strictEqual(ranked[0].signals[0].type, 'expiring-pantry')
  assert(ranked[0].reason.includes('优先使用即将过期的鸡蛋'))

  const noManualSelectionRanked = recommendRecipes([calmRecipe, expiringRecipe], {
    ingredientIds: [],
    pantryItems: [expiringEgg]
  })
  assert.strictEqual(
    noManualSelectionRanked[0].recipe.id,
    'recipe_expiring_twin',
    '没有手动选择食材时，临期库存仍应提高推荐顺位'
  )

  const allergic = recommendRecipes([tomatoEgg], {
    ingredientIds: ['ing_tomato', 'ing_egg'],
    allergenTags: ['egg'],
    pantryItems: [expiringEgg]
  })
  assert.deepStrictEqual(allergic, [], '临期奖励不得绕过过敏硬过滤')

  const disliked = recommendRecipes([tomatoEgg], {
    ingredientIds: ['ing_tomato', 'ing_egg'],
    dislikedIngredientIds: ['ing_egg'],
    pantryItems: [expiringEgg]
  })
  assert.deepStrictEqual(disliked, [], '临期食材被标记不喜欢时不得强推')
}

async function testStorageFailureAndOfflineUse() {
  const failedWriteKeys = new Set()
  const storage = installStorage({}, { failedWriteKeys })
  const initial = await readPantryItems()
  assert.strictEqual(initial.ok, true)

  failedWriteKeys.add(STORAGE_KEYS.pantryItemsV1)
  const failed = await addPantryItem({
    ingredientId: 'ing_tomato',
    quantity: 1,
    unit: '个'
  })
  assert.strictEqual(failed.ok, false)
  assert.strictEqual(failed.error, 'PANTRY_WRITE_FAILED')
  assert.strictEqual(global.wx.cloud, undefined, '本地库存不应依赖云端运行时')
  assert(storage.values.has(STORAGE_KEYS.pantryItemsV1))
}

function testPagePathAndFlows() {
  const root = path.resolve(__dirname, '..')
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/app.json'), 'utf8'))
  assert(appJson.subPackages.some((pkg) => pkg.root === 'packages/food' && pkg.pages.includes('pages/pantry/index')))

  const pageTs = fs.readFileSync(path.join(root, 'miniprogram/packages/food/pages/pantry/index.ts'), 'utf8')
  const pageWxml = fs.readFileSync(path.join(root, 'miniprogram/packages/food/pages/pantry/index.wxml'), 'utf8')
  for (const marker of [
    'addPantryStoreItem',
    'updatePantryStoreItem',
    'markPantryStoreItemUsed',
    'deletePantryStoreItem',
    'onSearchInput',
    'onSortTap',
    'onExpiryFilterTap'
  ]) {
    assert(pageTs.includes(marker), `Pantry 页面缺少流程：${marker}`)
  }
  const pageSource = `${pageTs}\n${pageWxml}`
  for (const text of ['添加食材', '今天到期', '明天到期', '3 天内', '已用完', '重新尝试']) {
    assert(pageSource.includes(text), `Pantry 页面缺少文案：${text}`)
  }

  const homeWxml = fs.readFileSync(path.join(root, 'miniprogram/pages/index/index.wxml'), 'utf8')
  assert(homeWxml.includes('今晚优先处理'))
  assert(homeWxml.includes('用临期食材推荐'))
}

Promise.resolve()
  .then(testLegacyMigrationAndCrud)
  .then(testSelectedIdsCompatibilityMirror)
  .then(testExpiryRules)
  .then(testRecommendationExpiryWeightAndSafety)
  .then(testStorageFailureAndOfflineUse)
  .then(testPagePathAndFlows)
  .then(() => {
    console.log('Pantry 测试通过：CRUD、临期规则、旧选择镜像、本地存储、离线降级、首页临期优先、页面路径与推荐安全加权。')
  })
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
