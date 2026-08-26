import { getRecipesByIds } from '../../../../services/recipe.service'
import {
  readFavoriteRecipeIds,
  toggleFavoriteRecipe
} from '../../../../stores/user.store'
import {
  toRecipeCardView,
  type RecipeCardView
} from '../../../../utils/recipe-card-view'

interface FavoritesPageData {
  loading: boolean
  errorMessage: string
  empty: boolean
  count: number
  recipes: RecipeCardView[]
}

interface FavoritesPageInstance {
  data: FavoritesPageData
  setData(data: Partial<FavoritesPageData>): void
  loadFavorites(): Promise<void>
}

function getRecipeId(event: { detail?: { recipeId?: string } }): string {
  return event.detail && event.detail.recipeId ? event.detail.recipeId : ''
}

Page({
  data: {
    loading: true,
    errorMessage: '',
    empty: false,
    count: 0,
    recipes: []
  },

  onLoad(this: FavoritesPageInstance) {
    this.loadFavorites()
  },

  onShow(this: FavoritesPageInstance) {
    if (!this.data.loading) {
      this.loadFavorites()
    }
  },

  async loadFavorites(this: FavoritesPageInstance) {
    try {
      this.setData({
        loading: true,
        errorMessage: ''
      })

      const favoriteIds = await readFavoriteRecipeIds()
      const recipes = await getRecipesByIds(favoriteIds)

      this.setData({
        loading: false,
        empty: recipes.length === 0,
        count: recipes.length,
        recipes: recipes.map((recipe) => toRecipeCardView(recipe, {
          reason: '已加入收藏，适合下次快速打开。'
        }))
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: '收藏数据读取失败，请重试。',
        recipes: [],
        count: 0,
        empty: false
      })
    }
  },

  async onCancelFavorite(this: FavoritesPageInstance, event: { detail?: { recipeId?: string } }) {
    const recipeId = getRecipeId(event)

    if (!recipeId) {
      return
    }

    await toggleFavoriteRecipe(recipeId)
    wx.showToast({
      title: '已取消收藏',
      icon: 'success'
    })
    await this.loadFavorites()
  },

  onRecipeTap(event: { detail?: { recipeId?: string } }) {
    const recipeId = getRecipeId(event)

    if (!recipeId) {
      return
    }

    wx.navigateTo({
      url: `/packages/recipes/pages/recipe-detail/index?recipeId=${recipeId}`
    })
  },

  onRetry(this: FavoritesPageInstance) {
    this.loadFavorites()
  },

  goToRanking() {
    wx.switchTab({
      url: '/pages/ranking/index'
    })
  },

  goHome() {
    wx.switchTab({
      url: '/pages/index/index'
    })
  }
})
