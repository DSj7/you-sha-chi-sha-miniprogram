# “有啥吃啥”V2 产品闭环开发计划

> 计划日期：2026-07-16  
> 本文只定义 V2 的产品、数据、工程、测试与回滚方案，不包含业务代码实现。

> 实施状态（2026-07-16）：阶段 0 已完成。六个规范模型、兼容类型、版本化存储结果、旧 `selectedIngredientIds` → Pantry 幂等迁移和 `test:v2-storage` 已落地；迁移将在阶段 1 首次读取 Pantry 时接入，不在本阶段主动改写用户设备数据。同步队列与 Feature Flag 仍按计划留到需要它们的后续阶段。

## 0. 审计结论与开发前提

### 0.1 指令与基线

- 已完整读取 `.agents/skills/v2-cooking-product-loop/SKILL.md`，本计划遵守其闭环、统一模型、过敏硬过滤、偏好学习、离线降级和 Michelin Modern Dining UI 规则。
- 工作区根目录、子目录及 `D:\` 根目录均未找到 `AGENTS.md`。因此当前没有可读取的仓库级 `AGENTS.md`；后续若补充该文件，实施前必须重新读取，并以新指令校准本计划。
- 当前工作树中 `.agents/` 为未跟踪目录；它属于现有工作区内容，本阶段不修改、不纳入业务变更。
- 当前基线检查全部通过：`npm run typecheck`、`validate:data`、`test:recommend`、`test:recommend-pages`、`test:ai-gateway`、`test:generated-recipe`、`validate:ai-acceptance`。
- 当前数据基线为 133 种食材、50 道本地菜谱，食材与菜谱 ID 均唯一。

### 0.2 当前项目结构

| 目录 | 当前职责 | V2 结论 |
| --- | --- | --- |
| `miniprogram/pages/` | 13 个已注册页面 | 保留全部旧页面；增量增加购物清单、做菜模式、反馈页 |
| `miniprogram/components/` | 9 个共享组件 | 优先复用状态、食材、菜谱和底部操作组件，只为高复用 V2 行新增组件 |
| `miniprogram/models/` | 食材、菜谱、推荐、用户、AI 类型 | 尚无五个 V2 领域模型；存在 `UserPreference` 与替代模型语义分散问题 |
| `miniprogram/services/` | 食材、菜谱、用户、AI、生成菜谱 | 可复用，但缺少库存、清单、会话、反馈与替代食材服务 |
| `miniprogram/stores/` | 食材选择、用户/收藏/历史 | 只有两个 Store；V2 需要本地优先的领域 Store 与兼容迁移 |
| `miniprogram/utils/` | 存储、常量、推荐、规范化、状态反馈 | `recommend.ts` 和存储封装可复用，但需要版本化迁移、临期、替代和偏好学习工具 |
| `miniprogram/mock/` | 133 种食材、50 道菜谱 | 可作为离线事实来源；缺少结构化替代食材规则 |
| `cloudfunctions/` | AI 网关、用户资料、菜谱服务占位 | AI 与用户资料云能力已存在；产品闭环实体尚无云同步接口 |
| `scripts/` | 数据、推荐、AI、生成菜谱门禁 | 基线完整；需增加 V2 领域和迁移测试 |
| `docs/` | 基础版、AI、UI 与验收计划 | 本文作为 V2 唯一阶段计划入口 |

### 0.3 指定模块存在性检查

| 检查项 | 状态 | 当前能力与缺口 |
| --- | --- | --- |
| `pages/pantry` | 已存在 | 只把 `selectedIngredientIds` 显示成库存；没有数量、单位、保质期、临期状态或独立 CRUD |
| `pages/shopping-list` | 不存在 | 无路由、页面、模型、Store 或 Service |
| `pages/recipe-detail` | 已存在 | 已展示已有、缺少、调味料和页面内替代建议；缺少一键加入购物清单，替代逻辑未统一读取过敏/偏好 |
| `pages/cooking-mode` | 不存在 | 详情页只有滚动到步骤并高亮的轻量“开始料理”，没有持久化会话、恢复、完成状态 |
| `pages/feedback` | 不存在 | 无做完后的口味反馈与学习逻辑 |
| `utils/recommend.ts` | 已存在 | 有本地匹配、硬过滤、口味/最近浏览/常用食材加权；没有临期、购物清单或反馈权重 |

### 0.4 现有能力审计

1. 本地存储
   - 统一入口为 `utils/storage.ts`，使用 `wx.getStorageSync` / `wx.setStorageSync`，异常静默回退。
   - 当前 Key：已选食材、最近食材、收藏、浏览历史、用户资料、资料待同步标记、AI 模式。
   - 当前没有 Schema 版本、迁移记录、数据校验、写入失败反馈、删除封装或同步队列。
2. 用户数据
   - `LocalUserProfile` 已包含口味、忌口、过敏、饮食类型、时间、难度、厨具、常用食材、家庭人数和同步状态。
   - 用户资料通过 `userService` 云函数同步；云不可用时保留本地资料并标记 `error`。
   - `models/ai.ts` 另有一个 `UserPreference`，与 `models/user.ts` 的资料类型存在重复语义，V2 必须收敛为一个事实来源。
3. 收藏与历史
   - 收藏和历史均为本地 ID 数组；收藏由 `user.service.ts` 包装，但当前没有云端收藏同步。
   - 浏览详情会记录历史，历史最多 50 条；收藏和历史页面均可正常回到详情。
4. 推荐算法
   - 过敏、时间、难度、饮食类型和厨具在本地候选阶段过滤；过敏已是硬过滤。
   - 当前“不喜欢食材”也是硬过滤。V2 按 Skill 改为推荐排序降权，但替代食材和 AI 生成仍不得主动使用用户明确不喜欢的食材。
   - 推荐候选先由本地规则产生，再交给 AI 重排；AI 只能返回已有 recipeId，失败后 `mergeAiRecommendations` 返回本地结果并标记 `fallback`。
   - 当前缺少食材和替代文案在 `recipe-list`、`ai-recommend`、`recipe-detail` 与 `ai.service.ts` 中重复生成，结构不统一。
5. AI 与安全边界
   - AI 推荐、识别、生成、聊天统一走 `aiGateway` 云函数。
   - `OPENAI_API_KEY` 只从云函数 `process.env` 读取；`.env.example` 仅有空占位，`.gitignore` 忽略真实环境文件。
   - AI 生成菜谱已有过敏、忌口、食材 ID、步骤、时间、难度、厨具和危险操作校验，失败不落库。
   - `cloudfunctions/_shared` 是共享源，`aiGateway/_shared` 由 `scripts/sync-cloud-shared.js` 复制；修改 AI Schema 时只能先改共享源，再执行同步，避免双份漂移。
6. 视觉体系
   - 已有 `styles/design-tokens.wxss`：奶油米白、深炭灰、香槟金、大圆角与轻阴影。
   - 已有加载、空、错误、菜谱卡片、食材卡片和底部操作等共享组件。V2 页面必须复用这些 Token 和状态组件，不新建冲突色板。

## 1. V2 产品目标

V2 的唯一主目标是完成可持续的数据闭环：

`管理食材 → 推荐菜谱 → 查看缺少食材 → 生成购物清单 → 跟着步骤做菜 → 完成后反馈 → 推荐系统学习`

每一环都必须明确：

- 上游输入是什么；
- 下游输出是什么；
- 写入哪个统一模型；
- 本地如何持久化；
- 云端不可用时如何继续；
- 如何回到现有首页、推荐、详情、收藏、历史和 AI 路径。

V2 不以增加 AI 数量为目标。AI 只能增强排序、解释和可选建议，核心闭环必须在无 AI、无网络和云函数不可用时仍可完成。

## 2. V2 功能范围

### 2.1 冰箱食材管理

- 在现有 `pages/pantry` 上完成库存新增、编辑、删除、数量、单位、购入日期、保质/到期日期和状态管理。
- 让食材选择页、图片识别结果和购物清单“已购入”动作能够写入同一库存。
- 现有 `selectedIngredientIds` 保留为兼容投影，避免首页、基础推荐和 AI 推荐断链。
- 临期食材参与推荐加权；已耗尽或已删除食材不视为可用库存。

### 2.2 缺少食材与替代食材

- 基于菜谱需要与当前有效库存，统一计算已有、缺少主料、缺少调味料和可选食材。
- 使用结构化 `RecipeSubstitution`，本地规则可离线运行。
- 先执行过敏硬过滤，再校验明确忌口和适用约束；不展示不安全或无法解释的替代项。
- AI 返回的替代建议必须经过本地 ID、过敏和偏好复核；旧版纯文本建议只能作为非操作性说明，不能直接加入清单。

### 2.3 一键购物清单

- 从单个菜谱的缺少食材生成购物项，并按食材 ID 与单位合并去重。
- 支持手动新增、编辑、勾选、取消勾选、删除和清理已完成项。
- 已勾选不自动等同于库存；用户执行“已购入并放入冰箱”后才写入 `PantryItem`。
- 记录来源菜谱，便于解释“为什么在清单里”，但不扩展到每周菜单。

### 2.4 沉浸式做菜模式

- 从本地菜谱或 AI 生成菜谱创建 `CookingSession`，保存步骤快照、当前步骤、状态和时间戳。
- 支持上一步、下一步、计时提示、退出后恢复、取消和完成。
- 计时采用“目标时间戳 + 当前时间重算”，不依赖页面常驻定时器，降低后台切换误差。
- AI 做菜对话保留为可选辅助入口；做菜模式本身不依赖 AI。

### 2.5 做完后的口味反馈

- 完成会话后进入反馈页，收集喜欢/一般/不喜欢、是否愿意再做和克制的口味标签。
- 反馈写入 `CookingFeedback`，再以可解释、封顶的规则更新 `UserPreference` 学习权重。
- 过敏信息始终由用户明确设置并作为硬过滤，绝不由反馈自动移除或降级。
- 用户可跳过反馈；跳过不阻塞完成记录和返回路径。

## 3. 明确不做的功能范围

本阶段不创建以下页面、模型、入口、云集合或预留复杂架构：

- 每周菜单；
- 营养数据；
- 高级摆盘模式；
- AI 菜品评分；
- 料理成就；
- 我的料理作品；
- 剩菜再利用；
- 语音控制。

## 4. 必须保护的现有能力

以下能力的入口、路由、数据兼容性与失败路径不得被 V2 替换：

- 首页；
- 食材选择；
- 本地推荐；
- AI 推荐；
- 图片识别；
- AI 生成菜谱；
- AI 做菜对话；
- 收藏；
- 历史记录；
- 本地推荐降级；
- Michelin Modern Dining UI；
- 过敏信息硬过滤；
- API Key 只位于后端环境变量。

实施保护线：

1. 新路由只做增量注册，不重命名现有 13 个页面。
2. V2 Store 不删除旧 Key；至少两个发布周期保留兼容读写。
3. AI 仍只能重排经过本地安全过滤的候选，失败立即返回本地推荐。
4. 新页面复用 `design-tokens.wxss` 和现有状态组件，不修改全局视觉语义。
5. 共享代码每次修改前检查所有调用方，并用现有门禁回归。

## 5. 统一数据模型

### 5.1 模型组织原则

- 每个领域只保留一个规范 TypeScript 类型，页面 ViewModel 不得复制领域结构。
- 页面只创建展示字段；存储、云端、AI 请求通过显式适配器映射到规范模型。
- 所有集合模型带 `schemaVersion` 或存储在带版本的集合信封中。
- 旧数据读取必须归一化；未知字段忽略，缺失字段使用安全默认值。

### 5.2 六个规范模型

| 模型 | 建议事实来源 | 核心字段 | 说明 |
| --- | --- | --- | --- |
| `PantryItem` | `models/pantry.ts` | `id`、`ingredientId`、`quantity`、`unit`、`purchasedAt?`、`expiresAt?`、`status`、`createdAt`、`updatedAt` | `status` 只表示 available/low/consumed；临期/过期由日期工具派生，避免状态漂移 |
| `ShoppingListItem` | `models/shopping-list.ts` | `id`、`ingredientId?`、`name`、`quantity?`、`unit?`、`amountText`、`checked`、`sourceRecipeIds`、`createdAt`、`updatedAt` | 现有菜谱用量是文本，V2 首期保留 `amountText`，不做复杂单位换算 |
| `CookingSession` | `models/cooking.ts` | `id`、`recipeId`、`recipeSource`、`recipeSnapshot`、`currentStepIndex`、`status`、`startedAt`、`updatedAt`、`completedAt?` | 快照保证本地/AI 菜谱都能恢复，且不受原菜谱后续变化影响 |
| `CookingFeedback` | `models/cooking.ts` | `id`、`sessionId`、`recipeId`、`overallTaste`、`wouldCookAgain?`、`tasteSignals`、`createdAt`、`updatedAt` | 用户反馈，不是 AI 菜品评分 |
| `UserPreference` | `models/user.ts` | 现有手动偏好 + `ingredientWeights`、`recipeTagWeights`、`tasteSignalWeights`、`learningVersion` | 取代 `models/ai.ts` 中重复接口；权重有限幅、可重算、可重置 |
| `RecipeSubstitution` | `models/substitution.ts` | `ingredientId`、`substituteIngredientId`、`ratioText?`、`note`、`constraints`、`source` | AI 线协议通过适配器复用此模型，不再维护语义重复类型 |

### 5.3 兼容策略

- `models/ai.ts` 改为从 `models/user.ts` 导入 `UserPreference`；旧导出可保留类型别名一段时间。
- `GeneratedRecipeSubstitution` 改为 `RecipeSubstitution` 的兼容别名或显式映射，不再单独定义相同语义。
- `selectedIngredientIds` 继续存在，值等于当前 `status !== consumed` 的库存食材 ID 去重集合。
- 不自动解析“2 个”“少许”“适量”为营养或精确库存扣减；只在用户确认时更新数量。

## 6. 每个功能涉及的页面、模型、Service、Store 与 Utils

| 功能 | 页面 | 模型 | Service | Store | Utils / Mock |
| --- | --- | --- | --- | --- | --- |
| 冰箱管理 | 修改 `pantry`、`ingredients`、`fridge-scan`；保留首页/个人中心入口 | `PantryItem` | `pantry.service.ts` | `pantry.store.ts`；兼容 `ingredient.store.ts` | `expiry.ts`、`storage-migration.ts` |
| 缺少与替代 | 修改 `recipe-detail`、`recipe-list`、`ai-recommend`、`generated-recipe` | `RecipeSubstitution`、现有 `RecipeRecommendation` | `substitution.service.ts`、修改 `recipe.service.ts` / `ai.service.ts` | 读取 pantry/user Store，无独立持久化 Store | `substitution.ts`、`mock/substitutions.ts`、修改 `recommend.ts` |
| 购物清单 | 新增 `shopping-list`；修改 `recipe-detail`、`profile`、`pantry` | `ShoppingListItem` | `shopping-list.service.ts` | `shopping-list.store.ts` | `shopping-list.ts`（合并、去重、金额文本保留） |
| 做菜模式 | 新增 `cooking-mode`；修改 `recipe-detail`、`generated-recipe` | `CookingSession` | `cooking-session.service.ts` | `cooking-session.store.ts` | `cooking-timer.ts`、菜谱快照适配器 |
| 口味反馈 | 新增 `feedback`；修改 `cooking-mode`、`profile`、推荐页面 | `CookingFeedback`、`UserPreference` | `feedback.service.ts` | `feedback.store.ts`、修改 `user.store.ts` | `preference-learning.ts`、修改 `recommend.ts` |

页面交互约束：

- `recipe-detail` 是“缺少 → 清单 → 开始料理”的主枢纽，但数据计算必须下沉到 Service/Utils。
- `shopping-list` 只管理采购，不把勾选项直接计为库存。
- `cooking-mode` 完成后跳转 `feedback?sessionId=...`；反馈可跳过并返回详情或首页。
- `feedback` 不提供作品上传、评分榜或成就入口。

## 7. 本地存储方案

### 7.1 新增 Key

在 `STORAGE_KEYS` 中增加：

- `v2SchemaVersion`；
- `pantryItemsV1`；
- `shoppingListItemsV1`；
- `cookingSessionsV1`；
- `cookingFeedbackV1`；
- `productLoopSyncQueueV1`；
- `productLoopFeatureFlagsV1`（仅用于安全回滚，不用于远程动态功能扩张）。

统一使用：

```ts
interface StoredCollection<T> {
  version: 1
  updatedAt: number
  items: T[]
}
```

### 7.2 迁移规则

1. 首次读取 Pantry 且 V2 Key 不存在时，从 `selectedIngredientIds` 创建默认 `PantryItem`：数量为 1、单位为“份”、状态为 available、无到期日。
2. 迁移幂等：已有 V2 Key 时绝不重复创建；写入成功后记录版本。
3. Pantry 增删改后镜像更新旧 `selectedIngredientIds`，保证旧推荐路径继续工作。
4. 从食材选择或识别页面修改旧选择时，通过兼容适配器同步新增/移除 Pantry；移除前在 V2 UI 中明确提示。
5. 读取损坏数据时保留原 Key，不覆盖；回退为空集合并上报可恢复错误，便于用户重试或导出。
6. `clearUserCache` 必须明确区分“清旧推荐缓存”和“清 V2 用户数据”，不能沿用一个无确认按钮清除全部闭环数据。

### 7.3 容量与保留策略

- Pantry 与购物清单按活跃项保存，删除项只在待同步期间保留 tombstone。
- CookingSession 默认保留最近 20 个，已完成旧会话可压缩为摘要。
- CookingFeedback 默认保留最近 200 条；学习权重独立保存在用户偏好中。
- 所有写入返回成功/失败结果，页面在写入失败时显示可恢复提示，不再静默假装成功。

## 8. 云端不可用时的降级方案

V2 采用 local-first：用户动作先本地提交，再异步同步。云端不可用不能阻断库存、清单、做菜或反馈。

| 场景 | 正常路径 | 降级路径 |
| --- | --- | --- |
| Pantry 同步失败 | 本地保存后同步云端 | 保留本地数据与 dirty 标记，稍后重试 |
| 替代建议 AI 失败 | AI 结构化建议经本地复核 | 使用 `mock/substitutions.ts` 和本地类别规则；无安全建议则明确“建议补齐” |
| 购物清单同步失败 | 本地写入后同步 | 清单完整可编辑，显示“已保存在本机” |
| CookingSession 同步失败 | 保存步骤进度并同步 | 全程本地恢复；计时按时间戳重算 |
| Feedback 同步失败 | 本地反馈 + 云端同步 | 立即在本地更新偏好权重，加入重试队列 |
| AI 推荐失败/超时/无 Key | AI 重排安全候选 | 保留现有本地推荐 `fallback`，仍执行过敏硬过滤和 V2 权重 |
| AI 生成失败 | 云端生成并校验 | 保留现有“返回基础推荐”，不伪造离线 AI 菜谱 |
| 用户资料云同步失败 | `userService` 同步 | 保留本地资料和学习权重，不丢过敏设置 |

可选云同步在独立 `productLoopService` 中实现，避免扩大 `aiGateway` 权限，也避免 API Key 进入产品闭环服务。同步使用 ownerOpenId、item-level `updatedAt`、tombstone 和幂等 operationId；冲突默认按单项最后更新时间合并，过敏字段取并集且必须由用户显式删除后才能消除。

## 9. 推荐系统接入库存、购物清单与反馈

### 9.1 固定执行顺序

1. 读取规范化 `UserPreference`、有效 `PantryItem`、未完成 `ShoppingListItem`、最近历史与学习权重。
2. 执行硬过滤：过敏优先，其次现有时间、难度、饮食类型和厨具限制。
3. 计算基础食材匹配：只把有效 Pantry 视为已有；购物清单项不能冒充已有。
4. 增加临期权重：使用临期 Pantry 的菜谱获得有限加分，过期食材不加分。
5. 对明确不喜欢食材做显著降权，不再从普通推荐中一律删除；替代建议和 AI 生成仍禁止主动使用明确不喜欢食材。
6. 增加反馈学习权重：喜欢的菜谱标签/食材小幅加分，不喜欢的降分，权重封顶并可重置。
7. 增加购物清单弱信号：缺少主料已在未完成清单中时，仅增加“采购已安排”的解释或极小加分，不能盖过库存匹配和安全规则。
8. 保留最近浏览降权、热度、时间和稳定 ID 排序作为后续 tie-breaker。
9. 把安全候选交给 AI 重排；AI 返回后再次验证 recipeId 和过敏硬过滤。
10. AI 失败时原样返回本地排序，并标记 `fallback`。

### 9.2 建议分值边界

- 基础匹配仍为主要分数来源。
- 临期奖励总计不超过 12 分，单个食材不超过 4 分。
- 手动不喜欢食材建议每项 -18 至 -25 分，但分值最终夹在 0–100。
- 反馈学习总影响限制在 ±15 分；单次反馈对单个权重最多变化 1。
- “已在购物清单”最多 +2 分，或只作为解释字段。
- 任何软分数都不能恢复被过敏硬过滤移除的菜谱。

### 9.3 可解释性

给 `RecipeRecommendation` 增加可选 `scoreBreakdown` / `signals`，至少可解释：库存匹配、临期、口味偏好、反馈、最近做过和购物已安排。页面只展示 1–2 个最重要原因，不暴露复杂分值。

## 10. 分阶段修改文件、测试方法与验收标准

### 阶段 0：契约、迁移与保护线

目标：先建立统一模型、版本化存储和回归门禁，不改变用户可见业务路径。

新增文件：

- `miniprogram/models/pantry.ts`
- `miniprogram/models/shopping-list.ts`
- `miniprogram/models/cooking.ts`
- `miniprogram/models/substitution.ts`
- `miniprogram/utils/storage-migration.ts`
- `scripts/test-v2-storage.js`

修改文件：

- `miniprogram/models/user.ts`
- `miniprogram/models/ai.ts`
- `miniprogram/models/recommendation.ts`
- `miniprogram/utils/constants.ts`
- `miniprogram/utils/storage.ts`
- `miniprogram/stores/user.store.ts`
- `package.json`

测试方法：

- 运行类型检查与全部现有门禁。
- 构造无 V2 Key、旧 selected IDs、损坏 V2 数据、重复迁移四种存储场景。
- 静态检查 `miniprogram/` 不包含 API Key 或 Bearer Token。

验收标准：

- 六个规范模型只有一个事实来源，无新增不必要 `any`。
- 迁移幂等且不删除旧 Key。
- 首页、食材、推荐、AI、收藏、历史行为和 UI 无变化。
- 全部基线命令继续通过。

### 阶段 1：冰箱食材管理

目标：把现有 Pantry 占位能力升级为真正库存，同时维持旧选择数据兼容。

新增文件：

- `miniprogram/services/pantry.service.ts`
- `miniprogram/stores/pantry.store.ts`
- `miniprogram/utils/expiry.ts`
- `miniprogram/components/pantry-item/index.{ts,json,wxml,wxss}`（仅在页面内重复结构确认后新增）
- `scripts/test-pantry.js`

修改文件：

- `miniprogram/pages/pantry/index.{ts,wxml,wxss,json}`
- `miniprogram/pages/ingredients/index.ts`
- `miniprogram/pages/fridge-scan/index.ts`
- `miniprogram/stores/ingredient.store.ts`
- `miniprogram/services/ingredient.service.ts`
- `miniprogram/pages/profile/index.{ts,wxml}`（库存数量与入口）
- `miniprogram/utils/status-feedback.ts`
- `package.json`

测试方法：

- 单测 Pantry CRUD、数量边界、单位默认值、日期归一化、临期/过期计算和 selected IDs 镜像。
- 手测空、正常、编辑、删除、写入失败、从图片识别加入、从食材选择增删。
- 改变 Pantry 后回归首页、本地推荐和 AI 推荐输入。

验收标准：

- 正常/空/加载/错误状态符合 Michelin 风格。
- 旧用户首次进入无数据丢失；重复打开不产生重复项。
- Pantry 变更能被旧推荐读取，旧选择页仍可用。
- 云不可用不影响本地库存管理。

### 阶段 2：缺少食材与安全替代

目标：收敛重复计算，得到可操作、可验证、可离线的缺少与替代结果。

新增文件：

- `miniprogram/services/substitution.service.ts`
- `miniprogram/utils/substitution.ts`
- `miniprogram/mock/substitutions.ts`
- `scripts/test-substitution.js`

修改文件：

- `miniprogram/pages/recipe-detail/index.ts`
- `miniprogram/pages/recipe-list/index.ts`
- `miniprogram/pages/ai-recommend/index.ts`
- `miniprogram/pages/generated-recipe/index.ts`
- `miniprogram/services/recipe.service.ts`
- `miniprogram/services/ai.service.ts`
- `miniprogram/utils/recommend.ts`
- `cloudfunctions/_shared/schema.js`
- `cloudfunctions/aiGateway/_shared/schema.js`（由同步脚本生成）
- `cloudfunctions/aiGateway/index.js`
- `scripts/sync-cloud-shared.js`（若仅执行则不改文件）
- `scripts/test-ai-gateway.js`
- `package.json`

测试方法：

- 单测已有/缺少主料/缺少调味料/可选食材分类。
- 单测替代项先过敏硬过滤、再忌口过滤、ID 不存在丢弃、无安全替代时返回空。
- 模拟 AI 正常、空响应、未知 ID、违反过敏、超时和断网。
- 手测详情、基础推荐、AI 推荐和生成菜谱的缺少/替代展示一致。

验收标准：

- 页面不再自行创建领域替代模型或独立安全规则。
- 任何展示为“可替代”的项目都能解释来源与限制。
- 过敏食材及违反偏好的替代项不出现；AI 失败时本地建议可用。
- 旧推荐降级和详情跳转不受影响。

### 阶段 3：一键购物清单

目标：把缺少食材转为可持续编辑的采购清单。

新增文件：

- `miniprogram/pages/shopping-list/index.{ts,json,wxml,wxss}`
- `miniprogram/services/shopping-list.service.ts`
- `miniprogram/stores/shopping-list.store.ts`
- `miniprogram/utils/shopping-list.ts`
- `miniprogram/components/shopping-list-item/index.{ts,json,wxml,wxss}`（确认复用价值后新增）
- `scripts/test-shopping-list.js`

修改文件：

- `miniprogram/app.json`
- `miniprogram/pages/recipe-detail/index.{ts,wxml,wxss,json}`
- `miniprogram/pages/pantry/index.{ts,wxml,wxss}`
- `miniprogram/pages/profile/index.{ts,wxml,wxss}`
- `miniprogram/utils/constants.ts`
- `miniprogram/utils/status-feedback.ts`
- `package.json`

测试方法：

- 单测从缺少项生成、同食材同单位合并、不同单位不错误相加、来源菜谱去重、勾选/删除/清理。
- 单测“已购入并放入冰箱”同时更新 Pantry，失败时不丢清单项。
- 手测无缺少食材、空清单、重复加入、离线编辑、返回详情和安全区。

验收标准：

- 详情页一键加入只加入缺少项，不加入已有或过敏项。
- 清单勾选不会自动影响推荐库存；明确入库后才影响。
- 离线时所有清单操作可用并有本地保存提示。
- 不引入每周菜单或价格/营养能力。

### 阶段 4：沉浸式做菜模式

目标：把静态步骤升级为可恢复的做菜会话。

新增文件：

- `miniprogram/pages/cooking-mode/index.{ts,json,wxml,wxss}`
- `miniprogram/services/cooking-session.service.ts`
- `miniprogram/stores/cooking-session.store.ts`
- `miniprogram/utils/cooking-timer.ts`
- `miniprogram/utils/recipe-snapshot.ts`
- `scripts/test-cooking-session.js`

修改文件：

- `miniprogram/app.json`
- `miniprogram/pages/recipe-detail/index.{ts,wxml,wxss}`
- `miniprogram/pages/generated-recipe/index.{ts,wxml,wxss}`
- `miniprogram/pages/ai-chat/index.ts`（只接收会话上下文，不改变原对话降级）
- `miniprogram/utils/constants.ts`
- `miniprogram/utils/status-feedback.ts`
- `package.json`

测试方法：

- 单测创建、恢复、步骤边界、暂停/取消/完成、会话上限和菜谱快照。
- 单测页面进入后台后根据目标时间戳恢复计时。
- 手测本地菜谱与 AI 生成菜谱进入、返回、重新进入、完成和异常恢复。
- 回归 AI 做菜对话入口及其失败转本地推荐能力。

验收标准：

- 退出页面后步骤进度不丢失；损坏会话有清晰恢复/重新开始入口。
- 没有 AI、网络或云环境仍能完成做菜。
- “开始料理”从详情进入新模式，旧详情步骤仍可浏览，避免功能倒退。
- 完成动作只完成会话，不自动扣减库存。

### 阶段 5：口味反馈与推荐学习

目标：让完成后的显式反馈以可解释方式影响后续推荐。

新增文件：

- `miniprogram/pages/feedback/index.{ts,json,wxml,wxss}`
- `miniprogram/services/feedback.service.ts`
- `miniprogram/stores/feedback.store.ts`
- `miniprogram/utils/preference-learning.ts`
- `scripts/test-feedback-learning.js`

修改文件：

- `miniprogram/app.json`
- `miniprogram/pages/cooking-mode/index.ts`
- `miniprogram/pages/profile/index.{ts,wxml,wxss}`（学习摘要与重置，不展示成就）
- `miniprogram/models/user.ts`
- `miniprogram/stores/user.store.ts`
- `miniprogram/services/user.service.ts`
- `miniprogram/utils/recommend.ts`
- `miniprogram/services/recipe.service.ts`
- `miniprogram/pages/index/index.ts`
- `miniprogram/pages/recipe-list/index.ts`
- `miniprogram/pages/ai-recommend/index.ts`
- `cloudfunctions/userService/index.js`
- `scripts/test-recommend.js`
- `scripts/test-recommend-pages.js`
- `package.json`

测试方法：

- 单测反馈去重、重复提交幂等、权重增减、上下限、重置与旧资料归一化。
- 单测过敏硬过滤在任何正反馈权重下都不可被绕过。
- 单测“不喜欢”推荐降权、替代项排除、AI 生成约束保持。
- A/B 固定输入测试反馈前后排序变化，并验证相同输入排序稳定。
- 手测完成→反馈→返回推荐→解释变化；跳过反馈路径也必须完成。

验收标准：

- 反馈本地保存成功后立即影响推荐，云失败不阻断。
- 单次反馈不会造成极端排序；用户可查看说明并重置学习权重。
- 过敏设置不被学习逻辑修改，仍为第一道硬过滤。
- 反馈页面不演变成 AI 评分、作品或成就功能。

### 阶段 6：可选云同步、全量回归与发布门禁

目标：在不依赖云端的前提下补齐多端同步，并做完整验收。

新增文件：

- `miniprogram/services/product-loop-sync.service.ts`
- `cloudfunctions/productLoopService/index.js`
- `cloudfunctions/productLoopService/package.json`
- `scripts/test-product-loop-sync.js`
- `scripts/test-v2-product-loop.js`
- `docs/V2_ACCEPTANCE_CHECKLIST.md`

修改文件：

- 四个 V2 Store 的同步状态与队列接入
- `miniprogram/app.ts`（仅增加安全的后台重试入口）
- `package.json`
- `.env.example`（仅在需要非密钥同步配置时增加空配置；绝不写 Key）

测试方法：

- 单测离线入队、重复提交幂等、部分失败重试、删除 tombstone、冲突合并和恢复。
- 运行所有旧门禁与全部 V2 测试。
- 微信开发者工具覆盖所有页面正常、空、加载、错误、返回、固定栏和小屏场景。
- 真机断网/切后台/恢复测试；正式云环境只做不含真实密钥输出的验收。
- 安全扫描确保前端、日志、文档和截图不包含 API Key。

验收标准：

- 云函数停用时完整闭环仍可执行。
- 首页、选择、基础推荐、AI 推荐、识别、生成、聊天、收藏、历史与 fallback 全量通过。
- 过敏硬过滤在本地推荐、AI 候选、AI 生成、替代建议和降级结果中全部通过。
- 所有 V2 页面视觉与 Michelin Token 一致，正常/空/加载/错误状态齐全。
- 未验证项必须明确标记，不能进入“完成”状态。

## 11. 计划中的新增与修改文件总览

### 11.1 主要新增文件

- Models：`pantry.ts`、`shopping-list.ts`、`cooking.ts`、`substitution.ts`
- Pages：`shopping-list/`、`cooking-mode/`、`feedback/`
- Services：`pantry`、`substitution`、`shopping-list`、`cooking-session`、`feedback`、可选 `product-loop-sync`
- Stores：`pantry`、`shopping-list`、`cooking-session`、`feedback`
- Utils：`storage-migration`、`expiry`、`substitution`、`shopping-list`、`cooking-timer`、`recipe-snapshot`、`preference-learning`
- Mock：`mock/substitutions.ts`
- Cloud：可选独立 `productLoopService`
- Tests：对应五个功能、存储迁移、同步和全闭环脚本

### 11.2 主要修改文件

- 路由与配置：`miniprogram/app.json`、`package.json`
- 统一模型：`models/user.ts`、`models/ai.ts`、`models/recommendation.ts`
- 存储：`utils/constants.ts`、`utils/storage.ts`
- 兼容库存：`stores/ingredient.store.ts`、`services/ingredient.service.ts`
- 推荐与 AI：`utils/recommend.ts`、`services/recipe.service.ts`、`services/ai.service.ts`
- 现有页面：`pantry`、`ingredients`、`fridge-scan`、`recipe-detail`、`recipe-list`、`ai-recommend`、`generated-recipe`、`ai-chat`、`index`、`profile`
- 用户同步：`stores/user.store.ts`、`services/user.service.ts`、`cloudfunctions/userService/index.js`
- AI 结构化替代（如启用）：`cloudfunctions/_shared/schema.js`、同步生成的 `aiGateway/_shared/schema.js`、`aiGateway/index.js`
- 状态与验收：`utils/status-feedback.ts`、现有推荐/AI 测试脚本

## 12. 推荐执行顺序

严格按以下顺序执行，每阶段独立提交、独立验收后再进入下一阶段：

1. 阶段 0：统一模型、版本化存储、兼容迁移与保护门禁。
2. 阶段 1：冰箱食材管理，并让旧 selected IDs 成为兼容投影。
3. 阶段 2：统一缺少食材和安全替代规则。
4. 阶段 3：从缺少项生成购物清单并支持入库。
5. 阶段 4：创建可恢复的沉浸式做菜会话。
6. 阶段 5：完成后反馈并接入本地推荐学习。
7. 阶段 6：可选云同步、全量回归、视觉与真机验收。

不要并行改推荐核心、用户资料同步和 AI Schema；这三处共享调用方多，应按阶段小步落地。

## 13. 回滚方案

### 13.1 功能级回滚

- 每个 V2 入口受本地编译期/安全 Feature Flag 控制；关闭后隐藏新入口并恢复旧详情页内步骤行为。
- Pantry 关闭 V2 时继续读取镜像后的 `selectedIngredientIds`，首页和推荐无感回退。
- Shopping、Cooking、Feedback 关闭时保留本地数据，不删除 Key；重新启用后可恢复。
- AI 结构化替代异常时关闭该增强，只使用本地替代规则；AI 推荐仍走原 fallback。

### 13.2 数据回滚

- 迁移只复制旧数据，不覆盖或删除旧 Key。
- V2 集合带版本，旧版本代码可忽略新 Key。
- 云端采用新增集合/字段，不删除旧 `user_profiles` 和 `generated_recipes`。
- 用户资料扩展字段全部可选，旧前端读取时不会报错；回滚时保留但不使用学习权重。
- 任何清理操作先提供导出/确认，不使用自动 destructive migration。

### 13.3 代码与云端回滚

- 每阶段独立提交，优先 revert 单阶段文件，不做 `git reset --hard`。
- 路由回滚先移除新入口，再移除 `app.json` 新页面注册，最后回滚领域代码。
- `productLoopService` 独立部署，停用不会影响 `aiGateway`、`userService` 或 `recipeService`。
- AI Schema 回滚时同时回滚 `cloudfunctions/_shared` 源和同步后的 `aiGateway/_shared`，并重跑 AI 门禁。

### 13.4 回滚验证

回滚后至少运行：

- `npm run typecheck`
- `npm run validate:data`
- `npm run test:recommend`
- `npm run test:recommend-pages`
- `npm run test:ai-gateway`
- `npm run test:generated-recipe`
- `npm run validate:ai-acceptance`

并手测首页 → 食材选择 → 本地推荐 → 详情 → 收藏/历史，以及 AI 失败后的基础推荐降级。

## 14. 主要风险与控制措施

| 风险 | 影响 | 控制措施 |
| --- | --- | --- |
| `selectedIngredientIds` 同时承担“已选”和“库存”语义 | 迁移时可能误删或重复 | V2 Pantry 先复制、后镜像；至少两版不删除旧 Key |
| 菜谱用量是自由文本 | 无法可靠做库存扣减或单位合并 | 首期保留 `amountText`，只做存在性匹配和用户确认入库 |
| 页面内替代规则重复且未统一读取过敏 | 可能展示不安全替代 | 结构化模型 + 单一 Service + 过敏硬过滤前置 |
| 当前不喜欢食材为硬过滤，Skill 要求降权 | 排序行为与旧测试变化 | 仅普通推荐改为显著降权；替代/生成保持排除；更新测试并明确变更 |
| 用户资料云合并以数组并集为主 | 删除偏好或过敏可能被旧值恢复 | 为可删除字段增加版本/操作时间；过敏删除必须显式确认与冲突测试 |
| 本地存储写入异常当前被静默吞掉 | 页面可能显示成功但实际未保存 | V2 写接口返回结果，失败显示可恢复状态并保留编辑内容 |
| 做菜计时在后台暂停 | 计时漂移、恢复错误 | 使用目标时间戳重算，真机切后台测试 |
| AI 生成菜谱与本地 Recipe 结构不同 | CookingSession 无法统一恢复 | 创建规范 recipe snapshot 适配器，不强行修改旧 Recipe |
| 反馈样本少或连续点击造成权重过拟合 | 推荐突然偏移 | 幂等 feedbackId、单次增量限制、总权重封顶、可重置 |
| 购物清单参与推荐形成循环偏差 | 已加清单的菜谱被过度推荐 | 购物信号最多 +2 或仅解释，不视为已有库存 |
| 云同步冲突或重复提交 | 丢数据、重复项 | item-level updatedAt、operationId、tombstone、幂等测试 |
| V2 新页面视觉漂移 | 破坏 Michelin 风格 | 只用现有 Token/状态组件，逐页截图和真机 QA |
| 云共享 Schema 双份文件 | AI 部署代码漂移 | 只改 `cloudfunctions/_shared`，再运行同步脚本和 AI 门禁 |
| 密钥泄漏 | 严重安全风险 | Key 只在云函数环境变量；持续静态扫描，不写前端/文档/日志 |

## 15. 完成定义

V2 只有在以下条件全部满足时才可声明完成：

1. 用户能从 Pantry 出发完成推荐、缺少、购物、做菜、反馈和下一次推荐变化。
2. 五个功能均覆盖正常、空、加载、错误和恢复状态。
3. 本地数据读写、旧数据迁移和云端不可用降级已验证。
4. 过敏硬过滤在本地、AI、替代与 fallback 中均不可绕过。
5. 首页、选择、推荐、识别、生成、聊天、收藏、历史和 UI 风格无回归。
6. API Key 仍只存在后端环境变量。
7. TypeScript、全部旧门禁、全部 V2 单测、开发者工具和真机关键路径均通过。
8. 任何未验证项均在验收清单中明确标注，不能以“预计可用”代替完成。
