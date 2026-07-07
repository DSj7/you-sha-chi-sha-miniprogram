import { getRecipesByIds } from '../../services/recipe.service'
import { readSelectedIngredientIds } from '../../stores/ingredient.store'
import {
  clearUserCache,
  readBrowsingHistoryRecipeIds,
  readFavoriteRecipeIds,
  readUserProfile,
  type LocalUserProfile
} from '../../stores/user.store'
import {
  toRecipeCardView,
  type RecipeCardView
} from '../../utils/recipe-card-view'

interface ProfilePageData {
  loading: boolean
  errorMessage: string
  profile: LocalUserProfile
  favoriteCount: number
  historyCount: number
  selectedCount: number
  historyRecipes: RecipeCardView[]
  historyEmpty: boolean
}

interface ProfilePageInstance {
  data: ProfilePageData
  setData(data: Partial<ProfilePageData>): void
  loadProfile(): Promise<void>
}

const DEFAULT_PROFILE: LocalUserProfile = {
  nickname: '厨房探索者',
  avatarText: '食',
  slogan: '看看家里有啥，就吃点好吃的。'
}

function getRecipeId(event: { detail?: { recipeId?: string } }): string {
  return event.detail && event.detail.recipeId ? event.detail.recipeId : ''
}

Page({
  data: {
    profile: DEFAULT_PROFILE,
    loading: true,
    errorMessage: '',
    favoriteCount: 0,
    historyCount: 0,
    selectedCount: 0,
    historyRecipes: [],
    historyEmpty: true
  },

  onLoad(this: ProfilePageInstance) {
    this.loadProfile()
  },

  onShow(this: ProfilePageInstance) {
    this.loadProfile()
  },

  async loadProfile(this: ProfilePageInstance) {
    try {
      this.setData({
        loading: true,
        errorMessage: ''
      })

      const [profile, favoriteIds, historyIds, selectedIds] = await Promise.all([
        readUserProfile(),
        readFavoriteRecipeIds(),
        readBrowsingHistoryRecipeIds(),
        readSelectedIngredientIds()
      ])
      const historyRecipes = await getRecipesByIds(historyIds.slice(0, 8))

      this.setData({
        loading: false,
        profile,
        favoriteCount: favoriteIds.length,
        historyCount: historyIds.length,
        selectedCount: selectedIds.length,
        historyRecipes: historyRecipes.map((recipe) => toRecipeCardView(recipe, {
          reason: '最近打开过这道菜谱。'
        })),
        historyEmpty: historyRecipes.length === 0
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: '本地用户数据读取失败，请重试。'
      })
    }
  },

  goToFavorites() {
    wx.navigateTo({
      url: '/pages/favorites/index'
    })
  },

  goToRanking() {
    wx.switchTab({
      url: '/pages/ranking/index'
    })
  },

  onHistoryEntryTap() {
    wx.showToast({
      title: '下方展示最近浏览',
      icon: 'none'
    })
  },

  async onClearCache(this: ProfilePageInstance) {
    await clearUserCache()
    wx.showToast({
      title: '已清除缓存',
      icon: 'success'
    })
    await this.loadProfile()
  },

  onRetry(this: ProfilePageInstance) {
    this.loadProfile()
  },

  onRecipeTap(event: { detail?: { recipeId?: string } }) {
    const recipeId = getRecipeId(event)

    if (!recipeId) {
      return
    }

    wx.navigateTo({
      url: `/pages/recipe-detail/index?recipeId=${recipeId}`
    })
  }
})
