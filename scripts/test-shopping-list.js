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
  addShoppingListItems,
  clearCompletedShoppingListItems,
  deleteShoppingListItem,
  moveCheckedShoppingItemsToPantry,
  readShoppingListItems,
  setShoppingListItemChecked
} = require('../miniprogram/services/shopping-list.service.ts')
const { readPantryItems } = require('../miniprogram/services/pantry.service.ts')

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

const safePreference = { allergenTags: [] }

async function testAddMergeAndSourcePreservation() {
  installStorage()
  const first = await addShoppingListItems([{
    ingredientId: 'ing_tomato',
    name: '西红柿',
    amountText: '2个',
    sourceRecipeId: 'recipe_a',
    sourceRecipeName: '番茄牛腩'
  }], safePreference, 1000)
  assert.strictEqual(first.ok, true)
  assert.strictEqual(first.data.addedCount, 1)
  assert.strictEqual(first.data.items[0].quantity, 2)
  assert.strictEqual(first.data.items[0].unit, '个')
  assert.strictEqual(first.data.items[0].sourceRecipeId, 'recipe_a')
  assert.strictEqual(first.data.items[0].sourceRecipeName, '番茄牛腩')
  assert.strictEqual(first.data.items[0].note, '')

  const sameRecipe = await addShoppingListItems([{
    ingredientId: 'ing_tomato',
    name: '西红柿',
    amountText: '2个',
    sourceRecipeId: 'recipe_a',
    sourceRecipeName: '番茄牛腩'
  }], safePreference, 2000)
  assert.strictEqual(sameRecipe.ok, true)
  assert.strictEqual(sameRecipe.data.items[0].quantity, 2, '同一菜谱重复点击应保持幂等')
  assert.deepStrictEqual(sameRecipe.data.items[0].sourceRecipeIds, ['recipe_a'])

  const anotherRecipe = await addShoppingListItems([{
    ingredientId: 'ing_tomato',
    name: '西红柿',
    amountText: '3个',
    sourceRecipeId: 'recipe_b',
    sourceRecipeName: '西红柿炒鸡蛋'
  }], safePreference, 3000)
  assert.strictEqual(anotherRecipe.ok, true)
  assert.strictEqual(anotherRecipe.data.items.length, 1, '重复食材应自动合并')
  assert.strictEqual(anotherRecipe.data.items[0].quantity, 5)
  assert.deepStrictEqual(new Set(anotherRecipe.data.items[0].sourceRecipeNames), new Set(['番茄牛腩', '西红柿炒鸡蛋']))
  assert.strictEqual(anotherRecipe.data.items[0].sources.length, 2)
}

async function testAllergenHardFilter() {
  installStorage()
  const blocked = await addShoppingListItems([{
    ingredientId: 'ing_egg',
    name: '鸡蛋',
    amountText: '2个',
    sourceRecipeId: 'recipe_tomato_egg',
    sourceRecipeName: '西红柿炒鸡蛋'
  }], { allergenTags: ['egg'] }, 4000)
  assert.strictEqual(blocked.ok, false)
  assert.strictEqual(blocked.error, 'SHOPPING_LIST_ALLERGEN_BLOCKED')
  const list = await readShoppingListItems()
  assert.strictEqual(list.ok, true)
  assert.deepStrictEqual(list.data, [])
}

async function testCheckDeleteAndClear() {
  installStorage()
  const added = await addShoppingListItems([
    { ingredientId: 'ing_tomato', name: '西红柿', amountText: '1个', sourceRecipeId: 'r1', sourceRecipeName: '菜谱一' },
    { ingredientId: 'ing_carrot', name: '胡萝卜', amountText: '1根', sourceRecipeId: 'r1', sourceRecipeName: '菜谱一' }
  ], safePreference, 5000)
  assert.strictEqual(added.ok, true)
  const tomato = added.data.items.find((item) => item.ingredientId === 'ing_tomato')
  const carrot = added.data.items.find((item) => item.ingredientId === 'ing_carrot')
  const checked = await setShoppingListItemChecked(tomato.id, true, 5100)
  assert.strictEqual(checked.ok, true)
  assert.strictEqual(checked.data.checked, true)
  const deleted = await deleteShoppingListItem(carrot.id, 5200)
  assert.strictEqual(deleted.ok, true)
  assert.strictEqual(deleted.data.length, 1)
  const cleared = await clearCompletedShoppingListItems(5300)
  assert.strictEqual(cleared.ok, true)
  assert.deepStrictEqual(cleared.data, [])
}

async function testPurchasedItemsMoveToPantry() {
  installStorage()
  const added = await addShoppingListItems([{
    ingredientId: 'ing_chicken_breast',
    name: '鸡胸肉',
    amountText: '2块',
    sourceRecipeId: 'recipe_salad',
    sourceRecipeName: '鸡胸肉沙拉'
  }], safePreference, 6000)
  const item = added.data.items[0]
  await setShoppingListItemChecked(item.id, true, 6100)
  const moved = await moveCheckedShoppingItemsToPantry([{
    shoppingItemId: item.id,
    quantity: 3,
    unit: '块',
    expireDate: '2026-07-20'
  }], 6200)
  assert.strictEqual(moved.ok, true)
  assert.strictEqual(moved.data.pantryItems[0].quantity, 3)
  assert.strictEqual(moved.data.pantryItems[0].unit, '块')
  assert.strictEqual(moved.data.pantryItems[0].expireDate, '2026-07-20')
  assert.strictEqual(moved.data.shoppingItems.length, 0, '成功加入冰箱后应移出购物清单，避免重复入库')
  const pantry = await readPantryItems()
  assert.strictEqual(pantry.ok, true)
  assert(pantry.data.some((pantryItem) => pantryItem.ingredientId === 'ing_chicken_breast'))
}

async function testLocalFailureAndOfflineUse() {
  const failedWriteKeys = new Set()
  const storage = installStorage({}, { failedWriteKeys })
  const local = await addShoppingListItems([{
    ingredientId: 'ing_tomato', name: '西红柿', amountText: '1个', sourceRecipeId: 'r1', sourceRecipeName: '离线菜谱'
  }], safePreference, 7000)
  assert.strictEqual(local.ok, true)
  assert.strictEqual(global.wx.cloud, undefined, '购物清单不得依赖云端运行时')
  assert(storage.values.has(STORAGE_KEYS.shoppingListItemsV1))

  failedWriteKeys.add(STORAGE_KEYS.shoppingListItemsV1)
  const failed = await addShoppingListItems([{
    ingredientId: 'ing_carrot', name: '胡萝卜', amountText: '1根', sourceRecipeId: 'r2', sourceRecipeName: '另一道菜'
  }], safePreference, 7100)
  assert.strictEqual(failed.ok, false)
  assert.strictEqual(failed.error, 'SHOPPING_LIST_WRITE_FAILED')
  assert.strictEqual(storage.values.get(STORAGE_KEYS.shoppingListItemsV1).items.length, 1, '写入失败时原清单不得丢失')
}

async function testMoveRollbackWhenListWriteFails() {
  const failedWriteKeys = new Set()
  installStorage({}, { failedWriteKeys })
  const added = await addShoppingListItems([{
    ingredientId: 'ing_carrot',
    name: '胡萝卜',
    amountText: '2根',
    sourceRecipeId: 'recipe_rollback',
    sourceRecipeName: '回滚测试菜谱'
  }], safePreference, 7200)
  assert.strictEqual(added.ok, true)
  const item = added.data.items[0]
  await setShoppingListItemChecked(item.id, true, 7300)

  failedWriteKeys.add(STORAGE_KEYS.shoppingListItemsV1)
  const moved = await moveCheckedShoppingItemsToPantry([{
    shoppingItemId: item.id,
    quantity: 2,
    unit: '份'
  }], 7400)
  assert.strictEqual(moved.ok, false)
  assert.strictEqual(moved.error, 'SHOPPING_LIST_WRITE_FAILED')

  failedWriteKeys.delete(STORAGE_KEYS.shoppingListItemsV1)
  const list = await readShoppingListItems()
  const pantry = await readPantryItems()
  assert.strictEqual(list.ok, true)
  assert.strictEqual(list.data.length, 1, '清单写入失败时原购物项必须保留')
  assert.strictEqual(pantry.ok, true)
  assert.strictEqual(
    pantry.data.some((pantryItem) => pantryItem.ingredientId === 'ing_carrot'),
    false,
    '清单写入失败时必须回滚刚加入的库存'
  )
}

async function testMoveValidatesAllDraftsBeforeWritingPantry() {
  installStorage()
  const added = await addShoppingListItems([
    {
      ingredientId: 'ing_tomato',
      name: '西红柿',
      amountText: '2个',
      sourceRecipeId: 'recipe_atomic',
      sourceRecipeName: '原子入库测试'
    },
    {
      ingredientId: 'ing_carrot',
      name: '胡萝卜',
      amountText: '1份',
      sourceRecipeId: 'recipe_atomic',
      sourceRecipeName: '原子入库测试'
    }
  ], safePreference, 7500)
  assert.strictEqual(added.ok, true)
  for (const item of added.data.items) {
    await setShoppingListItemChecked(item.id, true, 7600)
  }

  const tomato = added.data.items.find((item) => item.ingredientId === 'ing_tomato')
  const carrot = added.data.items.find((item) => item.ingredientId === 'ing_carrot')
  const moved = await moveCheckedShoppingItemsToPantry([
    { shoppingItemId: tomato.id, quantity: 2, unit: '个' },
    { shoppingItemId: carrot.id, quantity: 0, unit: '份' }
  ], 7700)
  assert.strictEqual(moved.ok, false)
  assert.strictEqual(moved.error, 'SHOPPING_LIST_INVALID_INPUT')

  const pantry = await readPantryItems()
  assert.strictEqual(pantry.ok, true)
  assert.deepStrictEqual(pantry.data, [], '任一草稿无效时不得产生部分入库')
}

async function testMovePreservesExistingExpiryWithoutNewDate() {
  installStorage()
  const { addPantryItem } = require('../miniprogram/services/pantry.service.ts')
  const initial = await addPantryItem({
    ingredientId: 'ing_tomato',
    name: '西红柿',
    quantity: 1,
    unit: '个',
    expireDate: '2026-07-25'
  }, 7800)
  assert.strictEqual(initial.ok, true)

  const added = await addShoppingListItems([{
    ingredientId: 'ing_tomato',
    name: '西红柿',
    amountText: '2个',
    sourceRecipeId: 'recipe_expiry',
    sourceRecipeName: '保质期保留测试'
  }], safePreference, 7900)
  const item = added.data.items[0]
  await setShoppingListItemChecked(item.id, true, 8000)
  const moved = await moveCheckedShoppingItemsToPantry([{
    shoppingItemId: item.id,
    quantity: 2,
    unit: '个'
  }], 8100)
  assert.strictEqual(moved.ok, true)

  const pantry = await readPantryItems()
  assert.strictEqual(pantry.ok, true)
  assert.strictEqual(pantry.data[0].quantity, 3)
  assert.strictEqual(pantry.data[0].expireDate, '2026-07-25', '未填写新日期时不得清空已有保质期')
}

function testPageComponentsAndEntries() {
  const root = path.resolve(__dirname, '..')
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'miniprogram/app.json'), 'utf8'))
  assert(appJson.subPackages.some((pkg) => pkg.root === 'packages/account' && pkg.pages.includes('pages/shopping-list/index')))
  const pageTs = fs.readFileSync(path.join(root, 'miniprogram/packages/account/pages/shopping-list/index.ts'), 'utf8')
  const pageWxml = fs.readFileSync(path.join(root, 'miniprogram/packages/account/pages/shopping-list/index.wxml'), 'utf8')
  const recipeSource = fs.readFileSync(path.join(root, 'miniprogram/packages/recipes/pages/recipe-detail/index.ts'), 'utf8')
    + fs.readFileSync(path.join(root, 'miniprogram/packages/recipes/pages/recipe-detail/index.wxml'), 'utf8')
  const profileSource = fs.readFileSync(path.join(root, 'miniprogram/pages/profile/index.wxml'), 'utf8')
  const homeSource = fs.readFileSync(path.join(root, 'miniprogram/pages/index/index.wxml'), 'utf8')
  for (const marker of ['toggleShoppingListStoreItem', 'deleteShoppingListStoreItem', 'clearCompletedShoppingListStoreItems', 'moveCheckedShoppingStoreItemsToPantry']) {
    assert(pageTs.includes(marker), `购物清单页面缺少流程：${marker}`)
  }
  for (const text of ['购物清单', '仍需准备', '已备齐', '加入我的冰箱', '清理已完成', '设置保质期', '重新尝试']) {
    assert(pageWxml.includes(text), `购物清单页面缺少文案：${text}`)
  }
  assert(recipeSource.includes('一键加入购物清单'))
  assert(recipeSource.includes('missing-ingredient-card'))
  assert(profileSource.includes('购物清单'))
  assert(homeSource.includes('加入购物清单'))
  assert(homeSource.includes('还缺 {{recipes[0].missingIngredients.length}} 样食材'))
  assert(fs.existsSync(path.join(root, 'miniprogram/components/shopping-item/index.ts')))
  assert(fs.existsSync(path.join(root, 'miniprogram/components/missing-ingredient-card/index.ts')))
}

Promise.resolve()
  .then(testAddMergeAndSourcePreservation)
  .then(testAllergenHardFilter)
  .then(testCheckDeleteAndClear)
  .then(testPurchasedItemsMoveToPantry)
  .then(testLocalFailureAndOfflineUse)
  .then(testMoveRollbackWhenListWriteFails)
  .then(testMoveValidatesAllDraftsBeforeWritingPantry)
  .then(testMovePreservesExistingExpiryWithoutNewDate)
  .then(testPageComponentsAndEntries)
  .then(() => {
    console.log('购物清单测试通过：详情加入、重复合并、多菜谱来源、过敏硬过滤、勾选、删除、清理、入冰箱、空清单、本地持久化与离线降级。')
  })
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
