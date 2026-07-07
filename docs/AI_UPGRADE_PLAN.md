# 有啥吃啥 AI 功能增量升级计划

检查时间：2026-07-07

## 1. 当前基础版检查结论

基础版已经完成小程序闭环，当前项目不是空项目，不能重建或覆盖。

- 项目根目录：`D:\XCX`
- 小程序根目录：`miniprogram/`
- 已注册页面：`pages/index/index`、`pages/ingredients/index`、`pages/recipe-list/index`、`pages/recipe-detail/index`、`pages/ranking/index`、`pages/favorites/index`、`pages/profile/index`
- 当前未发现云函数目录，`project.config.json` 也未配置 `cloudfunctionRoot`
- `base-v1` 标签存在，指向基础版本提交 `524c323 feat: complete base recipe mini program`
- Git 工作区检查时没有列出文件变更，但 Git 读取全局 ignore 时出现本机权限警告：`C:\Users\15535/.config/git/ignore: Permission denied`
- `docs/BASE_PLAN.md` 已读取；当前终端显示编码有乱码，但结构和基础版目标与现有实现一致

已执行基础验证：

```text
npm.cmd run typecheck        通过
npm.cmd run validate:data    通过：133 种食材，50 道菜谱
npm.cmd run test:recommend   通过：推荐算法核心场景全部通过
```

结论：基础版本功能正常，可以在现有 service 层上增量升级 AI，不需要重建项目。

## 2. 必须保留的基础能力

- 未配置 AI Key 时，小程序仍使用本地 mock 菜谱和 `utils/recommend.ts` 正常推荐。
- AI 请求失败、超时、返回结构异常或云函数不可用时，自动回退到本地 `recommendRecipes`。
- 不修改现有 storage key，收藏、历史记录、已选食材、最近食材和用户资料不能丢失。
- 首页、食材页、推荐列表页、详情页、榜单页、收藏页和个人页现有入口保持可用。
- API Key 只存在云函数环境变量或云端密钥配置中，不能写入 `miniprogram/` 前端代码、构建产物或本地 mock 文件。

## 3. 可以直接复用的代码

- 本地推荐算法：`miniprogram/utils/recommend.ts`
  - 可作为 AI 失败 fallback。
  - 可继续提供基础排序、匹配率、缺失食材、过敏/忌口/工具过滤能力。
- 菜谱服务：`miniprogram/services/recipe.service.ts`
  - 当前页面都通过 service 获取推荐、热门、搜索、详情和榜单，适合作为 AI 策略入口。
- 食材服务：`miniprogram/services/ingredient.service.ts`
  - 可复用食材 ID、别名、分类和搜索逻辑，为 AI 请求提供结构化输入。
- 存储封装：`miniprogram/utils/storage.ts` 和 `miniprogram/utils/constants.ts`
  - 继续保存本地用户状态。
  - 可新增 AI 模式偏好 key，但不得改名或清空原有 key。
- 用户 store：`miniprogram/stores/user.store.ts`
  - 继续保留收藏和历史记录逻辑。
- 页面展示组件：`recipe-card`、`ingredient-chip`、`empty-state`、`loading-state`、`error-state`
  - AI 结果应转换为现有 `RecipeRecommendation` 或兼容视图，避免重写页面 UI。

## 4. 需要重构或新增的代码

- `models/recommendation.ts`
  - 当前 `source` 只有 `'rule'`，需要扩展为 `'rule' | 'ai' | 'mock-ai' | 'fallback'`。
  - 建议新增 AI 解释字段，如 `aiReason?: string`、`provider?: string`，但页面仍优先读取兼容的 `reason`。
- `services/recipe.service.ts`
  - 需要把推荐入口拆成策略层：本地规则、Mock AI、真实 AI。
  - `getRecommendedRecipes` 必须继续保留原签名，内部决定是否尝试 AI。
- 新增 `services/ai-recommendation.service.ts`
  - 负责模式判断、调用云函数、校验返回、失败回退。
- 新增 `models/ai.ts`
  - 定义 AI 请求、响应、模式、错误类型和云函数返回结构。
- 新增 `utils/ai-config.ts`
  - 前端只放非敏感配置，例如模式开关、超时、是否允许云函数。
  - 禁止放 API Key。
- 新增云函数目录，建议 `cloudfunctions/aiRecommend/`
  - 真实 AI 请求只能在云函数内完成。
  - API Key 从云函数环境变量读取。
- 可选新增 `miniprogram/pages/profile` 内部调试开关
  - 仅开发环境展示 Mock AI / 规则推荐切换，不影响普通用户。

## 5. AI 功能列表

第一阶段建议只做推荐增强，不改现有基础页面结构。

1. AI 菜谱推荐理由
   - 根据已选食材、缺失食材、耗时、难度、口味偏好生成更自然的推荐理由。
   - 输出仍绑定本地已有菜谱 ID，避免详情页找不到菜谱。

2. AI 推荐排序微调
   - 在本地候选菜谱基础上让 AI 调整顺序。
   - AI 只能在候选集内排序，不能直接替换本地数据源。

3. Mock AI 模式
   - 不依赖网络和 Key。
   - 模拟 AI 返回 `source: 'mock-ai'`、更口语化理由和轻微排序变化。

4. 真实 AI 模式
   - 小程序调用云函数。
   - 云函数调用真实 AI 服务。
   - 云函数只返回安全、结构化、可校验的数据。

5. 失败自动降级
   - 任何 AI 异常都返回本地规则结果。
   - 页面不感知异常细节，只显示正常推荐列表。

后续阶段可再扩展：

- AI 根据口味、忌口、过敏原和厨具偏好推荐。
- AI 生成“今天先做这道”的短建议。
- AI 根据剩余食材组合生成“临时菜谱草案”，但这需要新增详情展示模型，不建议第一阶段做。

## 6. 分阶段修改文件

### 阶段 0：计划与保护线

修改文件：

- `docs/AI_UPGRADE_PLAN.md`

验证：

- 不改业务代码。
- 记录当前基础版验证结果。

### 阶段 1：前端 AI 类型与策略骨架

修改文件：

- `miniprogram/models/recommendation.ts`
- `miniprogram/models/ai.ts`
- `miniprogram/utils/ai-config.ts`
- `miniprogram/services/ai-recommendation.service.ts`
- `miniprogram/services/recipe.service.ts`

目标：

- `getRecommendedRecipes(selectedIngredientIds, options)` 对外保持兼容。
- 默认模式为本地规则，未配置 AI 时行为不变。
- Mock AI 可通过配置开启。

### 阶段 2：Mock AI 模式

修改文件：

- `miniprogram/services/ai-recommendation.service.ts`
- `miniprogram/utils/recommend.ts` 如需导出更多候选排序辅助函数时再小改
- `scripts/test-recommend.js` 或新增 `scripts/test-ai-recommend.js`

目标：

- 使用本地候选结果构造模拟 AI 响应。
- 校验 AI 响应无效时回退规则推荐。
- 不引入网络请求。

### 阶段 3：云函数接入

新增或修改文件：

- `cloudfunctions/aiRecommend/index.js`
- `cloudfunctions/aiRecommend/package.json`
- `cloudfunctions/aiRecommend/config.example.json` 或 `README.md`
- `project.config.json` 增加 `cloudfunctionRoot`
- `miniprogram/app.ts` 增加 `wx.cloud.init`，需保证未配置云环境时不影响基础功能
- `miniprogram/services/ai-recommendation.service.ts`

目标：

- 前端只调用 `wx.cloud.callFunction({ name: 'aiRecommend', data })`。
- 云函数读取环境变量中的 API Key。
- 云函数返回结构化推荐排序和理由，不返回密钥、原始完整 prompt 或敏感错误。

### 阶段 4：页面轻量展示增强

修改文件：

- `miniprogram/pages/index/index.ts`
- `miniprogram/pages/recipe-list/index.ts`
- `miniprogram/components/recipe-card/*` 如需显示 AI 标识再改

目标：

- 继续使用现有推荐卡片。
- 优先显示 AI reason，失败时显示规则 reason。
- 页面不直接调用云函数，不直接知道 API Key。

### 阶段 5：测试与文档

修改文件：

- `scripts/test-ai-recommend.js`
- `package.json`
- `docs/AI_UPGRADE_PLAN.md`
- 可选新增 `docs/AI_ENV.md`

目标：

- 增加 AI 策略测试、fallback 测试、Mock 模式测试。
- 文档说明 Key 配置位置和回滚方式。

## 7. 前端和云函数数据流

### 本地规则模式

```text
页面
  -> services/recipe.service.getRecommendedRecipes(selectedIngredientIds, options)
  -> utils/recommend.recommendRecipes(mockRecipes, input)
  -> RecipeRecommendation[]
  -> 页面渲染
```

### Mock AI 模式

```text
页面
  -> recipe.service
  -> ai-recommendation.service
  -> 本地 recommendRecipes 生成候选
  -> Mock AI 调整 reason/source/排序
  -> 校验结果
  -> 页面渲染
```

### 真实 AI 模式

```text
页面
  -> recipe.service
  -> ai-recommendation.service
  -> 本地 recommendRecipes 生成候选菜谱和基础匹配信息
  -> wx.cloud.callFunction('aiRecommend', data)
  -> 云函数读取环境变量 AI_API_KEY
  -> 云函数请求 AI 服务
  -> 云函数返回 recipeId 排序、推荐理由、可选标签
  -> 前端按本地 recipeId 合并为 RecipeRecommendation[]
  -> 页面渲染
```

关键原则：

- 前端发送的是食材 ID、候选菜谱摘要、偏好和限制，不发送 API Key。
- 云函数返回只能引用本地存在的 `recipe.id`。
- 前端合并时以本地 mock 菜谱为准，AI 不能注入任意菜谱详情。
- AI 返回不可信，必须做 JSON 解析、字段白名单、recipeId 存在性校验和数量限制。

## 8. Mock 模式和真实 AI 模式切换方式

建议定义：

```ts
export type AiMode = 'off' | 'mock' | 'cloud'
```

默认值：

- `off`：基础版默认模式，只走本地规则推荐。

开发期切换方式：

- `miniprogram/utils/ai-config.ts` 中读取本地 storage 或常量：
  - `off`：规则推荐
  - `mock`：Mock AI
  - `cloud`：云函数真实 AI
- 可选在个人页增加开发开关，但只保存模式值，不保存 Key。

真实 AI 启用条件：

- 前端模式为 `cloud`
- 小程序已初始化云环境
- 云函数存在且部署成功
- 云函数环境变量存在 API Key

任一条件不满足，直接回退 `off`。

## 9. AI 失败时的降级方案

失败场景：

- 未配置模式或模式为 `off`
- 未配置云环境
- 未配置 API Key
- `wx.cloud.callFunction` 不存在或调用失败
- 网络超时
- AI 服务报错
- AI 返回非 JSON
- AI 返回 recipeId 不存在
- AI 返回数量为空
- AI 返回字段类型不符合预期

降级规则：

```text
try AI
  success and valid -> AI recommendations
  failed or invalid -> local recommendRecipes
```

前端表现：

- 首页和推荐列表继续展示本地推荐。
- 不弹出阻塞式错误。
- 可在开发日志里记录 AI 失败原因。
- `source` 标记为 `'fallback'` 或保持 `'rule'`，便于后续调试。

## 10. 测试方式

已有测试继续保留：

```text
npm.cmd run typecheck
npm.cmd run validate:data
npm.cmd run test:recommend
```

新增建议：

- `npm.cmd run test:ai-recommend`
  - `off` 模式返回规则推荐。
  - `mock` 模式返回兼容结构，`source` 为 `mock-ai`。
  - `cloud` 模式调用失败时返回本地规则推荐。
  - AI 返回空数组时回退本地规则推荐。
  - AI 返回不存在的 recipeId 时过滤并补足或回退。
  - 无已选食材时保持热门推荐逻辑。

手动测试：

- 无 AI Key：打开首页、食材页、推荐页、详情页，确认完整可用。
- Mock AI：选择多个食材，确认推荐理由变化且详情页可打开。
- 模拟云函数失败：断网或改错云函数名，确认自动展示本地推荐。
- 收藏和历史：升级前后收藏菜谱、打开详情记录历史，确认数据不丢。
- 清缓存：确认现有“清除缓存”仍只清本地用户数据，不影响 AI Key，因为 Key 不在前端。

## 11. 回滚方案

Git 回滚：

- 基础版标签：`base-v1`
- 若 AI 升级出现严重问题，可从 Git 回到 `base-v1` 对应版本。

功能开关回滚：

- 将 AI 模式改为 `off`。
- 保留云函数代码也不影响基础版，因为 service 会走本地规则。

代码回滚优先级：

1. 先切 `AiMode = 'off'`，验证基础页面恢复。
2. 如配置导致云初始化异常，移除或禁用 `wx.cloud.init` 调用。
3. 如 service 策略层有问题，恢复 `recipe.service.ts` 中 `getRecommendedRecipes` 直接调用 `recommendRecipes` 的逻辑。
4. 最后才使用 Git 回滚到 `base-v1`。

数据保护：

- 不删除或改名以下 storage key：
  - `you_sha_chi_sha_selected_ingredient_ids`
  - `you_sha_chi_sha_recent_ingredient_ids`
  - `you_sha_chi_sha_favorite_recipe_ids`
  - `you_sha_chi_sha_browsing_history_recipe_ids`
  - `you_sha_chi_sha_user_profile`
- AI 相关新 key 必须使用独立命名，例如 `you_sha_chi_sha_ai_mode`。

## 12. 下一步建议

下一步只实现阶段 1 和阶段 2：先做 AI 策略骨架与 Mock AI，不接真实 API。这样可以验证页面兼容、fallback 和数据结构，再进入云函数阶段。
