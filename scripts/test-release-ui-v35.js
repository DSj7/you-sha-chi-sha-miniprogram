const assert = require('assert')
const fs = require('fs')
const path = require('path')
const ts = require('typescript')

const root = path.resolve(__dirname, '..')
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8')
const expect = (source, pattern, message) => assert(pattern.test(source), message)
const cssRule = (source, selector) => {
  const match = source.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([\\s\\S]*?)\\}`, 'm'))
  assert(match, `缺少样式规则：${selector}`)
  return match[1]
}

function testHomeLayoutContract() {
  const wxml = read('miniprogram/pages/index/index.wxml')
  const wxss = read('miniprogram/pages/index/index.wxss')
  const app = JSON.parse(read('miniprogram/app.json'))
  const content = cssRule(wxss, '.home-content')
  const fixedHeader = cssRule(wxss, '.home-fixed-header')
  const toolsStart = wxml.indexOf('<view class="tools-grid">')
  const tools = toolsStart < 0 ? null : wxml.slice(toolsStart)

  expect(wxml, /<view class="home-content"(?:\s|>)/, '首页必须存在实际内容区域 .home-content')
  expect(content, /padding-bottom\s*:\s*calc\(128rpx\s*\+\s*env\(safe-area-inset-bottom\)\)/, '底部补偿必须在 .home-content 同时考虑 TabBar 与安全区')
  assert(!/padding-bottom\s*:/.test(cssRule(wxss, '.home-page')), '无效外层 .home-page 不得承担底部补偿')
  assert.strictEqual((content.match(/safe-area-inset-bottom/g) || []).length, 1, '安全区不得在内容补偿中重复计算')
  assert(!/padding-bottom\s*:\s*[^;]*(?:[3-9]\d{2}|\d{4,})rpx/.test(content), '底部补偿不得是异常巨大的硬编码空白')
  assert(tools && wxml.indexOf('<view class="home-content"') < toolsStart, '快捷工具区必须位于首页内容流中')
  expect(tools, />拍照入库</, '快捷工具必须包含拍照入库')
  expect(tools, />管理冰箱</, '快捷工具必须包含管理冰箱')
  assert(!/AI 做菜助手|goToCookingAgent|cooking-agent/.test(tools), '快捷工具不得包含 cooking agent 入口')
  expect(cssRule(wxss, '.tools-grid'), /grid-template-columns\s*:\s*repeat\(2\s*,\s*minmax\(0\s*,\s*1fr\)\)/, '快捷工具必须为两列网格')
  const small = wxss.match(/@media\s*\(max-width\s*:\s*340px\)\s*\{([\s\S]*)$/)
  assert(small && !/\.tools-grid\s*\{[^}]*grid-template-columns\s*:\s*1/.test(small[1]), '320px 下快捷工具仍须两列')
  assert(!/overflow-x\s*:\s*(?:scroll|auto)/.test(wxss), '页面不得配置横向滚动')
  assert(app.tabBar && Array.isArray(app.tabBar.list) && app.tabBar.list.length > 0, 'native TabBar 配置必须存在')
  expect(fixedHeader, /position\s*:\s*fixed/, '顶部导航必须保持固定')
  expect(fixedHeader, /z-index\s*:\s*10/, '顶部导航必须保持正确层级')
  expect(fixedHeader, /background\s*:\s*#F4F7F3/, '顶部导航必须有不透明背景')
}

function testHomeInventoryRecommendationContract() {
  const tsSource = read('miniprogram/pages/index/index.ts')
  const wxml = read('miniprogram/pages/index/index.wxml')
  expect(tsSource, /if\s*\(activePantryItems\.length\s*===\s*0\)\s*\{[\s\S]*?recipes:\s*\[\][\s\S]*?hasPrimaryRecipe:\s*false[\s\S]*?primaryRecipeReady:\s*false[\s\S]*?primaryRecommendationReason:\s*''/, '无库存分支必须清空推荐 ViewModel')
  expect(tsSource, /if\s*\(!this\.data\.primaryRecipeReady\)\s*return;[\s\S]*?this\.data\.recipes\[0\]/, '无库存时开始做必须在读取主菜谱前保护')
  expect(wxml, /wx:elif="\{\{pantryItemCount > 0 && hasPrimaryRecipe && recipes\.length > 0\}\}"/, '推荐区域必须同时受库存、ready 主推荐和有效数组保护')
  expect(wxml, /wx:if="\{\{primaryRecipeReady\}\}" class="section-title">今晚首选/, '完全可做菜才可显示今晚首选')
  expect(wxml, /wx:else class="section-title">还差一点就能做/, '部分匹配菜谱必须使用清晰的缺少食材语义')
  expect(wxml, /wx:if="\{\{primaryRecipeReady\}\}" class="primary-recipe-action" catchtap="goToHotRecipe">开始做/, '开始做必须仅在主菜谱可做时渲染')
  expect(wxml, /wx:else class="primary-recipe-action" data-id="\{\{recipes\[0\]\.id\}\}" catchtap="onRecipeTap">查看菜谱/, '部分匹配菜谱必须提供查看菜谱操作')
}

function testProfileContract() {
  const wxml = read('miniprogram/pages/profile/index.wxml')
  const wxss = read('miniprogram/pages/profile/index.wxss')
  const card = cssRule(wxss, '.profile-card')
  assert(/class="profile-card"/.test(wxml), 'Profile 顶部档案卡必须存在')
  expect(card, /background\s*:\s*linear-gradient\([^;]+#214C3A[^;]+#18392C/, '档案卡必须使用深色基础渐变背景')
  assert(!/background-image\s*:/.test(card), '档案卡不得依赖 background-image')
  assert(!/#(?:fff|fefefe|fdfdfd|fafafa)/i.test(card), '档案卡背景不得接近纯白')
  for (const selector of ['.nickname', '.slogan', '.sync-pill', '.profile-stat-value', '.profile-stat-label']) {
    const rule = cssRule(wxss, selector)
    assert(/color\s*:/.test(rule), `${selector} 必须声明高对比文字颜色`)
    assert(!/color\s*:\s*(?:#fff(?:fff)?(?![0-9a-f])|rgba\(255[^)]*,\s*0(?:\.[0-4])?\))/i.test(rule), `${selector} 不得在深色卡片使用低对比颜色`)
  }
  expect(wxml, /\{\{favoriteCount\}\}|\{\{historyCount\}\}|\{\{selectedCount\}\}/, '档案卡统计字段必须允许空数据展示 0')
  expect(card, /flex-wrap\s*:\s*wrap/, '档案卡结构应紧凑容纳统计，避免无意义大面积空白')
  for (const [label, handler] of [['我的收藏', 'goToFavorites'], ['浏览历史', 'goToHistory'], ['购物清单', 'goToShoppingList'], ['反馈历史', 'goToFeedbackHistory']]) {
    expect(wxml, new RegExp(`bindtap="${handler}"[\\s\\S]*?>${label}</`), `原入口不得删除：${label}`)
  }

  const grid = cssRule(wxss, '.management-grid')
  const entry = cssRule(wxss, '.management-entry')
  expect(wxml, /class="management-entry pantry-management" bindtap="goToPantry"[\s\S]*?>我的冰箱</, '我的冰箱必须保留原 bindtap')
  expect(wxml, /class="management-entry preference-management" bindtap="goToPreferences"[\s\S]*?>饮食偏好</, '饮食偏好必须保留原 bindtap')
  expect(grid, /grid-template-columns\s*:\s*repeat\(2\s*,\s*minmax\(0\s*,\s*1fr\)\)/, '厨房管理必须是双列容器')
  expect(entry, /min-width\s*:\s*0/, '双卡宽度必须同级且可收缩')
  expect(cssRule(wxss, '.management-desc'), /-webkit-line-clamp\s*:\s*2/, '双卡描述必须限制为最多两行')
  const small = wxss.match(/@media\s*\(max-width\s*:\s*340px\)\s*\{([\s\S]*)$/)
  assert(small && /\.management-grid\s*\{[^}]*gap\s*:\s*12rpx/.test(small[1]) && !/\.management-grid\s*\{[^}]*grid-template-columns\s*:\s*1/.test(small[1]), '320px 下双卡须保持两列并缩小间距')
  assert(!/navigateTo|redirectTo|switchTab/.test(wxml), 'Profile 双卡不得新增页面路由')
}

function installPantryPage() {
  require.extensions['.ts'] = (module, filename) => {
    const source = fs.readFileSync(filename, 'utf8')
    const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: filename }).outputText
    module._compile(output, filename)
  }
  let definition
  const previousPage = global.Page
  global.Page = (page) => { definition = page }
  const pagePath = path.join(root, 'miniprogram/packages/food/pages/pantry/index.ts')
  delete require.cache[require.resolve(pagePath)]
  require(pagePath)
  global.Page = previousPage
  assert(definition, 'Pantry 页面必须注册 Page')
  const instance = Object.assign({}, definition, { data: structuredClone(definition.data), rawItems: [] })
  instance.setData = (patch) => Object.assign(instance.data, patch)
  return instance
}

function dateOffset(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
function pantryItem(id, name, days, addedAt = Date.now()) {
  return { id, ingredientId: 'ing_tomato', name, quantity: 1, unit: '个', expireDate: dateOffset(days), note: '', status: 'active', addedAt, updatedAt: addedAt }
}
function setFilter(page, value) { page.onExpiryFilterTap.call(page, { currentTarget: { dataset: { value } } }) }

function testPantryBehavior() {
  const page = installPantryPage()
  const inventory = [pantryItem('later', '番茄', 9, 1), pantryItem('soon', '鸡蛋', 8, 2)]
  page.rawItems = []
  page.renderItems.call(page)
  assert.strictEqual(page.data.emptyState, 'inventory')
  assert.strictEqual(page.data.count, 0)
  page.openAddForm.call(page)
  assert.strictEqual(page.data.formVisible, true, '真实空库存的添加食材操作必须进入原添加流程')

  page.rawItems = structuredClone(inventory)
  page.data.formVisible = false
  page.data.query = '不存在'
  page.data.expiryFilter = 'all'
  page.renderItems.call(page)
  assert.strictEqual(page.data.emptyState, 'search')
  assert.strictEqual(page.data.count, 2, '搜索无结果不得篡改真实库存数量')
  assert.strictEqual(page.data.items.length, 0)
  page.onClearSearch.call(page)
  assert.strictEqual(page.data.query, '')
  assert.strictEqual(page.data.items.length, 2, '清除搜索后必须立即恢复列表')
  assert.strictEqual(page.data.items[0].id, 'soon', '清除搜索后必须保留原有到期排序')

  for (const [filter, state] of [['today', 'today'], ['tomorrow', 'tomorrow'], ['three-days', 'three-days']]) {
    page.data.query = ''
    setFilter(page, filter)
    assert.strictEqual(page.data.emptyState, state, `${filter} 空状态必须正确区分`)
    assert.strictEqual(page.data.count, 2, `${filter} 空状态不得把 Pantry 总量改为 0`)
    assert.strictEqual(page.rawItems.length, 2, `${filter} 空状态不得删除原 Pantry 数据`)
    page.onClearExpiryFilter.call(page)
    assert.strictEqual(page.data.expiryFilter, 'all')
    assert.strictEqual(page.data.items.length, 2, '查看全部后必须恢复列表')
  }
  page.data.query = ''
  page.data.expiryFilter = 'all'
  page.rawItems = structuredClone(inventory)
  page.renderItems.call(page)
  assert.strictEqual(page.data.emptyState, 'none')
  for (const method of ['onEditTap', 'onMarkUsed', 'onDeleteTap', 'openAddForm']) assert.strictEqual(typeof page[method], 'function', `Pantry 必须保留方法：${method}`)
}

function testPantryMarkupContract() {
  const tsSource = read('miniprogram/packages/food/pages/pantry/index.ts')
  const wxml = read('miniprogram/packages/food/pages/pantry/index.wxml')
  const expected = [
    ['inventory', '冰箱里还没有食材', '添加食材', 'openAddForm'],
    ['search', '没有找到相关食材', '清除搜索', 'onClearSearch'],
    ['today', '今天没有到期食材', '查看全部', 'onClearExpiryFilter'],
    ['tomorrow', '明天没有到期食材', '查看全部', 'onClearExpiryFilter'],
    ['three-days', '未来 3 天没有到期食材', '查看全部', 'onClearExpiryFilter'],
    ['category', '没有符合条件的食材', '查看全部', 'onClearExpiryFilter']
  ]
  for (const [state, title, action, handler] of expected) {
    const block = new RegExp(`emptyState === '${state}'[\\s\\S]*?title="${title}"[\\s\\S]*?action-text="${action}"[\\s\\S]*?bind:actiontap="${handler}"`)
    expect(wxml, block, `${state} 空状态必须绑定正确文案与恢复操作`)
  }
  for (const method of ['onClearSearch', 'onClearExpiryFilter', 'renderItems']) expect(tsSource, new RegExp(`${method}\\s*\\(`), `Pantry 必须实现 ${method}`)
}

function testDeprecatedApiAndErrorStateContract() {
  const appTs = read('miniprogram/app.ts')
  const homeTs = read('miniprogram/pages/index/index.ts')
  const errorWxml = read('miniprogram/components/error-state/index.wxml')
  const errorWxss = read('miniprogram/components/error-state/index.wxss')

  assert(!/wx\.getSystemInfoSync\s*\(/.test(appTs), 'app 正常路径不得调用已废弃的 getSystemInfoSync')
  assert(!/wx\.getSystemInfoSync\s*\(/.test(homeTs), '首页正常路径不得调用已废弃的 getSystemInfoSync')
  expect(appTs, /getWindowInfo\s*\(\)/, 'app 必须使用窗口信息 API')
  expect(homeTs, /getWindowInfo\s*\(\)/, '首页必须使用窗口信息 API')
  expect(appTs, /windowHeight|safeArea|statusBarHeight/, 'app 必须保留窗口与安全区计算字段')
  expect(homeTs, /statusBarHeight/, '首页必须保留状态栏高度计算')
  expect(homeTs, /navBarHeight/, '首页必须保留导航栏高度计算')
  assert(!/console\.warn|console\.error\s*=/.test(`${appTs}\n${homeTs}`), '不得通过覆盖 console 警告隐藏问题')
  const selectors = Array.from(errorWxss.matchAll(/(?:^|\})\s*([^{}]+)\{/g))
    .flatMap((match) => match[1].split(',').map((selector) => selector.trim()))
  assert(selectors.length > 0 && selectors.every((selector) => /^\.[\w-]+(?:::[\w-]+)?$/.test(selector)), 'error-state WXSS 不得使用不支持的标签、ID、属性或复杂后代选择器')
  expect(errorWxml, /<text class="state-ornament-mark"><\/text>/, 'error-state 装饰节点必须具有语义 class')
  expect(errorWxss, /\.state-ornament-mark\s*\{/, 'error-state 装饰 class 必须有对应样式')
  expect(errorWxml, /bindtap="onActionTap"/, '错误状态主重试事件必须保留')
}

try {
  testHomeLayoutContract()
  testHomeInventoryRecommendationContract()
  testProfileContract()
  testPantryMarkupContract()
  testDeprecatedApiAndErrorStateContract()
  testPantryBehavior()
  console.log('V3.5 发布 UI 测试通过：首页安全区、Profile 档案卡/双卡、Pantry 空状态与恢复行为。')
} catch (error) {
  console.error(error)
  process.exit(1)
}
