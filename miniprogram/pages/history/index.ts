import { getRecipesByIds } from '../../services/recipe.service'
import { readBrowsingHistoryRecipeIds } from '../../stores/user.store'
import { toRecipeCardView, type RecipeCardView } from '../../utils/recipe-card-view'

interface HistoryPageData {
  loading: boolean
  errorMessage: string
  empty: boolean
  count: number
  recipes: RecipeCardView[]
}

interface HistoryPageInstance {
  data: HistoryPageData
  setData(data: Partial<HistoryPageData>): void
  loadHistory(): Promise<void>
}

function getRecipeId(event: { detail?: { recipeId?: string } }): string {
  return event.detail?.recipeId || ''
}

Page({
  data: {
    loading: true,
    errorMessage: '',
    empty: false,
    count: 0,
    recipes: []
  },

  onLoad(this: HistoryPageInstance) {
    this.loadHistory()
  },

  onShow(this: HistoryPageInstance) {
    if (!this.data.loading) {
      this.loadHistory()
    }
  },

  async loadHistory(this: HistoryPageInstance) {
    try {
      this.setData({ loading: true, errorMessage: '' })
      const historyIds = await readBrowsingHistoryRecipeIds()
      const recipes = await getRecipesByIds(historyIds)
      this.setData({
        loading: false,
        empty: recipes.length === 0,
        count: recipes.length,
        recipes: recipes.map((recipe) => toRecipeCardView(recipe, {
          reason: '最近打开过这道菜谱。'
        }))
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: '浏览历史读取失败，请重试。',
        empty: false,
        count: 0,
        recipes: []
      })
    }
  },

  onRetry(this: HistoryPageInstance) {
    this.loadHistory()
  },

  goToRanking() {
    wx.switchTab({ url: '/pages/ranking/index' })
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  onRecipeTap(event: { detail?: { recipeId?: string } }) {
    const recipeId = getRecipeId(event)
    if (!recipeId) return
    wx.navigateTo({ url: `/pages/recipe-detail/index?recipeId=${recipeId}` })
  }
})
