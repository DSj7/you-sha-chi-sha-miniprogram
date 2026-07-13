import type { Ingredient } from '../../models/ingredient'
import type { RecipeRecommendation } from '../../models/recommendation'
import {
  getCommonIngredients,
  getIngredientsByIds
} from '../../services/ingredient.service'
import {
  getRecommendedRecipes,
  getPopularRecipes,
  searchRecipes
} from '../../services/recipe.service'
import {
  clearSelectedIngredientIds,
  readSelectedIngredientIds,
  toggleIngredientSelection
} from '../../stores/ingredient.store'
import {
  readBrowsingHistoryRecipeIds,
  readUserProfile,
  toRecommendationPreferences
} from '../../stores/user.store'

interface HomeIngredientView {
  id: string
  name: string
  icon: string
  selected: boolean
}

interface HomeRecipeView {
  id: string
  name: string
  description: string
  tag: string
  timeText: string
  scoreText: string
  matchRateText: string
  reason: string
  coverImage: string
}

interface HomePageData {
  statusBarHeight: number
  navBarHeight: number
  capsuleReserveWidth: number
  loading: boolean
  errorMessage: string
  emptyMessage: string
  recipeStatus: 'initial' | 'loading' | 'success' | 'empty' | 'error'
  recipeErrorMessage: string
  recipeSectionTitle: string
  query: string
  selectedIngredientIds: string[]
  selectedIngredientNames: string[]
  selectedSummaryText: string
  commonIngredients: HomeIngredientView[]
  recipes: HomeRecipeView[]
  recipeEmpty: boolean
  hasSearched: boolean
}

interface LoadOptions {
  silent?: boolean
}

interface IndexPageInstance {
  data: HomePageData
  setData(data: Partial<HomePageData>): void
  loadHomeData(options?: LoadOptions): Promise<void>
  refreshRecipes(): Promise<void>
  onSearchTap(): Promise<void>
  updateRecipeSection(selectedIngredientIds: string[], options?: { loading?: boolean }): Promise<HomeRecipeView[]>
  goToFridgeScan(): void
  goToGeneratedRecipe(): void
  goToIngredients(): void
  goToRecipeList(): void
  goToRanking(): void
  goToFavorites(): void
}

const DEFAULT_RECIPE_COVER = '/assets/images/recipe-placeholder.png'
const HOME_RECIPE_LIMIT = 8

function getHomeLayoutMetrics(): Pick<HomePageData, 'statusBarHeight' | 'navBarHeight' | 'capsuleReserveWidth'> {
  const systemInfo = wx.getSystemInfoSync()
  const statusBarHeight = systemInfo.statusBarHeight || 0
  const windowWidth = typeof (systemInfo as { windowWidth?: number }).windowWidth === 'number'
    ? (systemInfo as { windowWidth: number }).windowWidth
    : 375

  let navBarHeight = 44
  let capsuleReserveWidth = 112
  const getMenuButtonRect = (wx as unknown as {
    getMenuButtonBoundingClientRect?: () => {
      top: number
      left: number
      height: number
    }
  }).getMenuButtonBoundingClientRect

  if (typeof getMenuButtonRect === 'function') {
    const menuRect = getMenuButtonRect()
    const verticalGap = Math.max(menuRect.top - statusBarHeight, 4)

    navBarHeight = menuRect.height + verticalGap * 2
    capsuleReserveWidth = Math.max(windowWidth - menuRect.left + 12, 104)
  }

  return {
    statusBarHeight,
    navBarHeight,
    capsuleReserveWidth
  }
}

function toIngredientView(
  ingredient: Ingredient,
  selectedIngredientIds: string[]
): HomeIngredientView {
  return {
    id: ingredient.id,
    name: ingredient.name,
    icon: ingredient.icon,
    selected: selectedIngredientIds.includes(ingredient.id)
  }
}

function toRecipeView(item: RecipeRecommendation): HomeRecipeView {
  const recipe = item.recipe
  const primaryTag = recipe.tags[0] || '家常菜'
  const hasSelected = item.matchedIngredientIds.length > 0 || item.matchRate > 0

  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    tag: primaryTag,
    timeText: `${recipe.timeMinutes} 分钟`,
    scoreText: recipe.score.toFixed(1),
    matchRateText: hasSelected ? `匹配 ${item.matchRate}%` : '热门',
    reason: primaryTag,
    coverImage: recipe.image || DEFAULT_RECIPE_COVER
  }
}

function buildSelectedSummaryText(names: string[]): string {
  if (names.length === 0) {
    return '选择家中已有食材，为你智能推荐'
  }

  return `已选 ${names.length} 种：${names.join('、')}`
}

function getEventValue(event: { detail?: { value?: string } }): string {
  return event.detail && typeof event.detail.value === 'string'
    ? event.detail.value
    : ''
}

function getDatasetId(event: { currentTarget?: { dataset?: { id?: string } }, detail?: { recipeId?: string; ingredientId?: string } }): string {
  if (event.detail && event.detail.recipeId) {
    return event.detail.recipeId
  }

  if (event.detail && event.detail.ingredientId) {
    return event.detail.ingredientId
  }

  return event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.id
    ? event.currentTarget.dataset.id
    : ''
}

Page({
  data: {
    statusBarHeight: 0,
    navBarHeight: 44,
    capsuleReserveWidth: 112,
    loading: true,
    errorMessage: '',
    emptyMessage: '换个关键词试试，或先选择家里现有食材。',
    recipeStatus: 'loading',
    recipeErrorMessage: '',
    recipeSectionTitle: '热门菜谱',
    query: '',
    selectedIngredientIds: [],
    selectedIngredientNames: [],
    selectedSummaryText: '选择家中已有食材，为你智能推荐',
    commonIngredients: [],
    recipes: [],
    recipeEmpty: false,
    hasSearched: false
  },

  onLoad(this: IndexPageInstance) {
    this.setData(getHomeLayoutMetrics())
    this.loadHomeData()
  },

  onShow(this: IndexPageInstance) {
    if (this.data.commonIngredients.length > 0) {
      this.loadHomeData({ silent: true })
    }
  },

  async loadHomeData(this: IndexPageInstance, options: LoadOptions = {}) {
    try {
      if (!options.silent) {
        this.setData({
          loading: true,
          errorMessage: ''
        })
      }

      const selectedIngredientIds = await readSelectedIngredientIds()
      const commonIngredients = await getCommonIngredients(10)
      const selectedIngredients = await getIngredientsByIds(selectedIngredientIds)
      const selectedIngredientNames = selectedIngredients.map((ingredient) => ingredient.name)
      const recipeViews = await this.updateRecipeSection(selectedIngredientIds, {
        loading: !options.silent
      })

      this.setData({
        loading: false,
        errorMessage: '',
        selectedIngredientIds,
        selectedIngredientNames,
        selectedSummaryText: buildSelectedSummaryText(selectedIngredientNames),
        commonIngredients: commonIngredients.map((ingredient) => toIngredientView(ingredient, selectedIngredientIds)),
        emptyMessage: this.data.query.trim()
          ? '没有找到相关菜谱，可以换个菜名或食材试试。'
          : selectedIngredientIds.length > 0
            ? '可以减少一种食材，或查看热门菜谱。'
            : '当前暂无热门菜谱，请稍后重试。',
        recipeEmpty: recipeViews.length === 0
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: '首页数据读取失败，请重试。'
      })
    }
  },

  async refreshRecipes(this: IndexPageInstance) {
    const selectedIngredientIds = await readSelectedIngredientIds()
    const selectedIngredients = await getIngredientsByIds(selectedIngredientIds)
    const selectedIngredientNames = selectedIngredients.map((ingredient) => ingredient.name)

    const commonIngredients = this.data.commonIngredients.map((ingredient) => ({
      ...ingredient,
      selected: selectedIngredientIds.includes(ingredient.id)
    }))

    const recipeViews = await this.updateRecipeSection(selectedIngredientIds)

    this.setData({
      selectedIngredientIds,
      selectedIngredientNames,
      selectedSummaryText: buildSelectedSummaryText(selectedIngredientNames),
      commonIngredients,
      recipeEmpty: recipeViews.length === 0
    })
  },

  async updateRecipeSection(this: IndexPageInstance, selectedIngredientIds: string[], options: { loading?: boolean } = {}) {
    if (options.loading !== false) {
      this.setData({
        recipes: [],
        recipeEmpty: false,
        recipeStatus: 'loading',
        recipeErrorMessage: '',
        recipeSectionTitle: selectedIngredientIds.length > 0 ? '为你推荐' : '热门菜谱'
      })
    }

    try {
      const query = this.data.query.trim()
      const [profile, recentRecipeIds] = await Promise.all([
        readUserProfile(),
        readBrowsingHistoryRecipeIds()
      ])
      const preference = toRecommendationPreferences(profile, recentRecipeIds)
      const recommendations = query
        ? await searchRecipes(query, selectedIngredientIds, 12, preference)
        : selectedIngredientIds.length > 0
          ? await getRecommendedRecipes(selectedIngredientIds, preference).then((items) => items.slice(0, HOME_RECIPE_LIMIT))
          : await getPopularRecipes(HOME_RECIPE_LIMIT, preference)
      const recipeViews = recommendations.map(toRecipeView)
      const hasSelection = selectedIngredientIds.length > 0

      this.setData({
        recipes: recipeViews,
        recipeEmpty: recipeViews.length === 0,
        recipeStatus: recipeViews.length > 0
          ? hasSelection ? 'success' : 'initial'
          : 'empty',
        recipeErrorMessage: '',
        recipeSectionTitle: hasSelection ? '为你推荐' : '热门菜谱',
        emptyMessage: hasSelection
          ? '可以减少一种食材，或查看热门菜谱。'
          : '当前暂无热门菜谱，请稍后重试。'
      })

      return recipeViews
    } catch (_error) {
      this.setData({
        recipes: [],
        recipeEmpty: true,
        recipeStatus: 'error',
        recipeErrorMessage: '推荐结果加载失败，请重试。',
        recipeSectionTitle: selectedIngredientIds.length > 0 ? '为你推荐' : '热门菜谱'
      })

      return []
    }
  },

  onSearchInput(this: IndexPageInstance, event: { detail?: { value?: string } }) {
    this.setData({
      query: getEventValue(event)
    })
  },

  async onSearchTap(this: IndexPageInstance) {
    try {
      this.setData({
        loading: true,
        errorMessage: '',
        hasSearched: this.data.query.trim().length > 0
      })
      await this.refreshRecipes()
      this.setData({ loading: false })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: '搜索失败，请重试。'
      })
    }
  },

  onSearchConfirm(this: IndexPageInstance, event: { detail?: { value?: string } }) {
    this.setData({
      query: getEventValue(event)
    })
    this.onSearchTap()
  },

  async onClearSearch(this: IndexPageInstance) {
    this.setData({
      query: '',
      hasSearched: false,
      loading: true,
      errorMessage: ''
    })

    await this.refreshRecipes()
    this.setData({ loading: false })
  },

  async onCommonIngredientTap(this: IndexPageInstance, event: { currentTarget?: { dataset?: { id?: string } }, detail?: { ingredientId?: string } }) {
    const ingredientId = getDatasetId(event)
    if (!ingredientId) {
      return
    }

    try {
      if (this.data.recipeStatus === 'loading') {
        return
      }

      await toggleIngredientSelection(ingredientId)
      await this.refreshRecipes()
    } catch (_error) {
      wx.showToast({
        title: '选择失败，请重试',
        icon: 'none'
      })
    }
  },

  onRetry(this: IndexPageInstance) {
    this.loadHomeData()
  },

  async onShowPopular(this: IndexPageInstance) {
    if (this.data.recipeStatus === 'loading') {
      return
    }

    await clearSelectedIngredientIds()
    this.setData({
      query: '',
      hasSearched: false
    })
    await this.refreshRecipes()
  },

  async onClearSelected(this: IndexPageInstance) {
    if (this.data.selectedIngredientIds.length === 0 || this.data.recipeStatus === 'loading') {
      return
    }

    await clearSelectedIngredientIds()
    await this.refreshRecipes()
  },

  goToIngredients() {
    wx.navigateTo({
      url: '/pages/ingredients/index'
    })
  },

  goToFridgeScan() {
    wx.navigateTo({
      url: '/pages/fridge-scan/index'
    })
  },

  goToGeneratedRecipe() {
    wx.navigateTo({
      url: '/pages/generated-recipe/index'
    })
  },

  goToRecipeList() {
    wx.navigateTo({
      url: '/pages/recipe-list/index'
    })
  },

  goToRanking() {
    wx.switchTab({
      url: '/pages/ranking/index'
    })
  },

  goToFavorites() {
    wx.navigateTo({
      url: '/pages/favorites/index'
    })
  },

  onFeatureTap(this: IndexPageInstance, event: { detail?: { action?: string } }) {
    const action = event.detail && event.detail.action ? event.detail.action : ''

    if (action === 'ingredients') {
      this.goToIngredients()
      return
    }

    if (action === 'fridge-scan') {
      this.goToFridgeScan()
      return
    }

    if (action === 'generated-recipe') {
      this.goToGeneratedRecipe()
      return
    }

    if (action === 'recipe-list') {
      this.goToRecipeList()
      return
    }

    if (action === 'ranking') {
      this.goToRanking()
      return
    }

    if (action === 'favorites') {
      this.goToFavorites()
    }
  },

  onRecipeTap(event: { currentTarget?: { dataset?: { id?: string } }, detail?: { recipeId?: string } }) {
    const recipeId = getDatasetId(event)
    if (!recipeId) {
      return
    }

    wx.navigateTo({
      url: `/pages/recipe-detail/index?recipeId=${recipeId}`
    })
  }
})
