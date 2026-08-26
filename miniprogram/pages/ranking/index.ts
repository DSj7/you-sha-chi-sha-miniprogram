import { getRankingRecipes } from '../../services/recipe.service'
import {
  toRecipeCardView,
  type RecipeCardView
} from '../../utils/recipe-card-view'

type RankingSortMode = 'hot' | 'score' | 'cooked'

interface SortOptionView {
  value: RankingSortMode
  label: string
  active: boolean
}

interface RankingPageData {
  loading: boolean
  errorMessage: string
  sortMode: RankingSortMode
  sortOptions: SortOptionView[]
  recipes: RecipeCardView[]
  empty: boolean
}

interface RankingPageInstance {
  data: RankingPageData
  setData(data: Partial<RankingPageData>): void
  loadRanking(): Promise<void>
}

const SORT_OPTIONS: Array<Omit<SortOptionView, 'active'>> = [
  { value: 'hot', label: '综合热门' },
  { value: 'score', label: '高评分' },
  { value: 'cooked', label: '做过最多' }
]

function buildSortOptions(mode: RankingSortMode): SortOptionView[] {
  return SORT_OPTIONS.map((item) => ({
    ...item,
    active: item.value === mode
  }))
}

function getDatasetValue(event: { currentTarget?: { dataset?: { value?: string } } }): string {
  return event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.value
    ? event.currentTarget.dataset.value
    : ''
}

Page({
  data: {
    loading: true,
    errorMessage: '',
    sortMode: 'hot',
    sortOptions: buildSortOptions('hot'),
    recipes: [],
    empty: false
  },

  onLoad(this: RankingPageInstance) {
    this.loadRanking()
  },

  async loadRanking(this: RankingPageInstance) {
    try {
      this.setData({
        loading: true,
        errorMessage: ''
      })

      const recipes = await getRankingRecipes(this.data.sortMode, 30)

      this.setData({
        loading: false,
        empty: recipes.length === 0,
        recipes: recipes.map((recipe, index) => toRecipeCardView(recipe, {
          rankText: `TOP ${index + 1}`,
          reason: `评分 ${recipe.score.toFixed(1)}，${recipe.cookedCount} 人做过。`
        })),
        sortOptions: buildSortOptions(this.data.sortMode)
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: '主厨推荐读取失败，请重试。'
      })
    }
  },

  onSortTap(this: RankingPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const sortMode = getDatasetValue(event) as RankingSortMode

    if (!sortMode || sortMode === this.data.sortMode) {
      return
    }

    this.setData({
      sortMode,
      sortOptions: buildSortOptions(sortMode)
    })
    this.loadRanking()
  },

  onRetry(this: RankingPageInstance) {
    this.loadRanking()
  },

  goToIngredients() {
    wx.navigateTo({ url: '/packages/food/pages/ingredients/index' })
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  onRecipeTap(event: { detail?: { recipeId?: string } }) {
    const recipeId = event.detail && event.detail.recipeId ? event.detail.recipeId : ''

    if (!recipeId) {
      return
    }

    wx.navigateTo({
      url: `/packages/recipes/pages/recipe-detail/index?recipeId=${recipeId}`
    })
  }
})
