import { getRecipesByIds } from '../../../../services/recipe.service'
import { readBrowsingHistoryRecipeIds } from '../../../../stores/user.store'
import { loadCookingHistoryStore, loadFeedbackStore } from '../../../../stores/feedback.store'
import { toRecipeCardView, type RecipeCardView } from '../../../../utils/recipe-card-view'

interface FeedbackHistoryView {
  id: string
  recipeName: string
  ratingText: string
  tagsText: string
  note: string
  createdText: string
}

interface HistoryPageData {
  loading: boolean
  errorMessage: string
  empty: boolean
  count: number
  recipes: RecipeCardView[]
  feedbackView: boolean
  feedbackItems: FeedbackHistoryView[]
}

interface HistoryPageInstance {
  data: HistoryPageData
  setData(data: Partial<HistoryPageData>): void
  loadHistory(): Promise<void>
}

function getRecipeId(event: { detail?: { recipeId?: string } }): string {
  return event.detail?.recipeId || ''
}

function formatFeedbackDate(timestamp: number): string {
  if (!timestamp) return '时间未记录'
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}.${month}.${day}`
}

Page({
  data: {
    loading: true,
    errorMessage: '',
    empty: false,
    count: 0,
    recipes: [],
    feedbackView: false,
    feedbackItems: []
  },

  onLoad(this: HistoryPageInstance, options: Record<string, string | undefined>) {
    this.setData({ feedbackView: options.view === 'feedback' })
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
      if (this.data.feedbackView) {
        const feedbackResult = await loadFeedbackStore()
        if (!feedbackResult.ok) {
          this.setData({
            loading: false,
            errorMessage: feedbackResult.message,
            empty: false,
            count: 0,
            feedbackItems: []
          })
          return
        }
        const feedbackItems = feedbackResult.data.map((item) => ({
          id: item.id,
          recipeName: item.recipeName,
          ratingText: `${'★'.repeat(item.rating)}${'☆'.repeat(5 - item.rating)}`,
          tagsText: item.tags.join(' · '),
          note: item.note,
          createdText: formatFeedbackDate(item.createdAt)
        }))
        this.setData({
          loading: false,
          empty: feedbackItems.length === 0,
          count: feedbackItems.length,
          recipes: [],
          feedbackItems
        })
        return
      }

      const [historyIds, cookingHistoryResult] = await Promise.all([
        readBrowsingHistoryRecipeIds(),
        loadCookingHistoryStore()
      ])
      const cookingHistory = cookingHistoryResult.ok ? cookingHistoryResult.data : []
      const cookingByRecipeId = new Map(cookingHistory.map((item) => [item.recipeId, item]))
      const mergedIds = Array.from(new Set([
        ...cookingHistory.map((item) => item.recipeId),
        ...historyIds
      ]))
      const recipes = await getRecipesByIds(mergedIds)
      this.setData({
        loading: false,
        empty: recipes.length === 0,
        count: recipes.length,
        feedbackItems: [],
        recipes: recipes.map((recipe) => toRecipeCardView(recipe, {
          reason: cookingByRecipeId.get(recipe.id)?.feedbackStatus === 'submitted'
            ? '已完成料理 · 已记录口味偏好'
            : cookingByRecipeId.has(recipe.id)
              ? '已完成这道料理'
              : '最近打开过这道菜谱。'
        }))
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: '浏览历史读取失败，请重试。',
        empty: false,
        count: 0,
        recipes: [],
        feedbackItems: []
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
    wx.navigateTo({ url: `/packages/recipes/pages/recipe-detail/index?recipeId=${recipeId}` })
  }
})
