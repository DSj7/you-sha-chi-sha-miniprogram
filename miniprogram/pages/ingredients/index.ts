import type {
  Ingredient,
  IngredientCategory,
  IngredientCategoryId
} from '../../models/ingredient'
import {
  getAllIngredients,
  getCommonIngredients,
  getIngredientCategories,
  getIngredientsByCategory,
  searchIngredients
} from '../../services/ingredient.service'
import {
  clearSelectedIngredientIds,
  readRecentIngredientIds,
  readSelectedIngredientIds,
  toggleIngredientSelection
} from '../../stores/ingredient.store'

interface CategoryView {
  id: IngredientCategoryId
  name: string
  icon: string
  active: boolean
}

interface IngredientView {
  id: string
  name: string
  icon: string
  image: string
  selected: boolean
}

interface IngredientsPageData {
  statusBarHeight: number
  loading: boolean
  errorMessage: string
  dataEmpty: boolean
  query: string
  activeCategoryId: IngredientCategoryId
  activeCategoryName: string
  categories: CategoryView[]
  displayIngredients: IngredientView[]
  recentIngredients: IngredientView[]
  selectedIngredients: IngredientView[]
  selectedCount: number
  noResult: boolean
}

interface IngredientsPageInstance {
  data: IngredientsPageData
  allIngredients: Ingredient[]
  rawCategories: IngredientCategory[]
  setData(data: Partial<IngredientsPageData>): void
  loadPageData(): Promise<void>
  renderByState(): Promise<void>
}

const CATEGORY_ICONS: Record<IngredientCategoryId, string> = {
  common: '★',
  leafy: '🥬',
  root: '🥔',
  gourd_fruit_veg: '🍅',
  mushroom: '🍄',
  pork: '🥓',
  beef_lamb: '🥩',
  poultry: '🍗',
  seafood: '🦐',
  egg_dairy: '🥚',
  soy: '🫘',
  grain: '🍚',
  dry_frozen: '📦',
  seasoning: '🧂',
  fruit: '🍎'
}

function getEventValue(event: { detail?: { value?: string } }): string {
  return event.detail && typeof event.detail.value === 'string'
    ? event.detail.value
    : ''
}

function getDatasetId(event: { currentTarget?: { dataset?: { id?: string } }, detail?: { ingredientId?: string } }): string {
  if (event.detail && event.detail.ingredientId) {
    return event.detail.ingredientId
  }

  return event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.id
    ? event.currentTarget.dataset.id
    : ''
}

function toIngredientViews(ingredients: Ingredient[], selectedIds: string[]): IngredientView[] {
  const selectedSet = new Set(selectedIds)

  return ingredients.map((ingredient) => ({
    id: ingredient.id,
    name: ingredient.name,
    icon: ingredient.icon,
    image: ingredient.image,
    selected: selectedSet.has(ingredient.id)
  }))
}

function orderIngredientsByIds(ingredients: Ingredient[], ids: string[]): Ingredient[] {
  const ingredientMap = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]))

  return ids
    .map((id) => ingredientMap.get(id))
    .filter((ingredient): ingredient is Ingredient => Boolean(ingredient))
}

function prioritizeIngredients(
  ingredients: Ingredient[],
  recentIds: string[],
  selectedIds: string[]
): Ingredient[] {
  const recentRank = new Map(recentIds.map((id, index) => [id, index]))
  const selectedSet = new Set(selectedIds)

  return [...ingredients].sort((a, b) => {
    const selectedGap = Number(selectedSet.has(b.id)) - Number(selectedSet.has(a.id))
    if (selectedGap !== 0) {
      return selectedGap
    }

    const recentA = recentRank.has(a.id) ? recentRank.get(a.id) || 0 : Number.MAX_SAFE_INTEGER
    const recentB = recentRank.has(b.id) ? recentRank.get(b.id) || 0 : Number.MAX_SAFE_INTEGER
    if (recentA !== recentB) {
      return recentA - recentB
    }

    return Number(Boolean(b.isCommon)) - Number(Boolean(a.isCommon))
  })
}

Page({
  allIngredients: [],
  rawCategories: [],

  data: {
    statusBarHeight: 0,
    loading: true,
    errorMessage: '',
    dataEmpty: false,
    query: '',
    activeCategoryId: 'common',
    activeCategoryName: '常用食材',
    categories: [],
    displayIngredients: [],
    recentIngredients: [],
    selectedIngredients: [],
    selectedCount: 0,
    noResult: false
  },

  onLoad(this: IngredientsPageInstance) {
    const systemInfo = wx.getSystemInfoSync()
    this.setData({
      statusBarHeight: systemInfo.statusBarHeight || 0
    })
    this.loadPageData()
  },

  onShow(this: IngredientsPageInstance) {
    if (this.allIngredients.length > 0) {
      this.renderByState()
    }
  },

  async loadPageData(this: IngredientsPageInstance) {
    try {
      this.setData({
        loading: true,
        errorMessage: '',
        dataEmpty: false
      })

      const [allIngredients, rawCategories] = await Promise.all([
        getAllIngredients(),
        getIngredientCategories()
      ])

      this.allIngredients = allIngredients
      this.rawCategories = rawCategories

      if (allIngredients.length === 0) {
        this.setData({
          loading: false,
          dataEmpty: true
        })
        return
      }

      await this.renderByState()
      this.setData({ loading: false })
    } catch (_error) {
      this.setData({
        loading: false,
        dataEmpty: false,
        errorMessage: '食材数据读取失败，请重试。'
      })
    }
  },

  async renderByState(this: IngredientsPageInstance) {
    const selectedIds = await readSelectedIngredientIds()
    const recentIds = await readRecentIngredientIds()
    const query = this.data.query.trim()
    const activeCategoryId = this.data.activeCategoryId
    const activeCategory = this.rawCategories.find((category) => category.id === activeCategoryId)

    const rawDisplayIngredients = query
      ? await searchIngredients(query)
      : activeCategoryId === 'common'
        ? await getCommonIngredients(40)
        : await getIngredientsByCategory(activeCategoryId)
    const displayIngredients = prioritizeIngredients(rawDisplayIngredients, recentIds, selectedIds)

    const recentIngredients = orderIngredientsByIds(this.allIngredients, recentIds)
    const selectedIngredients = orderIngredientsByIds(this.allIngredients, selectedIds)
    const categories = this.rawCategories.map((category) => ({
      id: category.id,
      name: category.name.replace('食材', ''),
      icon: CATEGORY_ICONS[category.id],
      active: category.id === activeCategoryId
    }))

    this.setData({
      categories,
      activeCategoryName: query ? '搜索结果' : activeCategory ? activeCategory.name : '常用食材',
      displayIngredients: toIngredientViews(displayIngredients, selectedIds),
      recentIngredients: toIngredientViews(recentIngredients, selectedIds),
      selectedIngredients: toIngredientViews(selectedIngredients, selectedIds),
      selectedCount: selectedIds.length,
      noResult: rawDisplayIngredients.length === 0
    })
  },

  async onCategoryTap(this: IngredientsPageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    const categoryId = getDatasetId(event) as IngredientCategoryId
    if (!categoryId || categoryId === this.data.activeCategoryId) {
      return
    }

    this.setData({
      activeCategoryId: categoryId,
      query: ''
    })
    await this.renderByState()
  },

  async onSearchInput(this: IngredientsPageInstance, event: { detail?: { value?: string } }) {
    this.setData({
      query: getEventValue(event)
    })
    await this.renderByState()
  },

  async onSearchConfirm(this: IngredientsPageInstance, event: { detail?: { value?: string } }) {
    this.setData({
      query: getEventValue(event)
    })
    await this.renderByState()
  },

  async onClearSearch(this: IngredientsPageInstance) {
    this.setData({ query: '' })
    await this.renderByState()
  },

  async onBrowseAllIngredients(this: IngredientsPageInstance) {
    this.setData({
      query: '',
      activeCategoryId: 'common'
    })
    await this.renderByState()
  },

  async onIngredientTap(this: IngredientsPageInstance, event: { currentTarget?: { dataset?: { id?: string } }, detail?: { ingredientId?: string } }) {
    const ingredientId = getDatasetId(event)
    if (!ingredientId) {
      return
    }

    await toggleIngredientSelection(ingredientId)
    await this.renderByState()
  },

  async onClearSelected(this: IngredientsPageInstance) {
    if (this.data.selectedCount === 0) {
      wx.showToast({
        title: '还没有选择食材',
        icon: 'none'
      })
      return
    }

    await clearSelectedIngredientIds()
    await this.renderByState()
    wx.showToast({
      title: '已清空',
      icon: 'success'
    })
  },

  onRetry(this: IngredientsPageInstance) {
    this.loadPageData()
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

  onConfirmSelection(this: IngredientsPageInstance) {
    if (this.data.selectedCount === 0) {
      wx.showToast({
        title: '先选择至少一种食材',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/recipe-list/index'
    })
  },

  goToRecipeList() {
    wx.navigateTo({
      url: '/pages/recipe-list/index'
    })
  }
})
