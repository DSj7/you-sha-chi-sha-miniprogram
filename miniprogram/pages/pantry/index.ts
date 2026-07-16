import { getIngredientsByIds } from '../../services/ingredient.service'
import { readSelectedIngredientIds } from '../../stores/ingredient.store'

interface PantryIngredientView {
  id: string
  name: string
  icon: string
  image: string
}

interface PantryPageData {
  loading: boolean
  errorMessage: string
  empty: boolean
  count: number
  ingredients: PantryIngredientView[]
}

interface PantryPageInstance {
  data: PantryPageData
  setData(data: Partial<PantryPageData>): void
  loadPantry(): Promise<void>
}

Page({
  data: {
    loading: true,
    errorMessage: '',
    empty: false,
    count: 0,
    ingredients: []
  },

  onLoad(this: PantryPageInstance) {
    this.loadPantry()
  },

  onShow(this: PantryPageInstance) {
    if (!this.data.loading) {
      this.loadPantry()
    }
  },

  async loadPantry(this: PantryPageInstance) {
    try {
      this.setData({ loading: true, errorMessage: '' })
      const ids = await readSelectedIngredientIds()
      const ingredients = await getIngredientsByIds(ids)
      const ingredientMap = new Map(ingredients.map((item) => [item.id, item]))
      const orderedIngredients = ids
        .map((id) => ingredientMap.get(id))
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
        .map((item) => ({ id: item.id, name: item.name, icon: item.icon, image: item.image }))

      this.setData({
        loading: false,
        empty: orderedIngredients.length === 0,
        count: orderedIngredients.length,
        ingredients: orderedIngredients
      })
    } catch (_error) {
      this.setData({ loading: false, errorMessage: '冰箱库存读取失败，请重试。', empty: false, count: 0, ingredients: [] })
    }
  },

  onRetry(this: PantryPageInstance) {
    this.loadPantry()
  },

  goToIngredients() {
    wx.navigateTo({ url: '/pages/ingredients/index' })
  },

  goToRanking() {
    wx.switchTab({ url: '/pages/ranking/index' })
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  onIngredientTap() {
    this.goToIngredients()
  }
})
