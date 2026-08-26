import type { Ingredient } from '../../../../models/ingredient'
import type { Recipe, RecipeDifficulty, RecipeHeat, RecipeIngredientAmount, RecipeStep } from '../../../../models/recipe'
import type { ShoppingListItemInput } from '../../../../models/shopping-list'
import { getIngredientsByIds } from '../../../../services/ingredient.service'
import { getRecipeAvailability, getRecipeById } from '../../../../services/recipe.service'
import { readSelectedIngredientIds } from '../../../../stores/ingredient.store'
import { startOrResumeCookingSessionStore } from '../../../../stores/cooking-session.store'
import {
  recordCookingHistoryStore,
  skipCookingFeedbackStore,
  submitCookingFeedbackStore
} from '../../../../stores/feedback.store'
import type { CookingFeedbackRating, CookingFeedbackTag } from '../../../../models/cooking'
import { addShoppingListStoreItems } from '../../../../stores/shopping-list.store'
import { createLocalRecipeSnapshot } from '../../../../utils/recipe-snapshot'
import { getRecipeDetailImage } from '../../../../utils/recipe-image'
import {
  isFavoriteRecipe,
  readBrowsingHistoryRecipeIds,
  readUserProfile,
  recordRecipeHistory,
  toRecommendationPreferences,
  toggleFavoriteRecipe
} from '../../../../stores/user.store'

interface IngredientView {
  id: string
  name: string
  icon: string
  image: string
  amount: string
  owned: boolean
  required: boolean
  statusText: string
}

interface AlternativeSuggestionView {
  id: string
  missingName: string
  substituteText: string
  explanation: string
  impact: string
  sourceText: string
  riskClass: string
}

interface PreparationAlternativeView {
  label: string
  ingredients: Array<{ id: string; name: string }>
}

interface MissingPreparationView extends IngredientView {
  selected: boolean
  isSeasoning: boolean
  alternativeIndex: number
  alternatives: PreparationAlternativeView[]
}

interface StepView {
  order: number
  instructions: string[]
  heatText: string
  heatClass: string
  timerSeconds: number
  timerText: string
  tips: string
}

interface CookingTipView {
  id: string
  stepText: string
  labelText: string
  detailText: string
  seconds: number
}

interface RecipeDetailData {
  statusBarHeight: number
  navBarHeight: number
  capsuleReserveWidth: number
  loading: boolean
  errorTitle: string
  errorMessage: string
  recipeId: string
  coverImage: string
  imageFailed: boolean
  isFavorite: boolean
  recipeName: string
  description: string
  tags: string[]
  timeText: string
  difficultyText: string
  servingsText: string
  scoreText: string
  matchText: string
  cookedText: string
  aiReason: string
  ownedIngredientCount: number
  missingIngredientCount: number
  optionalIngredientCount: number
  ownedIngredients: IngredientView[]
  missingIngredients: IngredientView[]
  optionalIngredients: IngredientView[]
  ownedSeasoningCount: number
  missingSeasoningCount: number
  ownedSeasonings: IngredientView[]
  missingSeasonings: IngredientView[]
  preparationItems: MissingPreparationView[]
  selectedPreparationCount: number
  addingToShoppingList: boolean
  alternativeSuggestions: AlternativeSuggestionView[]
  hasAlternativeSuggestions: boolean
  steps: StepView[]
  stepCount: number
  heatTips: CookingTipView[]
  timerTips: CookingTipView[]
  activeStepOrder: number
  cookingStarted: boolean
  startingCooking: boolean
  feedbackVisible: boolean
  feedbackSubmitting: boolean
  feedbackHistorySessionId: string
}

interface RecipeDetailPageInstance {
  data: RecipeDetailData
  setData(data: Partial<RecipeDetailData>): void
  loadRecipeDetail(recipeId: string): Promise<void>
  goBack(): void
}

const DEFAULT_RECIPE_COVER = '/assets/images/recipe-placeholder.png'
const MAX_STEP_LINE_LENGTH = 22

function getDetailLayoutMetrics(): Pick<RecipeDetailData, 'statusBarHeight' | 'navBarHeight' | 'capsuleReserveWidth'> {
  const windowInfo = wx.getWindowInfo()
  const statusBarHeight = windowInfo.statusBarHeight || 0
  const windowWidth = typeof windowInfo.windowWidth === 'number'
    ? windowInfo.windowWidth
    : 375
  const getMenuButtonRect = (wx as unknown as {
    getMenuButtonBoundingClientRect?: () => {
      top: number
      left: number
      height: number
    }
  }).getMenuButtonBoundingClientRect

  if (typeof getMenuButtonRect !== 'function') {
    return {
      statusBarHeight,
      navBarHeight: 48,
      capsuleReserveWidth: 116
    }
  }

  const menuRect = getMenuButtonRect()
  const verticalGap = Math.max(menuRect.top - statusBarHeight, 4)

  return {
    statusBarHeight,
    navBarHeight: menuRect.height + verticalGap * 2,
    capsuleReserveWidth: Math.max(windowWidth - menuRect.left + 12, 116)
  }
}

const DIFFICULTY_TEXT: Record<RecipeDifficulty, string> = {
  easy: '1 星难度',
  medium: '2 星难度',
  hard: '3 星难度'
}

const HEAT_TEXT: Record<RecipeHeat, string> = {
  none: '无需加热',
  low: '小火',
  medium: '中火',
  high: '大火'
}

const HEAT_CLASS: Record<RecipeHeat, string> = {
  none: 'none',
  low: 'low',
  medium: 'medium',
  high: 'high'
}

const HEAT_ADVICE: Record<RecipeHeat, string> = {
  none: '备菜阶段，不开火，先把食材切配好。',
  low: '小火慢煮或保温，避免糊底。',
  medium: '中火保持稳定翻炒，食材受热更均匀。',
  high: '大火快炒，动作要快，减少出水。'
}

function getRouteRecipeId(options: Record<string, string | undefined>): string {
  return options.recipeId || options.id || ''
}

function formatCookedCount(count: number): string {
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)} 万人做过`
  }

  return `${count} 人做过`
}

function formatTimer(seconds: number): string {
  if (seconds <= 0) {
    return ''
  }

  const minutes = Math.floor(seconds / 60)
  const restSeconds = seconds % 60

  if (minutes === 0) {
    return `${restSeconds} 秒`
  }

  if (restSeconds === 0) {
    return `${minutes} 分钟`
  }

  return `${minutes} 分 ${restSeconds} 秒`
}

function getDatasetNumber(
  event: { currentTarget?: { dataset?: { seconds?: number | string; order?: number | string } } },
  key: 'seconds' | 'order'
): number {
  const value = event.currentTarget && event.currentTarget.dataset
    ? event.currentTarget.dataset[key]
    : 0

  return typeof value === 'number' ? value : Number(value || 0)
}

function buildIngredientMap(ingredients: Ingredient[]): Map<string, Ingredient> {
  return new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]))
}

function buildAmountMap(amounts: RecipeIngredientAmount[]): Map<string, RecipeIngredientAmount> {
  return new Map(amounts.map((item) => [item.ingredientId, item]))
}

function ingredientName(id: string, ingredientMap: Map<string, Ingredient>, amountMap: Map<string, RecipeIngredientAmount>): string {
  const amount = amountMap.get(id)
  const ingredient = ingredientMap.get(id)

  return amount ? amount.name : ingredient ? ingredient.name : id
}

function buildIngredientViews(
  ids: string[],
  ingredientMap: Map<string, Ingredient>,
  amountMap: Map<string, RecipeIngredientAmount>,
  selectedSet: Set<string>,
  requiredSet: Set<string>
): IngredientView[] {
  return ids.map((id) => {
    const ingredient = ingredientMap.get(id)
    const amount = amountMap.get(id)
    const owned = selectedSet.has(id)
    const required = requiredSet.has(id)

    return {
      id,
      name: ingredientName(id, ingredientMap, amountMap),
      icon: ingredient ? ingredient.icon : '•',
      image: ingredient ? ingredient.image : '',
      amount: amount ? amount.amount : '适量',
      owned,
      required,
      statusText: owned ? '已有' : required ? '仍需准备' : '可选'
    }
  })
}

function splitStepText(text: string): string[] {
  const normalized = text.trim()

  if (!normalized) {
    return []
  }

  const lines: string[] = []
  let current = ''

  for (const char of normalized) {
    current += char

    if ('，。；、'.indexOf(char) >= 0 || current.length >= MAX_STEP_LINE_LENGTH) {
      lines.push(current.trim())
      current = ''
    }
  }

  if (current.trim()) {
    lines.push(current.trim())
  }

  return lines
}

function buildStepViews(recipe: Recipe): StepView[] {
  return recipe.steps.map((item) => ({
    order: item.order,
    instructions: splitStepText(item.text),
    heatText: HEAT_TEXT[item.heat],
    heatClass: HEAT_CLASS[item.heat],
    timerSeconds: item.timerSeconds,
    timerText: formatTimer(item.timerSeconds),
    tips: item.tips
  }))
}

function namesText(items: IngredientView[], fallback = '暂无'): string {
  return items.length > 0 ? items.map((item) => item.name).join('、') : fallback
}

function buildAiReason(
  recipe: Recipe,
  missingIngredients: IngredientView[],
  missingSeasonings: IngredientView[]
): string {
  if (missingIngredients.length === 0 && missingSeasonings.length === 0) {
    return `主料和调味都齐，${recipe.timeMinutes} 分钟内能完成，适合直接开做。`
  }

  if (missingIngredients.length === 0) {
    return `主料已齐，只差 ${missingSeasonings.length} 种调味，按步骤做并在出锅前少量补味。`
  }

  const tagText = recipe.tags.slice(0, 2).join('、')
  const prefix = tagText ? `${tagText}，` : ''

  return `${prefix}步骤短、火候清楚，补齐 ${namesText(missingIngredients)} 后更稳。`
}

function buildHeatTips(steps: RecipeStep[]): CookingTipView[] {
  return steps.map((item) => ({
    id: `heat-${item.order}`,
    stepText: `第 ${item.order} 步`,
    labelText: HEAT_TEXT[item.heat],
    detailText: HEAT_ADVICE[item.heat],
    seconds: 0
  }))
}

function buildTimerTips(steps: RecipeStep[]): CookingTipView[] {
  const tips = steps
    .filter((item) => item.timerSeconds > 0)
    .map((item) => ({
      id: `timer-${item.order}`,
      stepText: `第 ${item.order} 步`,
      labelText: formatTimer(item.timerSeconds),
      detailText: item.tips || '到时后再进入下一步，避免过熟或不入味。',
      seconds: item.timerSeconds
    }))

  if (tips.length > 0) {
    return tips
  }

  return [{
    id: 'timer-none',
    stepText: '全程',
    labelText: '看状态',
    detailText: '这道菜没有固定计时，按食材状态进入下一步。',
    seconds: 0
  }]
}

function buildPreparationItems(
  missingIngredients: IngredientView[],
  missingSeasonings: IngredientView[],
  suggestions: Array<{ missingIngredientId: string; substituteIngredientIds: string[]; substituteText: string }>,
  ingredientMap: Map<string, Ingredient>
): MissingPreparationView[] {
  return [...missingIngredients, ...missingSeasonings].map((item) => {
    const suggestion = suggestions.find((candidate) => candidate.missingIngredientId === item.id)
    let alternatives: PreparationAlternativeView[] = []
    if (suggestion) {
      const ingredients = suggestion.substituteIngredientIds
        .map((id) => ingredientMap.get(id))
        .filter((ingredient): ingredient is Ingredient => Boolean(ingredient))
        .map((ingredient) => ({ id: ingredient.id, name: ingredient.name }))
      alternatives = suggestion.substituteText.includes(' / ')
        ? ingredients.map((ingredient) => ({ label: ingredient.name, ingredients: [ingredient] }))
        : [{ label: suggestion.substituteText, ingredients }]
    }
    return {
      ...item,
      selected: true,
      isSeasoning: missingSeasonings.some((seasoning) => seasoning.id === item.id),
      alternativeIndex: -1,
      alternatives
    }
  })
}

Page({
  data: {
    statusBarHeight: 0,
    navBarHeight: 48,
    capsuleReserveWidth: 116,
    loading: true,
    errorTitle: '加载失败',
    errorMessage: '',
    recipeId: '',
    coverImage: DEFAULT_RECIPE_COVER,
    imageFailed: false,
    isFavorite: false,
    recipeName: '',
    description: '',
    tags: [],
    timeText: '',
    difficultyText: '',
    servingsText: '',
    scoreText: '',
    matchText: '',
    cookedText: '',
    aiReason: '',
    ownedIngredientCount: 0,
    missingIngredientCount: 0,
    optionalIngredientCount: 0,
    ownedIngredients: [],
    missingIngredients: [],
    optionalIngredients: [],
    ownedSeasoningCount: 0,
    missingSeasoningCount: 0,
    ownedSeasonings: [],
    missingSeasonings: [],
    preparationItems: [],
    selectedPreparationCount: 0,
    addingToShoppingList: false,
    alternativeSuggestions: [],
    hasAlternativeSuggestions: false,
    steps: [],
    stepCount: 0,
    heatTips: [],
    timerTips: [],
    activeStepOrder: 0,
    cookingStarted: false,
    startingCooking: false,
    feedbackVisible: false,
    feedbackSubmitting: false,
    feedbackHistorySessionId: ''
  },

  onLoad(this: RecipeDetailPageInstance, options: Record<string, string | undefined>) {
    const recipeId = getRouteRecipeId(options)

    this.setData({
      ...getDetailLayoutMetrics(),
      recipeId
    })

    if (!recipeId) {
      this.setData({
        loading: false,
        errorTitle: '菜谱不存在',
        errorMessage: '当前页面没有收到 recipeId，无法打开菜谱详情。'
      })
      return
    }

    this.loadRecipeDetail(recipeId)
  },

  async loadRecipeDetail(this: RecipeDetailPageInstance, recipeId: string) {
    try {
      this.setData({
        loading: true,
        errorMessage: ''
      })

      const selectedIds = await readSelectedIngredientIds()
      const [profile, recentRecipeIds] = await Promise.all([
        readUserProfile(),
        readBrowsingHistoryRecipeIds()
      ])
      const availability = await getRecipeAvailability(
        recipeId,
        selectedIds,
        toRecommendationPreferences(profile, recentRecipeIds)
      )
      const recipe = availability?.recipe

      if (!recipe) {
        this.setData({
          loading: false,
          errorTitle: '菜谱不存在',
          errorMessage: `没有找到 ID 为 ${recipeId} 的菜谱。`
        })
        return
      }

      const selectedSet = new Set(selectedIds)
      const allIngredientIds = Array.from(new Set([
        ...selectedIds,
        ...recipe.requiredIngredientIds,
        ...recipe.optionalIngredientIds,
        ...recipe.seasoningIds,
        ...(availability?.substituteSuggestions || []).flatMap((suggestion) => suggestion.substituteIngredientIds)
      ]))
      const allIngredients = await getIngredientsByIds(allIngredientIds)
      const ingredientMap = buildIngredientMap(allIngredients)
      const amountMap = buildAmountMap(recipe.ingredients)
      const requiredSet = new Set(recipe.requiredIngredientIds)
      const seasoningSet = new Set(recipe.seasoningIds)
      const foodIds = [
        ...recipe.requiredIngredientIds,
        ...recipe.optionalIngredientIds
      ]
      const foodViews = buildIngredientViews(foodIds, ingredientMap, amountMap, selectedSet, requiredSet)
      const seasoningViews = buildIngredientViews(recipe.seasoningIds, ingredientMap, amountMap, selectedSet, seasoningSet)
      const ownedIngredients = foodViews.filter((item) => item.owned)
      const missingIngredients = foodViews.filter((item) => !item.owned && item.required)
      const optionalIngredients = foodViews.filter((item) => !item.owned && !item.required)
      const ownedSeasonings = seasoningViews.filter((item) => item.owned)
      const missingSeasonings = seasoningViews.filter((item) => !item.owned)
      const alternativeSuggestions = (availability?.substituteSuggestions || []).map((suggestion) => ({
        id: suggestion.missingIngredientId,
        missingName: suggestion.missingIngredientName,
        substituteText: suggestion.substituteText,
        explanation: suggestion.explanation,
        impact: suggestion.impact,
        sourceText: suggestion.source === 'ai' ? 'AI 主厨建议' : '本地主厨建议',
        riskClass: suggestion.risk === 'high' ? 'risk-high' : suggestion.risk === 'medium' ? 'risk-medium' : 'risk-low'
      }))
      const preparationItems = buildPreparationItems(
        missingIngredients,
        missingSeasonings,
        availability?.substituteSuggestions || [],
        ingredientMap
      )
      const favorite = await isFavoriteRecipe(recipe.id)
      await recordRecipeHistory(recipe.id)

      this.setData({
        loading: false,
        recipeId: recipe.id,
        coverImage: getRecipeDetailImage(recipe.id),
        imageFailed: false,
        isFavorite: favorite,
        recipeName: recipe.name,
        description: recipe.description,
        tags: recipe.tags.slice(0, 4),
        timeText: `${recipe.timeMinutes} 分钟`,
        difficultyText: DIFFICULTY_TEXT[recipe.difficulty],
        servingsText: `${recipe.servings} 人份`,
        scoreText: `${recipe.score.toFixed(1)} 分`,
        matchText: `${Math.round(((recipe.requiredIngredientIds.length - missingIngredients.length) / Math.max(recipe.requiredIngredientIds.length, 1)) * 100)}%`,
        cookedText: formatCookedCount(recipe.cookedCount),
        aiReason: availability?.aiReason || availability?.reason || buildAiReason(recipe, missingIngredients, missingSeasonings),
        ownedIngredientCount: ownedIngredients.length,
        missingIngredientCount: missingIngredients.length,
        optionalIngredientCount: optionalIngredients.length,
        ownedIngredients,
        missingIngredients,
        optionalIngredients,
        ownedSeasoningCount: ownedSeasonings.length,
        missingSeasoningCount: missingSeasonings.length,
        ownedSeasonings,
        missingSeasonings,
        preparationItems,
        selectedPreparationCount: preparationItems.length,
        addingToShoppingList: false,
        alternativeSuggestions,
        hasAlternativeSuggestions: alternativeSuggestions.length > 0,
        steps: buildStepViews(recipe),
        stepCount: recipe.steps.length,
        heatTips: buildHeatTips(recipe.steps),
        timerTips: buildTimerTips(recipe.steps),
        activeStepOrder: 0,
        cookingStarted: false,
        startingCooking: false
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorTitle: '数据加载失败',
        errorMessage: '菜谱详情读取失败，请稍后重试。'
      })
    }
  },

  onRetry(this: RecipeDetailPageInstance) {
    if (!this.data.recipeId || this.data.errorTitle === '菜谱不存在') {
      wx.switchTab({ url: '/pages/index/index' })
      return
    }

    this.loadRecipeDetail(this.data.recipeId)
  },

  goToRanking() {
    wx.switchTab({ url: '/pages/ranking/index' })
  },

  goBack() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack({
        delta: 1
      })
      return
    }

    wx.switchTab({
      url: '/pages/index/index'
    })
  },

  async onFavoriteTap(this: RecipeDetailPageInstance) {
    if (!this.data.recipeId) {
      return
    }

    try {
      const isFavorite = await toggleFavoriteRecipe(this.data.recipeId)
      this.setData({ isFavorite })
      wx.showToast({
        title: isFavorite ? '已收入收藏' : '已取消收藏',
        icon: 'none'
      })
    } catch (_error) {
      wx.showToast({
        title: '收藏没有保存成功，请稍后再试',
        icon: 'none'
      })
    }
  },

  onAskAiTap(this: RecipeDetailPageInstance) {
    if (!this.data.recipeId) {
      wx.showToast({
        title: '缺少菜谱信息',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: `/packages/ai/pages/ai-chat/index?recipeId=${encodeURIComponent(this.data.recipeId)}`
    })
  },

  onPreparationSelectionChange(
    this: RecipeDetailPageInstance,
    event: { detail?: { ingredientId?: string; selected?: boolean } }
  ) {
    const ingredientId = event.detail?.ingredientId || ''
    const preparationItems = this.data.preparationItems.map((item) => item.id === ingredientId
      ? { ...item, selected: event.detail?.selected === true }
      : item)
    this.setData({
      preparationItems,
      selectedPreparationCount: preparationItems.filter((item) => item.selected).length
    })
  },

  onPreparationAlternativeChange(
    this: RecipeDetailPageInstance,
    event: { detail?: { ingredientId?: string; alternativeIndex?: number } }
  ) {
    const ingredientId = event.detail?.ingredientId || ''
    const alternativeIndex = Number(event.detail?.alternativeIndex ?? -1)
    this.setData({
      preparationItems: this.data.preparationItems.map((item) => item.id === ingredientId
        ? { ...item, alternativeIndex, selected: true }
        : item),
      selectedPreparationCount: this.data.preparationItems.filter((item) => item.selected || item.id === ingredientId).length
    })
  },

  onSelectAllPreparation(this: RecipeDetailPageInstance) {
    const shouldSelect = this.data.selectedPreparationCount !== this.data.preparationItems.length
    const preparationItems = this.data.preparationItems.map((item) => ({ ...item, selected: shouldSelect }))
    this.setData({
      preparationItems,
      selectedPreparationCount: shouldSelect ? preparationItems.length : 0
    })
  },

  async onAddToShoppingList(this: RecipeDetailPageInstance) {
    if (this.data.addingToShoppingList) return
    const inputs: ShoppingListItemInput[] = []
    this.data.preparationItems.filter((item) => item.selected).forEach((item) => {
      const alternative = item.alternativeIndex >= 0 ? item.alternatives[item.alternativeIndex] : undefined
      if (alternative) {
        alternative.ingredients.forEach((ingredient) => inputs.push({
          ingredientId: ingredient.id,
          name: ingredient.name,
          amountText: '适量',
          sourceRecipeId: this.data.recipeId,
          sourceRecipeName: this.data.recipeName,
          note: `替代 ${item.name}`
        }))
        return
      }
      inputs.push({
        ingredientId: item.id,
        name: item.name,
        amountText: item.amount,
        sourceRecipeId: this.data.recipeId,
        sourceRecipeName: this.data.recipeName,
        note: item.isSeasoning ? '调味料' : ''
      })
    })
    if (inputs.length === 0) {
      wx.showToast({ title: '请先选择要准备的食材', icon: 'none' })
      return
    }
    this.setData({ addingToShoppingList: true })
    const result = await addShoppingListStoreItems(inputs)
    this.setData({ addingToShoppingList: false })
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    const blockedText = result.data.blockedNames.length > 0
      ? `，已拦截 ${result.data.blockedNames.join('、')}`
      : ''
    wx.showToast({
      title: `已加入购物清单${blockedText}`,
      icon: result.data.blockedNames.length > 0 ? 'none' : 'success'
    })
  },

  goToShoppingList() {
    wx.navigateTo({ url: '/packages/account/pages/shopping-list/index' })
  },

  onImageError(this: RecipeDetailPageInstance) {
    if (this.data.imageFailed) {
      return
    }

    this.setData({
      coverImage: DEFAULT_RECIPE_COVER,
      imageFailed: true
    })
  },

  onTimerTap(event: { currentTarget?: { dataset?: { seconds?: number | string } } }) {
    const seconds = getDatasetNumber(event, 'seconds')
    const timerText = formatTimer(seconds)

    wx.showToast({
      title: timerText ? `建议计时 ${timerText}` : '该步骤无需计时',
      icon: 'none'
    })
  },

  onStepTap(this: RecipeDetailPageInstance, event: { currentTarget?: { dataset?: { order?: number | string } } }) {
    const order = getDatasetNumber(event, 'order')

    if (order <= 0) {
      return
    }

    this.setData({
      activeStepOrder: order,
      cookingStarted: true
    })
  },

  async onStartCooking(this: RecipeDetailPageInstance) {
    if (this.data.startingCooking || !this.data.recipeId) {
      return
    }

    this.setData({ startingCooking: true })

    try {
      const recipe = await getRecipeById(this.data.recipeId)
      if (!recipe || recipe.steps.length === 0) {
        this.setData({ startingCooking: false })
        wx.showToast({ title: '这份菜谱暂时没有可用步骤', icon: 'none' })
        return
      }

      const result = await startOrResumeCookingSessionStore({
        recipeId: recipe.id,
        recipeSource: 'local',
        recipeSnapshot: createLocalRecipeSnapshot(recipe)
      })

      if (!result.ok) {
        this.setData({ startingCooking: false })
        if (result.canReset) {
          wx.navigateTo({
            url: '/packages/recipes/pages/cooking-mode/index?sessionId=repair-cooking-progress'
          })
          return
        }
        wx.showToast({ title: result.message, icon: 'none' })
        return
      }

      this.setData({
        activeStepOrder: result.data.session.currentStepIndex + 1,
        cookingStarted: true,
        startingCooking: false
      })
      wx.navigateTo({
        url: `/packages/recipes/pages/cooking-mode/index?sessionId=${encodeURIComponent(result.data.session.id)}&resumed=${result.data.resumed ? '1' : '0'}`
      })
    } catch (_error) {
      this.setData({ startingCooking: false })
      wx.showToast({ title: '料理模式准备失败，请稍后再试', icon: 'none' })
    }
  },

  async onMadeItTap(this: RecipeDetailPageInstance) {
    if (!this.data.recipeId || this.data.feedbackSubmitting) return
    const feedbackHistorySessionId = `manual:${this.data.recipeId}:${Date.now()}`
    this.setData({ feedbackVisible: true, feedbackHistorySessionId })
    const result = await recordCookingHistoryStore({
      sessionId: feedbackHistorySessionId,
      recipeId: this.data.recipeId,
      recipeName: this.data.recipeName,
      completedAt: Date.now()
    })
    if (!result.ok) wx.showToast({ title: result.message, icon: 'none' })
  },

  async onFeedbackSubmit(
    this: RecipeDetailPageInstance,
    event: {
      detail?: {
        rating?: CookingFeedbackRating
        tags?: CookingFeedbackTag[]
        note?: string
      }
    }
  ) {
    if (!event.detail?.rating || this.data.feedbackSubmitting) return
    this.setData({ feedbackSubmitting: true })
    const recipe = await getRecipeById(this.data.recipeId)
    const result = await submitCookingFeedbackStore({
      sessionId: this.data.feedbackHistorySessionId,
      recipeId: this.data.recipeId,
      recipeName: this.data.recipeName,
      rating: event.detail.rating,
      tags: event.detail.tags || [],
      note: event.detail.note || '',
      recipeTags: recipe?.tags || this.data.tags,
      ingredientIds: recipe?.ingredientIds || []
    })
    this.setData({ feedbackSubmitting: false })
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    this.setData({ feedbackVisible: false })
    wx.showToast({ title: '已记录你的口味偏好', icon: 'success' })
  },

  async onFeedbackSkip(this: RecipeDetailPageInstance) {
    if (this.data.feedbackSubmitting) return
    this.setData({ feedbackSubmitting: true })
    const result = await skipCookingFeedbackStore({
      sessionId: this.data.feedbackHistorySessionId,
      recipeId: this.data.recipeId,
      recipeName: this.data.recipeName,
      completedAt: Date.now()
    })
    this.setData({ feedbackSubmitting: false })
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    this.setData({ feedbackVisible: false })
  }
})
