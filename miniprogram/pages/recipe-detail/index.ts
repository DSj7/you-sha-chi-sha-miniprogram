import type { Ingredient } from '../../models/ingredient'
import type { Recipe, RecipeDifficulty, RecipeHeat, RecipeIngredientAmount } from '../../models/recipe'
import { getIngredientsByIds } from '../../services/ingredient.service'
import { getRecipeById } from '../../services/recipe.service'
import { readSelectedIngredientIds } from '../../stores/ingredient.store'
import {
  isFavoriteRecipe,
  recordRecipeHistory,
  toggleFavoriteRecipe
} from '../../stores/user.store'

interface IngredientView {
  id: string
  name: string
  icon: string
  amount: string
  owned: boolean
  statusText: string
}

interface StepView {
  order: number
  text: string
  heatText: string
  timerSeconds: number
  timerText: string
  tips: string
  image: string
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
  scoreText: string
  cookedText: string
  ingredientCount: number
  ingredients: IngredientView[]
  seasonings: IngredientView[]
  missingSeasoningCount: number
  steps: StepView[]
  stepCount: number
  requiredTools: string[]
}

interface RecipeDetailPageInstance {
  data: RecipeDetailData
  setData(data: Partial<RecipeDetailData>): void
  loadRecipeDetail(recipeId: string): Promise<void>
  goBack(): void
}

const DEFAULT_RECIPE_COVER = '/assets/images/recipe-placeholder.png'
const DEFAULT_STEP_IMAGE = '/assets/images/recipe-placeholder.png'

function getDetailLayoutMetrics(): Pick<RecipeDetailData, 'statusBarHeight' | 'navBarHeight' | 'capsuleReserveWidth'> {
  const systemInfo = wx.getSystemInfoSync()
  const statusBarHeight = systemInfo.statusBarHeight || 0
  const windowWidth = typeof (systemInfo as { windowWidth?: number }).windowWidth === 'number'
    ? (systemInfo as { windowWidth: number }).windowWidth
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

function getDatasetSeconds(event: { currentTarget?: { dataset?: { seconds?: number | string } } }): number {
  const value = event.currentTarget && event.currentTarget.dataset
    ? event.currentTarget.dataset.seconds
    : 0

  return typeof value === 'number' ? value : Number(value || 0)
}

function buildIngredientMap(ingredients: Ingredient[]): Map<string, Ingredient> {
  return new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]))
}

function buildAmountMap(amounts: RecipeIngredientAmount[]): Map<string, RecipeIngredientAmount> {
  return new Map(amounts.map((item) => [item.ingredientId, item]))
}

function buildIngredientViews(
  ids: string[],
  ingredientMap: Map<string, Ingredient>,
  amountMap: Map<string, RecipeIngredientAmount>,
  selectedSet: Set<string>
): IngredientView[] {
  return ids.map((id) => {
    const ingredient = ingredientMap.get(id)
    const amount = amountMap.get(id)
    const owned = selectedSet.has(id)

    return {
      id,
      name: amount ? amount.name : ingredient ? ingredient.name : id,
      icon: ingredient ? ingredient.icon : '•',
      amount: amount ? amount.amount : '适量',
      owned,
      statusText: owned ? '已拥有' : '缺少'
    }
  })
}

function buildStepViews(recipe: Recipe): StepView[] {
  return recipe.steps.map((item) => ({
    order: item.order,
    text: item.text,
    heatText: HEAT_TEXT[item.heat],
    timerSeconds: item.timerSeconds,
    timerText: formatTimer(item.timerSeconds),
    tips: item.tips,
    image: DEFAULT_STEP_IMAGE
  }))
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
    scoreText: '',
    cookedText: '',
    ingredientCount: 0,
    ingredients: [],
    seasonings: [],
    missingSeasoningCount: 0,
    steps: [],
    stepCount: 0,
    requiredTools: []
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
        errorTitle: '缺少菜谱参数',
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

      const recipe = await getRecipeById(recipeId)

      if (!recipe) {
        this.setData({
          loading: false,
          errorTitle: '菜谱找不到',
          errorMessage: `没有找到 ID 为 ${recipeId} 的菜谱。`
        })
        return
      }

      const selectedIds = await readSelectedIngredientIds()
      const selectedSet = new Set(selectedIds)
      const allIngredientIds = Array.from(new Set([
        ...recipe.requiredIngredientIds,
        ...recipe.optionalIngredientIds,
        ...recipe.seasoningIds
      ]))
      const ingredients = await getIngredientsByIds(allIngredientIds)
      const ingredientMap = buildIngredientMap(ingredients)
      const amountMap = buildAmountMap(recipe.ingredients)
      const foodIds = [
        ...recipe.requiredIngredientIds,
        ...recipe.optionalIngredientIds
      ]
      const foodViews = buildIngredientViews(foodIds, ingredientMap, amountMap, selectedSet)
      const seasoningViews = buildIngredientViews(recipe.seasoningIds, ingredientMap, amountMap, selectedSet)
      const favorite = await isFavoriteRecipe(recipe.id)
      await recordRecipeHistory(recipe.id)

      this.setData({
        loading: false,
        recipeId: recipe.id,
        coverImage: recipe.image || DEFAULT_RECIPE_COVER,
        imageFailed: false,
        isFavorite: favorite,
        recipeName: recipe.name,
        description: recipe.description,
        tags: recipe.tags.slice(0, 4),
        timeText: `${recipe.timeMinutes} 分钟`,
        difficultyText: DIFFICULTY_TEXT[recipe.difficulty],
        scoreText: `${recipe.score.toFixed(1)} 分`,
        cookedText: formatCookedCount(recipe.cookedCount),
        ingredientCount: foodViews.length,
        ingredients: foodViews,
        seasonings: seasoningViews,
        missingSeasoningCount: seasoningViews.filter((item) => !item.owned).length,
        steps: buildStepViews(recipe),
        stepCount: recipe.steps.length,
        requiredTools: recipe.requiredTools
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
    if (!this.data.recipeId) {
      this.goBack()
      return
    }

    this.loadRecipeDetail(this.data.recipeId)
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

    const isFavorite = await toggleFavoriteRecipe(this.data.recipeId)
    this.setData({ isFavorite })
    wx.showToast({
      title: isFavorite ? '已收藏' : '已取消收藏',
      icon: 'success'
    })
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

  onStepImageError(event: { currentTarget?: { dataset?: { order?: string } } }) {
    void event
  },

  onTimerTap(event: { currentTarget?: { dataset?: { seconds?: number | string } } }) {
    const seconds = getDatasetSeconds(event)
    const timerText = formatTimer(seconds)

    wx.showToast({
      title: timerText ? `建议计时 ${timerText}` : '该步骤无需计时',
      icon: 'none'
    })
  },

  onStartCooking() {
    wx.showToast({
      title: '按步骤开始做菜吧',
      icon: 'none'
    })
  }
})
