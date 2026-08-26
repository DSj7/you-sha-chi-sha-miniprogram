const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const mini = path.join(root, 'miniprogram')
const app = JSON.parse(fs.readFileSync(path.join(mini, 'app.json'), 'utf8'))
const expected = {
  'packages/food': ['pages/ingredients/index', 'pages/pantry/index', 'pages/fridge-scan/index'],
  'packages/recipes': ['pages/recipe-list/index', 'pages/recipe-detail/index', 'pages/cooking-mode/index'],
  'packages/ai': ['pages/ai-recommend/index', 'pages/ai-chat/index', 'pages/generated-recipe/index'],
  'packages/account': ['pages/favorites/index', 'pages/history/index', 'pages/shopping-list/index']
}
assert.deepEqual(app.pages, ['pages/index/index', 'pages/ranking/index', 'pages/profile/index'])
assert.deepEqual(Object.fromEntries(app.subPackages.map((item) => [item.root, item.pages])), expected)
const routes = new Set([...app.pages, ...app.subPackages.flatMap((pkg) => pkg.pages.map((page) => `${pkg.root}/${page}`))])
assert.equal(routes.size, 15)
for (const route of routes) assert(fs.existsSync(path.join(mini, `${route}.ts`)), `缺少页面：${route}`)

function files(directory, extension) { return fs.readdirSync(directory).filter((name) => name.endsWith(extension)).map((name) => path.join(directory, name)) }
const ingredients = files(path.join(mini, 'packages/food/assets/ingredients'), '.png')
const recipes = files(path.join(mini, 'packages/recipes/assets/recipes'), '.jpg')
const thumbs = files(path.join(mini, 'assets/recipe-thumbs'), '.jpg')
assert.equal(ingredients.length, 133)
assert.equal(recipes.length, 50)
assert.equal(thumbs.length, 50)
assert(fs.existsSync(path.join(mini, 'assets/images/recipe-placeholder.png')))
for (const file of [...ingredients, ...recipes, ...thumbs]) assert(fs.statSync(file).size > 0, `空资源：${file}`)
for (const file of ingredients) {
  const signature = fs.readFileSync(file).subarray(0, 8).toString('hex')
  assert.equal(signature, '89504e470d0a1a0a', `食材图片不是有效 PNG：${file}`)
}
const ingredientSource = fs.readFileSync(path.join(mini, 'mock/ingredients.ts'), 'utf8')
const ingredientIds = ingredientSource.match(/item\(\s*['\"]ing_[^'\"]+['\"]/g) || []
assert.equal(ingredientIds.length, 138, '138 个 mock 食材必须完整保留')
const missingImageIds = ['ing_honey', 'ing_olive_oil', 'ing_scallion', 'ing_sweetener', 'ing_unsweetened_soy_milk']
const imageResolver = fs.readFileSync(path.join(mini, 'utils/recipe-image.ts'), 'utf8')
for (const id of missingImageIds) {
  assert(imageResolver.includes(`'${id}'`), `缺图食材必须由统一图片解析器处理：${id}`)
  assert(!fs.existsSync(path.join(mini, `packages/food/assets/ingredients/${id}.png`)), `缺图食材不应伪造资源：${id}`)
}
assert(imageResolver.includes('/packages/food/assets/ingredients/${ingredientId}.png'), '有图食材必须继续使用 food 分包资源')
const thumbBytes = thumbs.reduce((total, file) => total + fs.statSync(file).size, 0)
assert(thumbBytes <= 450 * 1024, `缩略图超限：${thumbBytes}`)
const source = fs.readdirSync(mini, { recursive: true }).filter((file) => /\.(ts|wxml)$/.test(file)).map((file) => fs.readFileSync(path.join(mini, file), 'utf8')).join('\n')
assert(!/[\x27\x22`]\/pages\/(?:ingredients|pantry|fridge-scan|recipe-list|recipe-detail|cooking-mode|ai-recommend|ai-chat|generated-recipe|favorites|history|shopping-list)\/index/.test(source), '存在旧页面路由')
assert(!source.includes('wx.getSystemInfoSync('), '生产源码不得调用废弃的 getSystemInfoSync')
console.log(`V3.5.2 分包/资源校验通过：缩略图 ${thumbBytes} B`)
