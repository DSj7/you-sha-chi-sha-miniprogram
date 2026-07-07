# 有啥吃啥 - 基础版开发计划

## 1. 当前项目检查结果

检查时间：2026-07-03

当前工作目录：`D:\XCX`

### 1.1 项目结构

当前目录在检查时基本为空，仅在本阶段创建了：

```text
D:\XCX
└─ docs
   └─ BASE_PLAN.md
```

未检查到微信小程序原生项目常见目录与文件，例如：

```text
app.json
app.ts
app.wxss
project.config.json
tsconfig.json
miniprogram/
pages/
components/
services/
models/
utils/
mock/
```

结论：当前项目尚未完成微信小程序初始化。基础版开发前，需要先创建原生小程序工程骨架。

### 1.2 app.json 检查

检查结果：未找到 `app.json`。

后续需要创建并配置：

- `pages`：注册首页、食材页、菜谱详情页。
- `window`：配置导航栏、背景色、文字颜色。
- `style`：建议使用微信小程序新版组件样式。
- `sitemapLocation`：指向 `sitemap.json`。

### 1.3 project.config.json 检查

检查结果：未找到 `project.config.json`。

后续需要创建并配置：

- `compileType: "miniprogram"`
- `setting.useCompilerPlugins` 启用 TypeScript。
- `miniprogramRoot` 根据实际目录选择，建议基础版使用项目根目录或 `miniprogram/` 目录，两者二选一后保持一致。
- `appid` 开发初期可使用测试号或占位值。

### 1.4 TypeScript 配置检查

检查结果：未找到 `tsconfig.json`，也未检查到现有 `.ts` 源码文件。

后续需要创建并配置：

- `target`：建议 `ES2020` 或符合微信开发者工具编译能力的版本。
- `module`：建议 `CommonJS`。
- `strict`：建议开启，基础版可以逐步收紧。
- `typeRoots` 或 `types`：引入微信小程序类型定义。
- 路径别名：如 `@/services/*`、`@/models/*`，如微信工具链支持稳定再启用。

## 2. UI 参考图检查结果

用户提供的参考图路径：

```text
docs/ui-reference/home.jpg
docs/ui-reference/ingredients.jpg
docs/ui-reference/recipe-detail.jpg
```

实际检查结果：`docs/ui-reference` 目录已存在，三张参考图均已读取：

- `home.jpg`
- `ingredients.jpg`
- `recipe-detail.jpg`

### 2.1 首页参考图 `home.jpg`

视觉结构：

- 顶部为暖橙色品牌导航区，状态栏、标题和微信胶囊按钮统一压在橙色背景上。
- 首屏英雄区使用大幅菜品图和米白渐变背景，左侧突出标题“今天家里有什么？”，右侧展示食物。
- 搜索栏为白色大圆角胶囊，带柔和阴影，右侧是橙色圆角“搜索”按钮。
- “常用食材”模块使用白色圆角容器，内部是横向胶囊食材标签。
- 功能入口为 4 个卡片：选择食材、热门榜单、今日推荐、上传菜谱。主入口卡片使用橙色强调，其余卡片使用浅色柔和底色。
- 热门菜谱采用双列卡片，图片在上、标题和描述在中、评分与收藏操作在下。
- 底部 tabBar 为白底，选中态使用橙色图标和文字。

颜色：

- 主色为高饱和暖橙，接近 `#F47B20` 到 `#FF6A2A`。
- 背景为浅米白，接近 `#FFF7EA`。
- 卡片为纯白或微暖白。
- 正文深棕黑，接近 `#2F241D`。
- 次级文字为灰棕色，接近 `#8C7766`。
- 成功或标签辅助色使用浅绿色。

圆角与阴影：

- 搜索栏和食材标签使用胶囊圆角。
- 功能卡片和菜谱卡片使用大圆角，约 `28rpx` 到 `36rpx`。
- 阴影柔和，主要表现为浅棕色低透明度投影。

间距：

- 页面左右边距约 `32rpx`。
- 模块间距约 `32rpx` 到 `48rpx`。
- 卡片内部留白较充足，文字层级清晰。

### 2.2 食材页参考图 `ingredients.jpg`

视觉结构：

- 顶部为暖橙色导航栏，左侧返回按钮，中间标题“选择食材”。
- 主体白色内容区从导航栏下方开始，顶部边缘有大圆角过渡。
- 顶部搜索区由白色搜索框和右侧“清空”按钮组成。
- 左侧是垂直分类导航，包含常用、蔬菜、肉类、蛋类、豆制品、海鲜、主食、水果。
- 右侧是食材列表，两列网格排布，每个食材为白色圆角胶囊卡片，包含食材图、名称和加号或选中图标。
- 选中态使用浅橙底、橙色描边和橙色对勾。
- 底部固定操作栏展示“已选 N 种食材”、已选食材小标签，以及橙色主按钮“查看能做啥”。

颜色：

- 导航和主按钮延续暖橙色。
- 左侧选中分类使用橙色文字、橙色图标和左侧短竖条。
- 未选分类使用米白底和灰棕文字。
- 食材卡片使用白底，边框很淡。

圆角与阴影：

- 搜索框、清空按钮、食材卡片、底部按钮都为大圆角或胶囊形态。
- 食材卡片有轻微阴影，层级柔和，不使用强边框。

间距：

- 左侧分类宽度固定，右侧内容自适应。
- 食材卡片横向和纵向间距稳定，适合小程序滚动列表。
- 底部安全区需要预留，避免主按钮贴近系统手势区域。

### 2.3 菜谱详情参考图 `recipe-detail.jpg`

视觉结构：

- 顶部为暖橙色导航栏，左侧圆形返回按钮，中间标题“菜谱详情”。
- 顶部大图为全宽菜品图，直接承接导航区。
- 菜品信息卡片覆盖在图片下方，白色大圆角，包含分类标签、菜名、烹饪时间、难度、评分和标签。
- 食材清单为独立白色卡片，标题左侧有橙色短竖线，右侧显示食材数量和箭头。
- 食材以 3 列小卡片展示，包含图标、名称和用量。
- 步骤区为独立白色卡片，标题同样使用橙色短竖线。
- 步骤列表左侧为橙色圆形序号，右侧可搭配步骤图片。

颜色：

- 主色仍为暖橙，承担导航、图标、步骤序号和强调信息。
- 卡片背景为白色，页面背景为浅米白。
- 标签使用浅绿色和浅橙色做轻量分类。

圆角与阴影：

- 信息主卡片圆角最大，约 `32rpx` 到 `40rpx`。
- 内容分区卡片使用大圆角和轻阴影。
- 步骤图片使用中等圆角。

间距：

- 详情页分区间距约 `24rpx` 到 `32rpx`。
- 信息卡片内部指标区使用三等分布局，中间有细分割线。
- 食材网格和步骤列表都需要固定行高，避免内容跳动。

### 2.4 基础版视觉原则

基础版应按参考图统一以下规则：

- 主色使用暖橙：当前全局变量采用 `#F47B20`。
- 页面背景使用浅米白：当前全局变量采用 `#FFF7EA`。
- 正文使用深棕黑，弱信息使用灰棕色。
- 卡片统一使用白色、大圆角、柔和浅棕阴影。
- 页面左右安全边距使用 `32rpx`。
- 模块间距使用 `32rpx` 到 `48rpx`。
- 食材标签、搜索框、主按钮优先使用胶囊圆角。
- 首页菜谱卡片使用双列结构，图片比例保持稳定。
- 食材页采用左侧分类 + 右侧两列食材卡 + 底部固定操作栏。
- 详情页采用顶部大图 + 悬浮信息卡 + 分区内容卡。
- 页面底部固定操作区必须适配 `env(safe-area-inset-bottom)`。
- 页面顶部如果自定义导航，需要使用状态栏高度预留，避免内容进入系统状态栏。

## 3. 基础版产品范围

项目名称：有啥吃啥

定位：根据用户当前拥有的食材，使用本地 Mock 数据推荐可做菜谱。

基础版只做闭环，不接入真实 AI、不接入后端、不做用户登录。

基础版核心路径：

1. 用户进入首页，看到推荐菜谱和入口。
2. 用户进入食材页，添加或选择已有食材。
3. 系统通过 Service 层读取本地 Mock 菜谱数据。
4. Service 根据用户食材计算匹配结果。
5. 首页展示推荐菜谱。
6. 用户进入菜谱详情，查看食材、步骤和匹配说明。

## 4. 建议目录结构

基础版建议使用微信小程序原生目录结构：

```text
D:\XCX
├─ app.json
├─ app.ts
├─ app.wxss
├─ project.config.json
├─ project.private.config.json
├─ sitemap.json
├─ tsconfig.json
├─ pages
│  ├─ home
│  │  ├─ index.json
│  │  ├─ index.wxml
│  │  ├─ index.wxss
│  │  └─ index.ts
│  ├─ ingredients
│  │  ├─ index.json
│  │  ├─ index.wxml
│  │  ├─ index.wxss
│  │  └─ index.ts
│  └─ recipe-detail
│     ├─ index.json
│     ├─ index.wxml
│     ├─ index.wxss
│     └─ index.ts
├─ components
│  ├─ recipe-card
│  ├─ ingredient-chip
│  ├─ empty-state
│  └─ section-title
├─ models
│  ├─ ingredient.ts
│  ├─ recipe.ts
│  └─ recommendation.ts
├─ services
│  ├─ ingredientService.ts
│  ├─ recipeService.ts
│  └─ recommendationService.ts
├─ mock
│  ├─ ingredients.ts
│  └─ recipes.ts
├─ utils
│  ├─ matchRecipe.ts
│  ├─ format.ts
│  └─ storage.ts
└─ styles
   └─ tokens.wxss
```

规则：页面不能直接读取 `mock/` 文件，所有页面数据必须通过 `services/` 获取。

## 5. 页面规划

### 5.1 首页 `pages/home`

职责：

- 展示项目主入口。
- 展示当前已选食材摘要。
- 展示推荐菜谱列表。
- 提供进入食材页的入口。
- 点击菜谱进入详情页。

数据来源：

- `ingredientService.getSelectedIngredients()`
- `recommendationService.getRecommendedRecipes(selectedIngredientIds)`

基础状态：

- 无食材状态。
- 有食材但无匹配菜谱状态。
- 推荐菜谱列表状态。
- 加载状态和错误状态。

### 5.2 食材页 `pages/ingredients`

职责：

- 展示可选食材。
- 支持按分类查看。
- 支持选择、取消选择食材。
- 支持保存当前选择。

数据来源：

- `ingredientService.getAllIngredients()`
- `ingredientService.getSelectedIngredients()`
- `ingredientService.saveSelectedIngredients(ids)`

基础状态：

- 未选择状态。
- 已选择状态。
- 分类切换状态。
- 保存成功反馈。

### 5.3 菜谱详情页 `pages/recipe-detail`

职责：

- 展示菜谱图片、名称、简介。
- 展示用时、难度、匹配度。
- 展示所需食材。
- 标出用户已有和缺少的食材。
- 展示做法步骤。

数据来源：

- `recipeService.getRecipeById(id)`
- `ingredientService.getSelectedIngredients()`
- `recommendationService.getRecipeMatch(recipeId, selectedIngredientIds)`

基础状态：

- 正常详情状态。
- 找不到菜谱状态。
- 参数缺失状态。

## 6. 组件规划

### 6.1 `components/recipe-card`

用于首页推荐列表。

Props：

- `recipe`
- `matchRate`
- `missingCount`

事件：

- `tap`：跳转详情。

### 6.2 `components/ingredient-chip`

用于食材页和详情页食材展示。

Props：

- `ingredient`
- `selected`
- `disabled`
- `variant`：`selectable | owned | missing`

事件：

- `toggle`：选择或取消。

### 6.3 `components/empty-state`

用于首页、列表和详情异常状态。

Props：

- `title`
- `description`
- `actionText`

事件：

- `actiontap`

### 6.4 `components/section-title`

用于详情页和首页分区标题。

Props：

- `title`
- `extra`

## 7. 数据模型规划

### 7.1 Ingredient

```ts
export interface Ingredient {
  id: string
  name: string
  category: IngredientCategory
  icon?: string
  aliases?: string[]
}
```

### 7.2 IngredientCategory

```ts
export type IngredientCategory =
  | 'vegetable'
  | 'meat'
  | 'seafood'
  | 'egg_dairy'
  | 'staple'
  | 'seasoning'
  | 'other'
```

### 7.3 Recipe

```ts
export interface Recipe {
  id: string
  name: string
  description: string
  image: string
  cookingTimeMinutes: number
  difficulty: 'easy' | 'medium' | 'hard'
  ingredientIds: string[]
  optionalIngredientIds?: string[]
  seasonings?: string[]
  steps: RecipeStep[]
  tags: string[]
}
```

### 7.4 RecipeStep

```ts
export interface RecipeStep {
  order: number
  text: string
}
```

### 7.5 RecipeRecommendation

```ts
export interface RecipeRecommendation {
  recipe: Recipe
  matchedIngredientIds: string[]
  missingIngredientIds: string[]
  matchRate: number
}
```

## 8. Service 规划

### 8.1 `ingredientService`

职责：

- 获取全部 Mock 食材。
- 获取已选择食材。
- 保存已选择食材。
- 按分类聚合食材。

建议方法：

```ts
getAllIngredients(): Promise<Ingredient[]>
getIngredientsByCategory(): Promise<Record<IngredientCategory, Ingredient[]>>
getSelectedIngredients(): Promise<Ingredient[]>
saveSelectedIngredients(ids: string[]): Promise<void>
```

### 8.2 `recipeService`

职责：

- 获取全部 Mock 菜谱。
- 按 ID 获取菜谱详情。

建议方法：

```ts
getAllRecipes(): Promise<Recipe[]>
getRecipeById(id: string): Promise<Recipe | null>
```

### 8.3 `recommendationService`

职责：

- 根据已选食材计算推荐菜谱。
- 计算单个菜谱匹配结果。
- 隔离推荐算法，方便后续替换为 AI 推荐。

建议方法：

```ts
getRecommendedRecipes(selectedIngredientIds: string[]): Promise<RecipeRecommendation[]>
getRecipeMatch(recipeId: string, selectedIngredientIds: string[]): Promise<RecipeRecommendation | null>
```

后续 AI 升级时，页面不需要感知数据来源变化，只替换或扩展 `recommendationService`。

## 9. 工具函数规划

### 9.1 `utils/matchRecipe.ts`

职责：

- 计算菜谱匹配率。
- 计算已拥有食材。
- 计算缺少食材。
- 对推荐结果排序。

建议方法：

```ts
calculateMatch(recipe: Recipe, selectedIngredientIds: string[]): RecipeRecommendation
sortRecommendations(items: RecipeRecommendation[]): RecipeRecommendation[]
```

### 9.2 `utils/storage.ts`

职责：

- 封装微信本地缓存。
- 统一处理 key 命名和默认值。

建议方法：

```ts
getStorageValue<T>(key: string, fallback: T): T
setStorageValue<T>(key: string, value: T): void
```

### 9.3 `utils/format.ts`

职责：

- 格式化用时、难度、匹配度。

建议方法：

```ts
formatCookingTime(minutes: number): string
formatDifficulty(difficulty: Recipe['difficulty']): string
formatMatchRate(rate: number): string
```

## 10. Mock 数据规划

### 10.1 `mock/ingredients.ts`

基础版建议准备 30 到 50 个常见食材，覆盖：

- 蔬菜。
- 肉类。
- 海鲜。
- 蛋奶。
- 主食。
- 调料。

### 10.2 `mock/recipes.ts`

基础版建议准备 12 到 20 道菜谱，覆盖：

- 低食材数量的快手菜。
- 家常主菜。
- 主食类。
- 素菜。
- 需要少量缺失食材也可展示的菜谱。

Mock 数据只允许被 Service 层导入。

## 11. 开发阶段规划

### 阶段 0：补齐参考图与项目初始化

工作内容：

- 将 `home.jpg`、`ingredients.jpg`、`recipe-detail.jpg` 放入 `docs/ui-reference/`。
- 重新分析参考图并更新本计划中的 UI 分析部分。
- 创建微信小程序原生项目基础文件。
- 配置 TypeScript 编译。
- 确定 `miniprogramRoot`。

测试方法：

- 使用微信开发者工具导入项目。
- 确认项目可以编译。
- 确认 TypeScript 文件可以正常参与构建。
- 确认三张参考图路径存在。

完成标准：

- `app.json`、`project.config.json`、`tsconfig.json` 均存在且配置一致。
- 微信开发者工具无基础配置错误。
- UI 参考图分析已补充到本文档。

### 阶段 1：数据模型、Mock 与 Service 层

工作内容：

- 创建 `models/` 类型定义。
- 创建 `mock/` 本地数据。
- 创建 `services/` 数据读取服务。
- 创建 `utils/matchRecipe.ts` 推荐计算函数。
- 创建 `utils/storage.ts` 本地缓存封装。

测试方法：

- 对纯函数进行手动 TypeScript 编译检查。
- 使用临时页面或开发者工具 Console 调用 Service。
- 验证页面代码不直接导入 `mock/`。

完成标准：

- 能通过 Service 获取食材、菜谱、推荐结果。
- 推荐结果包含匹配食材、缺少食材和匹配率。
- Mock 数据与页面完全解耦。

### 阶段 2：首页基础闭环

工作内容：

- 创建 `pages/home`。
- 展示已选食材摘要。
- 展示推荐菜谱卡片。
- 处理无食材、无推荐、加载和错误状态。
- 创建并接入 `recipe-card`、`empty-state`、`section-title`。

测试方法：

- 微信开发者工具预览首页。
- 修改已选食材缓存，观察推荐列表变化。
- 点击菜谱卡片验证跳转参数。

完成标准：

- 首页能从 Service 获取推荐数据。
- 首页无直接 Mock 依赖。
- 首页视觉结构与参考图方向一致。

### 阶段 3：食材选择页

工作内容：

- 创建 `pages/ingredients`。
- 展示食材分类。
- 支持食材选择与取消。
- 保存选择到本地缓存。
- 创建并接入 `ingredient-chip`。

测试方法：

- 手动选择多个分类下的食材。
- 返回首页验证推荐结果变化。
- 清空选择后验证空状态。

完成标准：

- 选择状态稳定保存。
- 首页和食材页共享同一份已选食材数据。
- 标签选中态、未选态清晰。

### 阶段 4：菜谱详情页

工作内容：

- 创建 `pages/recipe-detail`。
- 根据路由参数读取菜谱详情。
- 展示图片、标题、简介、用时、难度、匹配率。
- 展示已有食材和缺少食材。
- 展示步骤列表。

测试方法：

- 从首页进入多个菜谱详情。
- 直接打开缺失 ID 或错误 ID 的详情页。
- 切换食材后再次查看详情匹配结果。

完成标准：

- 详情页可以正确处理有效和无效参数。
- 食材匹配状态准确。
- 做法步骤展示清晰。

### 阶段 5：视觉统一与基础验收

工作内容：

- 根据三张参考图统一颜色、圆角、间距、卡片样式。
- 抽取全局样式变量。
- 检查不同机型宽度下的布局。
- 补齐空状态、加载状态、错误提示。

测试方法：

- 使用微信开发者工具切换常见机型。
- 对照 `home.jpg`、`ingredients.jpg`、`recipe-detail.jpg` 做视觉检查。
- 检查列表滚动、按钮点击、页面返回。

完成标准：

- 三个核心页面视觉统一。
- 页面元素无明显遮挡、溢出和错位。
- 基础用户路径完整可用。

### 阶段 6：AI 升级预留

工作内容：

- 保持页面只调用 Service。
- 在 `recommendationService` 内预留推荐策略接口。
- 定义 AI 推荐入参和出参结构。
- 保留本地推荐作为 fallback。

测试方法：

- 将推荐策略从本地算法切换为模拟异步 AI Provider。
- 验证页面无需改动。
- 验证 AI 返回异常时仍能回退到本地推荐。

完成标准：

- 推荐能力可通过 Service 内部策略替换。
- 页面层、组件层不依赖 Mock 和 AI 实现细节。
- 基础版和 AI 版的数据结构兼容。

## 12. 基础版验收清单

- 项目可以被微信开发者工具正常导入。
- TypeScript 编译无错误。
- 三个页面均已注册到 `app.json`。
- 页面只通过 Service 获取数据。
- Mock 数据不被页面直接引用。
- 首页可以展示推荐菜谱。
- 食材页可以保存用户选择。
- 详情页可以展示匹配信息和步骤。
- 空状态、加载状态、错误状态可用。
- UI 已按三张参考图完成复核。
