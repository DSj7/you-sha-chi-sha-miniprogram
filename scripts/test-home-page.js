const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const source = fs.readFileSync(path.join(root, 'miniprogram/pages/index/index.ts'), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText

const recipe = (id, requiredIngredientIds, image = `/assets/images/${id}.png`) => ({ id, name: `菜谱 ${id}`, image, timeMinutes: 20, requiredIngredientIds, ingredients: requiredIngredientIds.map((ingredientId) => ({ ingredientId, name: ingredientId, amount: '1 份' })), tags: [] })
const recommendation = (id, requiredIngredientIds, missingRequiredIngredientIds = [], image) => ({ recipe: recipe(id, requiredIngredientIds, image), missingRequiredIngredientIds, matchRate: 80, reason: '本地推荐', signals: [] })
const pantryItem = (id, ingredientId, expireDate = '2099-01-01') => ({ id, ingredientId, name: ingredientId, quantity: 1, status: 'active', expireDate })

function createHarness(options = {}) {
  let definition
  const calls = { navigations: [], toasts: [], shopping: [] }
  const dependencies = { pantry: options.pantry || { ok: true, data: [] }, recommendations: options.recommendations || [], shoppingResult: options.shoppingResult || { ok: true, data: { addedCount: 1 } }, ingredients: options.ingredients || [], expiry: options.expiry || (() => ({ level: 'none', label: '' })) }
  const requireMock = (request) => {
    if (request.endsWith('/mock/recipes')) return { mockRecipes: [] }
    if (request.endsWith('/services/pantry.service')) return { readPantryItems: async () => dependencies.pantry }
    if (request.endsWith('/services/ingredient.service')) return { getIngredientsByIds: async () => dependencies.ingredients }
    if (request.endsWith('/stores/user.store')) return { readUserProfile: async () => ({ tasteTags: [], dislikedIngredientIds: [], dislikedIngredients: [], allergenTags: [], dietTypes: [], commonIngredientIds: [] }), readBrowsingHistoryRecipeIds: async () => [] }
    if (request.endsWith('/stores/shopping-list.store')) return { addShoppingListStoreItems: async (items) => { calls.shopping.push(items); return dependencies.shoppingResult } }
    if (request.endsWith('/utils/recommend')) return { recommendRecipes: () => dependencies.recommendations }
    if (request.endsWith('/utils/recipe-image')) return { getRecipeThumbnail: (id) => `/assets/recipe-thumbs/${id}.jpg` }
    if (request.endsWith('/utils/expiry')) return { getExpiryInfo: dependencies.expiry, sortByExpiryPriority: (items) => [...items].sort((a, b) => a.expireDate.localeCompare(b.expireDate)) }
    throw new Error(`Unexpected module request: ${request}`)
  }
  const wx = { getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375 }), getMenuButtonBoundingClientRect: () => ({ top: 24, left: 270, height: 32 }), navigateTo: (value) => calls.navigations.push(value.url), showToast: (value) => calls.toasts.push(value) }
  vm.runInNewContext(compiled, { Page: (value) => { definition = value }, wx, require: requireMock, exports: {}, module: { exports: {} }, console, encodeURIComponent })
  const page = { data: JSON.parse(JSON.stringify(definition.data)), setData(update) { Object.assign(this.data, update) } }
  for (const [name, value] of Object.entries(definition)) if (typeof value === 'function') page[name] = value
  return { page, calls, dependencies }
}

async function load(options) { const harness = createHarness(options); await harness.page.loadHomeData.call(harness.page); return harness }

async function testEmptyPantry() {
  const { page, calls } = await load()
  assert.equal(page.data.pantryStatus, 'ready')
  assert.equal(page.data.pantryItemCount, 0)
  assert.equal(page.data.availableRecipeCount, 0)
  assert.deepEqual(Array.from(page.data.recipes), [])
  assert.equal(page.data.hasPrimaryRecipe, false)
  assert.equal(page.data.primaryRecipeReady, false)
  assert.equal(page.data.primaryRecommendationReason, '')
  assert.equal(page.data.addingMissingIngredients, false)
  page.goToHotRecipe.call(page)
  assert.deepEqual(calls.navigations, [])
  page.goToIngredients.call(page)
  assert.deepEqual(calls.navigations, ['/packages/food/pages/ingredients/index'])
}

async function testAvailableCountAndNormalPantry() {
  const recommendations = [1, 2, 3, 4].map((number) => recommendation(`r${number}`, ['ing_a']))
  const { page } = await load({ pantry: { ok: true, data: [pantryItem('p1', 'ing_a')] }, recommendations })
  assert.equal(page.data.pantryStatus, 'ready')
  assert.equal(page.data.expiringPantryCount, 0)
  assert.equal(page.data.availableRecipeCount, 4)
  assert.equal(page.data.recipes.length, 3)
  page.data.loading = false
  page.data.pantryItemCount = 99
  await page.onShow.call(page)
  assert.equal(page.data.pantryItemCount, 1)
}

async function testExpiryAndRoutes() {
  const expiry = (date) => date === '2026-08-20' ? { level: 'tomorrow', label: '明天到期' } : { level: 'none', label: '' }
  const { page, calls } = await load({ pantry: { ok: true, data: [pantryItem('p2', 'ing_a', '2026-08-20')] }, recommendations: [recommendation('r1', ['ing_a']), recommendation('r2', ['ing_a'])], expiry })
  assert.equal(page.data.expiringPantryCount, 1)
  assert.deepEqual(Array.from(page.data.expiringIngredientIds), ['ing_a'])
  page.goToPantry.call(page); page.goToFridgeScan.call(page); page.goToIngredients.call(page); page.goToHotRecipe.call(page)
  page.onRecipeTap.call(page, { currentTarget: { dataset: { id: 'r2' } } }); page.goToExpiringRecommendations.call(page)
  assert.deepEqual(calls.navigations, ['/packages/food/pages/pantry/index', '/packages/food/pages/fridge-scan/index', '/packages/food/pages/ingredients/index', '/packages/recipes/pages/recipe-detail/index?recipeId=r1', '/packages/recipes/pages/recipe-detail/index?recipeId=r2', '/packages/recipes/pages/recipe-list/index?source=expiring&ingredientIds=ing_a'])
}

async function testPantryFailureAndRetry() {
  const harness = createHarness({ pantry: { ok: false, message: 'storage unavailable' } })
  await harness.page.loadHomeData.call(harness.page)
  assert.equal(harness.page.data.pantryStatus, 'error')
  assert.equal(harness.page.data.pantryItemCount, 0)
  harness.dependencies.pantry = { ok: true, data: [pantryItem('p1', 'ing_a')] }
  harness.dependencies.recommendations = [recommendation('r1', ['ing_a'])]
  await harness.page.onRetry.call(harness.page)
  assert.equal(harness.page.data.pantryStatus, 'ready')
  assert.equal(harness.page.data.errorMessage, '')
}

async function testShoppingListAndImageFallback() {
  const base = { pantry: { ok: true, data: [pantryItem('p1', 'ing_a')] }, recommendations: [recommendation('r1', ['ing_a', 'ing_b'], ['ing_b']), recommendation('r2', ['ing_a', 'ing_c'], ['ing_c'], '/broken.png')] }
  const added = await load(base)
  await added.page.addPrimaryMissingIngredients.call(added.page)
  assert.equal(added.calls.shopping[0][0].ingredientId, 'ing_b')
  assert.equal(added.calls.toasts.at(-1).title, '已加入购物清单')
  added.page.onImageError.call(added.page, { currentTarget: { dataset: { id: 'r1' } } })
  assert.equal(added.page.data.recipes[0].coverImage, '/assets/images/recipe-placeholder.png')
  added.page.onImageError.call(added.page, { currentTarget: { dataset: { id: 'r1' } } })
  assert.equal(added.page.data.recipes[0].imageHidden, true)
  added.page.onImageError.call(added.page, { currentTarget: { dataset: { id: 'r2' } } })
  assert.equal(added.page.data.recipes[1].coverImage, '/assets/images/recipe-placeholder.png')
  added.page.onImageError.call(added.page, { currentTarget: { dataset: { id: 'r2' } } })
  assert.equal(added.page.data.recipes[1].imageHidden, true)
  const duplicate = await load({ ...base, shoppingResult: { ok: true, data: { addedCount: 0 } } })
  await duplicate.page.addPrimaryMissingIngredients.call(duplicate.page)
  assert.equal(duplicate.calls.toasts.at(-1).title, '食材已在购物清单中')
  const failed = await load({ ...base, shoppingResult: { ok: false, message: 'write failed' } })
  await failed.page.addPrimaryMissingIngredients.call(failed.page)
  assert.equal(failed.calls.toasts.at(-1).title, 'write failed')
}

async function testPantryClearedAfterReturningHome() {
  const harness = createHarness({ pantry: { ok: true, data: [pantryItem('p1', 'ing_a')] }, recommendations: [recommendation('r1', ['ing_a', 'ing_b'], ['ing_b'])] })
  await harness.page.loadHomeData.call(harness.page)
  assert.equal(harness.page.data.hasPrimaryRecipe, true)
  harness.page.data.loading = false
  harness.page.data.addingMissingIngredients = true
  harness.page.data.recipes[0].imageHidden = true
  harness.dependencies.pantry = { ok: true, data: [] }
  await harness.page.onShow.call(harness.page)
  assert.equal(harness.page.data.pantryItemCount, 0)
  assert.equal(harness.page.data.availableRecipeCount, 0)
  assert.deepEqual(Array.from(harness.page.data.recipes), [])
  assert.equal(harness.page.data.hasPrimaryRecipe, false)
  assert.equal(harness.page.data.primaryRecipeReady, false)
  assert.equal(harness.page.data.primaryRecommendationReason, '')
  assert.equal(harness.page.data.addingMissingIngredients, false)
  harness.page.goToHotRecipe.call(harness.page)
  assert.deepEqual(harness.calls.navigations, [])
}

function testHomeMarkupProtection() {
  const wxml = fs.readFileSync(path.join(root, 'miniprogram/pages/index/index.wxml'), 'utf8')
  assert.match(wxml, /wx:elif="\{\{pantryItemCount > 0 && hasPrimaryRecipe && recipes\.length > 0\}\}"/)
  assert.match(wxml, /wx:if="\{\{pantryItemCount > 0 && !hasPrimaryRecipe\}\}"/)
  assert.match(wxml, /<text class="tool-title">拍照入库<\/text>/)
  assert.match(wxml, /<text class="tool-title">管理冰箱<\/text>/)
  assert.match(wxml, /wx:if="\{\{primaryRecipeReady\}\}" class="section-title">今晚首选<\/text>/)
  assert.match(wxml, /wx:else class="section-title">还差一点就能做<\/text>/)
}

Promise.resolve().then(testEmptyPantry).then(testAvailableCountAndNormalPantry).then(testExpiryAndRoutes).then(testPantryFailureAndRetry).then(testShoppingListAndImageFallback).then(testPantryClearedAfterReturningHome).then(testHomeMarkupProtection).then(() => console.log('test-home-page: behavioural checks passed'))
