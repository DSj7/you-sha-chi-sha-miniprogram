# UI Polish Plan

## 1. 当前主要问题

当前项目已经具备完整功能链路，但 UI/UX 还停留在“功能可用”阶段，离真实用户可持续使用还有明显差距。主要问题如下：

1. 视觉语言不够统一
   - 全局已有 `app.wxss` 里的颜色、圆角、字号、间距、阴影 token，但页面中仍大量硬编码 `#ff8b3c`、`#fffaf3`、`24rpx`、`28rpx`、`999rpx`、`0 10rpx 28rpx` 等值。
   - 卡片圆角混用 `18rpx`、`20rpx`、`22rpx`、`24rpx`、`28rpx`、`32rpx`、`999rpx`，同类信息块视觉重量不一致。
   - 按钮样式混杂：主按钮有纯色、渐变、白底橙字、黑底白字；次按钮有浅橙、描边、文字按钮、圆角 8rpx 方按钮，用户难以形成稳定认知。
   - 标题层级不统一：首页、推荐页、菜谱详情、AI 生成页、我的页面分别使用不同字号和字重。

2. 页面结构和导航不统一
   - 首页是沉浸式橙色 hero。
   - 选择食材页和冰箱识别页是橙色顶部栏。
   - AI 推荐页是普通页面标题。
   - AI 生成页是浅色 sticky 顶栏。
   - 菜谱详情页是图片 hero + fixed 顶栏。
   - AI 聊天页没有统一导航区，直接进入上下文面板。
   - 我的页面没有顶部标题或明确页面入口层级。

3. 首页入口过多，主路径不够突出
   - 首页同时出现搜索、常用食材、已选食材、6 个功能入口、推荐菜谱列表。
   - “选择食材”“拍照识别”“AI 生成菜谱”“今日推荐”“热门榜单”“我的收藏”权重接近，真实用户首次进入时不容易判断应该先做什么。
   - 已选食材卡片和常用食材卡片都在首页上半屏附近，可能造成“先选还是去选择页”的路径重复。

4. 推荐页信息过载
   - `recipe-list` 同时展示已选食材、推荐偏好、四组筛选、排序、菜谱卡片、缺失食材、替代建议、AI 推荐理由。
   - 菜谱卡片内容过长，扫描效率低，核心行动“看详情/开始做”不够突出。
   - AI 来源、匹配度、缺失食材、替代建议、AI 理由都在一级卡片里，视觉噪音偏高。

5. AI 相关入口和页面职责边界不清晰
   - 首页有 “AI 生成菜谱”，推荐页也强调 AI 重排，菜谱详情可进入 AI 助手，AI 聊天页又可推荐菜谱。
   - 用户不容易理解“基础推荐”“AI 生成菜谱”“AI 做菜助手”三者分别解决什么问题。
   - AI 生成页表单项很多，缺少分组节奏和底部固定提交区，生成按钮可能被长表单淹没。

6. 表单和可操作控件不够产品化
   - chip、picker、stepper、input 在 `generated-recipe` 和 `profile` 两处重复实现，视觉差异明显。
   - `profile` 页大量 chip 使用 `8rpx` 方角，与其他页面 pill 风格冲突。
   - 部分按钮只有文字，没有足够的状态区分；禁用态主要依赖透明度，不够清晰。

7. 移动端可读性和信息密度风险
   - 首页 feature grid 三列在小屏上文字和图形容易拥挤。
   - AI 聊天页顶部上下文、快捷问题、消息列表、输入栏同时占用高度，消息可视区域偏小。
   - 冰箱识别页底部三按钮并排，短屏或长文案下容易拥挤。

## 2. 每个页面需要优化的内容

### 首页 `miniprogram/pages/index`

目标：把首页变成清晰的“先告诉我家里有什么，再获得推荐”的主入口。

需要优化：
- 明确主 CTA：优先突出“选择食材”或“拍照识别”，弱化次级入口。
- 功能入口重新分组：把“AI 生成菜谱”“今日推荐”“热门榜单”“我的收藏”降为二级入口或合并到更清晰的功能区。
- 控制首屏信息量：搜索、常用食材、已选食材、功能宫格、推荐列表不应全部抢占首屏。
- 统一 hero、卡片、搜索框、功能卡片的圆角、阴影和间距。
- 首页推荐卡片只展示必要信息，避免和推荐页重复。

### 选择食材页 `miniprogram/pages/ingredients`

目标：让用户快速选择食材并明确下一步。

需要优化：
- 顶部导航样式与其他二级页统一。
- 左侧分类栏、右侧食材列表、底部确认栏的层级更清楚。
- 减少本页中和 `ingredient-card` 组件重复的本地样式。
- 统一清空按钮、确认按钮、已选 chip 的视觉状态。
- 底部栏增加更明确的下一步文案，例如“去看推荐”，避免只停留在“确认选择”。

### 推荐页 `miniprogram/pages/recipe-list`

目标：提升扫描效率，把复杂 AI 信息折叠到合适层级。

需要优化：
- 筛选区默认收起或压缩，避免推荐结果被推到过低位置。
- 菜谱卡片改为“主图 + 菜名 + 匹配度 + 时间/难度 + 关键缺失 + 查看详情”。
- 替代建议、AI 推荐理由改为展开态或详情页内容，不在列表页完整展示。
- 排序控件统一为 segmented control 样式。
- 已选食材卡片和筛选卡片统一圆角、阴影、标题层级。

### 菜谱详情页 `miniprogram/pages/recipe-detail`

目标：让用户能快速判断能不能做、怎么做，并顺畅进入做菜/AI 助手。

需要优化：
- 顶部 fixed 导航与 hero 图片的遮罩层级再打磨，避免视觉压迫。
- 统一详情页 section 标题样式，减少过多装饰线。
- 食材/调味料“已有/缺少”的颜色和标签样式需要与推荐页一致。
- 步骤区提升可读性：步骤编号、图片、火候、计时、提示的层级要更稳定。
- 底部主行动可以补充 AI 助手入口，但不能和“开始做菜”抢主次。

### AI 推荐页 `miniprogram/pages/generated-recipe`

这里实际是 “AI 生成菜谱” 页面。

目标：降低长表单压力，让用户理解填写这些条件是为了生成新菜谱。

需要优化：
- 顶部和其他二级页统一，不再独立使用一套浅色 sticky nav。
- 表单分为“食材”“口味限制”“烹饪条件”三组，减少连续卡片堆叠。
- 主生成按钮固定在底部或形成明确提交区。
- picker、stepper、chip、input 与我的页共用样式规范。
- 结果态和菜谱详情页统一 section/card 样式，减少生成页结果态像独立产品。
- “基础推荐”和“AI 生成”的关系需要用更短文案说明。

### AI 聊天页 `miniprogram/pages/ai-chat`

目标：把 AI 助手打磨成做菜过程中的辅助工具，而不是另一个复杂首页。

需要优化：
- 顶部上下文面板压缩高度，只保留当前菜谱/步骤和一个展开入口。
- 过敏、口味、厨具等上下文 chips 可折叠，避免占据聊天空间。
- 快捷问题区保留 3-5 个高频问题，避免横向列表过长。
- 消息气泡、操作按钮、错误提示样式与全局按钮/chip 系统一致。
- 输入栏按钮状态更明确，禁用态、生成中、停止生成要统一。

### 冰箱识别页 `miniprogram/pages/fridge-scan`

目标：让拍照识别流程更像一个可控的确认流程。

需要优化：
- 顶部 hero 与选择食材页统一，突出“拍照/相册”两个主要入口。
- 识别结果卡片的选中、低置信度、未知结果三种状态需要更强区分。
- “修改”“删除”“确认”按钮视觉层级需要统一。
- 底部三按钮容易拥挤，建议改为一个主按钮 + 一个次操作，或根据状态动态显示。
- 空状态、错误态、fallback 手动选择的文案和组件样式统一。

### 我的页面 `miniprogram/pages/profile`

目标：把设置页从“表单堆叠”打磨成清晰的个人偏好中心。

需要优化：
- 增加稳定的页面标题/顶部结构，与 tab 页风格一致。
- 个人信息、统计、推荐设置、菜单、历史记录之间的间距和层级需要重新整理。
- `save-button`、chip、input、stepper 当前使用 8rpx 方角，和全站 pill/card 风格冲突，需要统一。
- 个性化设置太长，建议按“推荐偏好”“限制条件”“厨具与常用食材”分组。
- 保存按钮位置需要更清晰，可做为设置卡片固定/吸底操作或分组内主按钮。

## 3. 需要修改的文件

全局样式与组件：
- `miniprogram/app.wxss`
- `miniprogram/app.json`
- `miniprogram/components/search-bar/index.wxss`
- `miniprogram/components/feature-card/index.wxss`
- `miniprogram/components/recipe-card/index.wxss`
- `miniprogram/components/ingredient-card/index.wxss`
- `miniprogram/components/ingredient-chip/index.wxss`
- `miniprogram/components/bottom-action-bar/index.wxss`
- `miniprogram/components/empty-state/index.wxss`
- `miniprogram/components/error-state/index.wxss`
- `miniprogram/components/loading-state/index.wxss`

页面：
- `miniprogram/pages/index/index.wxml`
- `miniprogram/pages/index/index.wxss`
- `miniprogram/pages/ingredients/index.wxml`
- `miniprogram/pages/ingredients/index.wxss`
- `miniprogram/pages/recipe-list/index.wxml`
- `miniprogram/pages/recipe-list/index.wxss`
- `miniprogram/pages/recipe-detail/index.wxml`
- `miniprogram/pages/recipe-detail/index.wxss`
- `miniprogram/pages/generated-recipe/index.wxml`
- `miniprogram/pages/generated-recipe/index.wxss`
- `miniprogram/pages/ai-chat/index.wxml`
- `miniprogram/pages/ai-chat/index.wxss`
- `miniprogram/pages/fridge-scan/index.wxml`
- `miniprogram/pages/fridge-scan/index.wxss`
- `miniprogram/pages/profile/index.wxml`
- `miniprogram/pages/profile/index.wxss`

可能需要同步检查：
- `miniprogram/pages/ranking/index.wxml`
- `miniprogram/pages/ranking/index.wxss`
- `miniprogram/pages/favorites/index.wxml`
- `miniprogram/pages/favorites/index.wxss`

## 4. 优化优先级

### P0：建立统一视觉规范

- 收敛全局 token：颜色、字号、圆角、阴影、间距、按钮高度。
- 统一主按钮、次按钮、文字按钮、危险按钮、禁用态。
- 统一 card、section title、chip、input、picker、stepper、bottom bar。
- 统一二级页面顶部导航。

### P1：打磨核心用户路径

核心路径：
1. 首页
2. 选择食材或冰箱识别
3. 推荐页
4. 菜谱详情页
5. 开始做菜或进入 AI 聊天

需要优先优化这些页面的信息层级、按钮主次和页面节奏。

### P2：整理 AI 相关体验

- 明确“基础推荐”“AI 生成菜谱”“AI 做菜助手”的入口和职责。
- AI 生成页降低表单压力。
- AI 聊天页压缩上下文面板，释放聊天空间。
- AI 错误态、生成中、fallback 状态统一。

### P3：完善个人中心和历史/收藏体验

- 我的页面重组设置分组。
- 收藏、历史、榜单页面跟随统一组件规范。
- 细化空状态、加载态、错误态文案。

## 5. 验收标准

视觉一致性：
- 同类按钮在所有页面的高度、圆角、字号、颜色和禁用态一致。
- 同类卡片在所有页面的圆角、阴影、内边距一致。
- 页面主标题、分区标题、正文、辅助文案的字号层级稳定。
- 页面背景、卡片背景、边框色、强调色全部优先使用 `app.wxss` token。
- 页面不再出现大量一次性硬编码颜色和阴影。

流程清晰度：
- 新用户从首页能在 5 秒内理解主要操作是“选择/识别食材，再获取推荐”。
- 首页首屏只保留 1 个主行动和少量必要入口。
- 推荐页首屏能看到推荐结果或明确的下一步，不被筛选区完全占据。
- AI 生成、AI 推荐、AI 聊天三种能力入口清晰，不互相混淆。

可用性：
- 底部固定按钮不遮挡内容，安全区适配正常。
- 小屏下按钮文案不溢出，三列/多按钮区域不拥挤。
- 长列表页面滚动顺畅，关键信息可快速扫描。
- 识别失败、AI 失败、无结果、未选择食材等状态都有明确下一步。

实现约束：
- 本轮之后的 UI 修改应优先复用/扩展全局 token 和现有组件。
- 不新增业务功能，不改变 AI 逻辑和数据结构。
- 优先调整 WXML/WXSS 和少量展示状态，不做大规模 TypeScript 重构。
- 每完成一个页面，应至少在微信开发者工具或截图中检查首屏、滚动中段、底部固定栏三个状态。
