const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const app = JSON.parse(read('miniprogram/app.json'))
const wxml = read('miniprogram/pages/index/index.wxml')
const wxss = read('miniprogram/pages/index/index.wxss')
const ts = read('miniprogram/pages/index/index.ts')

const subPackages = app.subPackages || app.subpackages || []
const registeredPages = [
  ...app.pages,
  ...subPackages.flatMap((subpackage) => subpackage.pages.map((page) => `${subpackage.root}/${page}`))
]
const registeredRoutes = new Set(registeredPages.map((page) => `/${page}`))

assert.deepEqual(app.pages, ['pages/index/index', 'pages/ranking/index', 'pages/profile/index'])
assert.deepEqual(subPackages.map((subpackage) => subpackage.root), ['packages/food', 'packages/recipes', 'packages/ai', 'packages/account'])
assert.equal(registeredPages.length, 15)
assert.equal(registeredRoutes.size, 15, '页面不能重复注册')
assert.equal(app.tabBar.color, '#5F5A50'); assert.equal(app.tabBar.selectedColor, '#167A48'); assert.equal(app.tabBar.backgroundColor, '#F7F8F5'); assert.equal(app.tabBar.list.length, 3)
assert.match(wxml, /<error-state/); assert.match(wxml, /availableRecipeCount/); assert.match(wxml, /binderror="onImageError"/)
assert.doesNotMatch(`${wxml}\n${ts}`, /cooking-agent|goToCookingAgent|AI 做菜助手|first-user-flow/i)
assert.doesNotMatch(wxml, /&gt;|&lt;|&amp;|�/); assert.match(wxss, /position:\s*fixed/); assert.match(wxss, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/)
for (const page of registeredPages) for (const extension of ['ts', 'wxml', 'wxss', 'json']) assert(fs.existsSync(path.join(root, 'miniprogram', `${page}.${extension}`)), `missing ${extension} page file: ${page}`)
for (const item of app.tabBar.list) assert(app.pages.includes(item.pagePath), `TabBar 页面必须位于主包：${item.pagePath}`)
for (const page of subPackages.flatMap((subpackage) => subpackage.pages)) assert(!app.tabBar.list.some((item) => item.pagePath === page), `TabBar 页面不能位于分包：${page}`)
const files = []
function collect(directory) { for (const entry of fs.readdirSync(directory, { withFileTypes: true })) { const full = path.join(directory, entry.name); entry.isDirectory() ? collect(full) : files.push(full) } }
collect(path.join(root, 'miniprogram'))
for (const file of files.filter((file) => /\.(ts|wxml)$/.test(file))) {
  const source = fs.readFileSync(file, 'utf8')
  for (const match of source.matchAll(/\/(packages\/[a-z0-9-]+\/pages\/[a-z0-9-]+\/index|pages\/(?:index|ranking|profile)\/index)/g)) {
    assert(registeredRoutes.has(`/${match[1]}`), `unregistered route ${match[1]} in ${path.relative(root, file)}`)
  }
  assert.doesNotMatch(source, /['"`]\/pages\/(?:ingredients|pantry|fridge-scan|recipe-list|recipe-detail|cooking-mode|ai-recommend|ai-chat|generated-recipe|favorites|history|shopping-list)\/index/, `old route in ${path.relative(root, file)}`)
}
for (const route of ['/packages/food/pages/ingredients/index', '/packages/food/pages/pantry/index', '/packages/food/pages/fridge-scan/index', '/packages/recipes/pages/recipe-list/index', '/packages/recipes/pages/recipe-detail/index', '/packages/recipes/pages/cooking-mode/index', '/packages/ai/pages/ai-recommend/index', '/packages/ai/pages/ai-chat/index', '/packages/ai/pages/generated-recipe/index', '/packages/account/pages/favorites/index', '/packages/account/pages/history/index', '/packages/account/pages/shopping-list/index']) assert(registeredRoutes.has(route))
for (const handler of [...wxml.matchAll(/bind(?:tap|error|:actiontap)="([A-Za-z0-9_]+)"/g)].map((match) => match[1])) assert.match(ts, new RegExp(`\\b${handler}\\b`), `missing handler: ${handler}`)
console.log('test-home-ui-v31: UI and route closure checks passed')
