const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')

const root = path.resolve(__dirname, '..')
const mini = path.join(root, 'miniprogram')
const foodRoot = path.join(mini, 'packages/food')
const missingImageIds = ['ing_honey', 'ing_olive_oil', 'ing_scallion', 'ing_sweetener', 'ing_unsweetened_soy_milk']
const imageResolver = fs.readFileSync(path.join(mini, 'utils/recipe-image.ts'), 'utf8')
const ingredientsPage = fs.readFileSync(path.join(foodRoot, 'pages/ingredients/index.ts'), 'utf8')
const cardWxml = fs.readFileSync(path.join(mini, 'components/ingredient-card/index.wxml'), 'utf8')
const cardTs = fs.readFileSync(path.join(mini, 'components/ingredient-card/index.ts'), 'utf8')
const fridgeScan = fs.readFileSync(path.join(foodRoot, 'pages/fridge-scan/index.ts'), 'utf8')
const emptyStateWxml = fs.readFileSync(path.join(mini, 'components/empty-state/index.wxml'), 'utf8')
const statusStateWxss = fs.readFileSync(path.join(mini, 'styles/status-state.wxss'), 'utf8')

// 以项目实际的 TypeScript 模块执行食材服务、ViewModel 和卡片观察器，而不是只检查源码字符串。
const originalTsLoader = require.extensions['.ts']
require.extensions['.ts'] = function loadTypeScript(module, filename) {
  const source = fs.readFileSync(filename, 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText
  module._compile(output, filename)
}

function loadIngredientCardDefinition() {
  let definition
  const originalComponent = global.Component
  global.Component = (value) => { definition = value }
  const cardPath = path.join(mini, 'components/ingredient-card/index.ts')
  delete require.cache[require.resolve(cardPath)]
  require(cardPath)
  global.Component = originalComponent
  return definition
}

async function runRuntimeAssertions() {
  const ingredientService = require(path.join(mini, 'services/ingredient.service.ts'))
  const { toIngredientViews } = require(path.join(mini, 'utils/ingredient-view.ts'))
  const { getFoodIngredientImage } = require(path.join(mini, 'utils/recipe-image.ts'))
  const card = loadIngredientCardDefinition()
  const seasoning = await ingredientService.getIngredientsByCategory('seasoning')
  const imageBeforeSelection = new Map(toIngredientViews(seasoning, []).map((item) => [item.id, item.image]))
  const imageAfterHoneySelected = new Map(toIngredientViews(seasoning, ['ing_honey']).map((item) => [item.id, item.image]))
  const imageAfterMissingSelected = new Map(
    toIngredientViews(seasoning, ['ing_honey', 'ing_olive_oil', 'ing_sweetener']).map((item) => [item.id, item.image])
  )

  for (const ingredient of seasoning) {
    assert.equal(imageAfterHoneySelected.get(ingredient.id), imageBeforeSelection.get(ingredient.id), `${ingredient.id} 选择蜂蜜后图片路径不得变化`)
    assert.equal(imageAfterMissingSelected.get(ingredient.id), imageBeforeSelection.get(ingredient.id), `${ingredient.id} 连续选择缺图食材后图片路径不得变化`)
  }
  assert.equal(imageAfterHoneySelected.get('ing_honey'), '', '蜂蜜必须使用空图片路径')
  assert.equal(toIngredientViews(seasoning, ['ing_honey']).find((item) => item.id === 'ing_honey').selected, true, '蜂蜜必须变为选中')
  assert.equal(toIngredientViews(seasoning, []).find((item) => item.id === 'ing_honey').selected, false, '取消蜂蜜后必须取消选中')
  assert.equal(imageBeforeSelection.get('ing_sesame_oil'), '/packages/food/assets/ingredients/ing_sesame_oil.png', '有图调味料必须使用 food 分包路径')

  const soy = await ingredientService.getIngredientsByCategory('soy')
  const seasoningAfterCategoryRoundTrip = toIngredientViews(seasoning, [])
  assert.equal(soy.find((item) => item.id === 'ing_unsweetened_soy_milk').id, 'ing_unsweetened_soy_milk', '分类切换必须保留豆浆数据')
  assert.deepEqual(
    seasoningAfterCategoryRoundTrip.map((item) => [item.id, item.image]),
    toIngredientViews(seasoning, []).map((item) => [item.id, item.image]),
    '分类切换返回调味料后图片路径必须稳定'
  )
  const honeySearchResults = await ingredientService.searchIngredients('蜂蜜')
  assert.equal(toIngredientViews(honeySearchResults, []).find((item) => item.id === 'ing_honey').image, '', '搜索结果中的蜂蜜必须保持空图片路径')
  assert.deepEqual(
    toIngredientViews(seasoning, []).map((item) => [item.id, item.image]),
    imageBeforeSelection.entries ? Array.from(imageBeforeSelection.entries()) : [],
    '搜索后清除搜索并返回调味料时图片路径必须稳定'
  )

  const searchCases = [
    ['ing_honey', ['蜂蜜', '蜜糖']],
    ['ing_olive_oil', ['橄榄油', '初榨橄榄油']],
    ['ing_scallion', ['大葱', '葱']],
    ['ing_sweetener', ['代糖', '甜味剂']],
    ['ing_unsweetened_soy_milk', ['无糖豆浆', '无糖豆奶']]
  ]
  for (const [id, queries] of searchCases) {
    for (const query of queries) {
      const matches = await ingredientService.searchIngredients(query)
      assert(matches.some((item) => item.id === id), `${id} 必须能通过“${query}”搜索到`)
    }
  }
  for (const query of ['小葱', '香葱']) {
    const matches = await ingredientService.searchIngredients(query)
    assert(matches.some((item) => item.id === 'ing_green_onion'), `“${query}”必须匹配正式名称为香葱的食材`)
  }

  for (const id of missingImageIds) {
    assert.equal(getFoodIngredientImage(id), '', `${id} 不得生成不存在的 food 图片路径`)
  }

  const sameImageCard = {
    data: { imageLoaded: true, imageFailed: false },
    setData(next) { Object.assign(this.data, next) }
  }
  card.observers.image.call(sameImageCard, '/packages/food/assets/ingredients/ing_sesame_oil.png', '/packages/food/assets/ingredients/ing_sesame_oil.png')
  assert.deepEqual(sameImageCard.data, { imageLoaded: true, imageFailed: false }, '同一图片路径的列表重渲染不得重置其他卡片的加载状态')
  const changedImageCard = {
    data: { imageLoaded: true, imageFailed: true },
    setData(next) { Object.assign(this.data, next) }
  }
  card.observers.image.call(changedImageCard, '/packages/food/assets/ingredients/ing_sesame_oil.png', '')
  assert.deepEqual(changedImageCard.data, { imageLoaded: false, imageFailed: false }, '仅实际换图时才重置该卡片的加载状态')
  const failedImageCard = {
    data: { imageLoaded: true, imageFailed: false },
    setData(next) { Object.assign(this.data, next) }
  }
  const unaffectedImageCard = {
    data: { imageLoaded: true, imageFailed: false },
    setData(next) { Object.assign(this.data, next) }
  }
  card.methods.onImageError.call(failedImageCard)
  assert.equal(failedImageCard.data.imageFailed, true, '单张图片失败必须标记该卡片')
  assert.equal(unaffectedImageCard.data.imageFailed, false, '单张图片失败不得影响其他卡片')
}

for (const id of missingImageIds) {
  assert(imageResolver.includes(`'${id}'`), `缺图 ID 必须由统一解析器处理：${id}`)
  assert(!fs.existsSync(path.join(foodRoot, `assets/ingredients/${id}.png`)), `不得伪造缺图资源：${id}`)
}
assert(ingredientsPage.includes("from '../../../../utils/ingredient-view'"), '食材页面必须使用统一 ViewModel 派生函数')
assert.match(cardWxml, /wx:if="\{\{image && !imageFailed\}\}"/, '无图片时不得渲染 image')
assert.match(cardWxml, /wx:if="\{\{!imageLoaded \|\| imageFailed\}\}"/, '无图片或加载失败时必须展示占位')
assert.match(cardTs, /onImageError\(\)[\s\S]*imageFailed: true/, '图片失败必须收敛到有限 fallback')
assert(!cardTs.includes('imageFailed: false\n    })\n  },\n\n    onImageError'), 'binderror 不得重置 fallback 并循环加载')

assert(!/ingredientById:\s*new Map|ingredientAliasMap:\s*new Map/.test(fridgeScan), 'Fridge Scan 初始 Page data 不得含复杂映射')
assert.match(fridgeScan, /let ingredientById = new Map<string, Ingredient>\(\)/, '食材映射必须为模块级逻辑状态')
assert.match(fridgeScan, /let ingredientAliasMap = new Map<string, Ingredient>\(\)/, '别名映射必须为模块级逻辑状态')
assert.match(fridgeScan, /ingredientAliasMap\.get\(normalizedName\)/, '别名查询功能必须保留')
assert.match(fridgeScan, /ingredientById\.get\(item\.ingredientId\)/, 'ID 查询功能必须保留')

assert(emptyStateWxml.includes('class="state-ornament-mark"'), 'empty-state 装饰节点必须具备显式 class')
assert(statusStateWxss.includes('.state-ornament-mark'), 'empty-state 装饰样式必须使用 class 选择器')
assert(!/\.state-ornament\s+text/.test(statusStateWxss), 'empty-state 不得使用标签选择器')
function wxssFiles(directory) {
  return fs.readdirSync(directory, { recursive: true })
    .filter((file) => file.endsWith('.wxss'))
    .map((file) => path.join(directory, file))
}

for (const file of [...wxssFiles(path.join(mini, 'components')), path.join(mini, 'styles/status-state.wxss')]) {
  const css = fs.readFileSync(file, 'utf8')
  for (const match of css.matchAll(/(?:^|})\s*([^{}]+)\{/gm)) {
    const selector = match[1].trim().replace(/:host/g, '')
    if (selector.startsWith('@keyframes') || selector === 'from' || selector === 'to') continue
    assert(!/#[-_a-zA-Z0-9]+|\[[^\]]+\]/.test(selector), `组件共享 WXSS 不得使用 ID 或属性选择器：${file}`)
    assert(!/(^|[\s>+~])([a-z][\w-]*)(?=[\s>+~.:#\[]|$)/.test(selector), `组件共享 WXSS 不得使用标签选择器：${file}`)
  }
}

runRuntimeAssertions()
  .then(() => {
    require.extensions['.ts'] = originalTsLoader
    console.log('food 运行时资源测试通过：真实服务搜索、ViewModel 重算、缺图占位、单卡图片状态隔离、Fridge Scan 映射与 empty-state WXSS 均符合约束。')
  })
  .catch((error) => {
    require.extensions['.ts'] = originalTsLoader
    throw error
  })
