import type { Ingredient } from '../../models/ingredient'
import type { RecipeDifficulty } from '../../models/recipe'
import type { RecipeRecommendation } from '../../models/recommendation'
import { getIngredientsByIds } from '../../services/ingredient.service'
import { getRecommendedRecipes } from '../../services/recipe.service'
import {
  clearSelectedIngredientIds,
  readSelectedIngredientIds
} from '../../stores/ingredient.store'

type SortMode = 'match' | 'time' | 'score'

interface SelectedIngredientView {
  id: string
  name: string
  icon: string
}

interface SortOptionView {
  value: SortMode
  label: string
  active: boolean
}

interface RecipeCardView {
  id: string
  name: string
  description: string
  coverImage: string
  matchRate: number
  ownedCount: number
  missingRequiredCount: number
  missingSeasoningCount: number
  timeText: string
  difficultyText: string
  score: string
  reason: string
}

interface RecipeListPageData {
  loading: boolean
  errorMessage: string
  selectedIngredients: SelectedIngredientView[]
  selectedCount: number
  recipes: RecipeCardView[]
  sortMode: SortMode
  sortOptions: SortOptionView[]
  noSelected: boolean
  noRecommendation: boolean
}

interface RecipeListPageInstance {
  data: RecipeListPageData
  recommendations: RecipeRecommendation[]
  setData(data: Partial<RecipeListPageData>): void
  loadRecommendations(): Promise<void>
  applySortAndRender(): void
}

const DEFAULT_RECIPE_COVER = '/assets/images/recipe-placeholder.png'

const SORT_OPTIONS: Array<Omit<SortOptionView, 'active'>> = [
  { value: 'match', label: '匹配度' },
  { value: 'time', label: '时间' },
  { value: 'score', label: '评分' }
]

const DIFFICULTY_TEXT: Record<RecipeDifficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '较难'
}

function getDatasetValue(event: { currentTarget?: { dataset?: { value?: string; id?: string } }, detail?: { recipeId?: string } }, key: 'value' | 'id'): string {
  if (key === 'id' && event.detail && event.detail.recipeId) {
    return event.detail.recipeId
  }

  return event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset[key]
    ? event.currentTarget.dataset[key] || ''
    : ''
}

function orderIngredientsByIds(ingredients: Ingredient[], ids: string[]): Ingredient[] {
  const ingredientMap = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]))

  return ids
    .map((id) => ingredientMap.get(id))
    .filter((ingredient): ingredient is Ingredient => Boolean(ingredient))
}

function toSelectedIngredientView(ingredient: Ingredient): SelectedIngredientView {
  return {
    id: ingredient.id,
    name: ingredient.name,
    icon: ingredient.icon
  }
}

function sortRecommendations(items: RecipeRecommendation[], mode: SortMode): RecipeRecommendation[] {
  return [...items].sort((a, b) => {
    if (mode === 'time') {
      const timeGap = a.recipe.timeMinutes - b.recipe.timeMinutes
      return timeGap !== 0 ? timeGap : b.matchScore - a.matchScore
    }

    if (mode === 'score') {
      const scoreGap = b.recipe.score - a.recipe.score
      return scoreGap !== 0 ? scoreGap : b.matchScore - a.matchScore
    }

    const matchGap = b.matchScore - a.matchScore
    return matchGap !== 0 ? matchGap : b.matchRate - a.matchRate
  })
}

function toRecipeCardView(item: RecipeRecommendation): RecipeCardView {
  const recipe = item.recipe

  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    coverImage: recipe.image || DEFAULT_RECIPE_COVER,
    matchRate: item.matchRate,
    ownedCount: item.matchedIngredientIds.length,
    missingRequiredCount: item.missingRequiredIngredientIds.length,
    missingSeasoningCount: item.missingSeasoningIds.length,
    timeText: `${recipe.timeMinutes} 分钟`,
    difficultyText: DIFFICULTY_TEXT[recipe.difficulty],
    score: recipe.score.toFixed(1),
    reason: item.reason
  }
}

function buildSortOptions(mode: SortMode): SortOptionView[] {
  return SORT_OPTIONS.map((item) => ({
    ...item,
    active: item.value === mode
  }))
}

Page({
  recommendations: [],

  data: {
    loading: true,
    errorMessage: '',
    selectedIngredients: [],
    selectedCount: 0,
    recipes: [],
    sortMode: 'match',
    sortOptions: buildSortOptions('match'),
    noSelected: false,
    noRecommendation: false
  },

  onLoad(this: RecipeListPageInstance) {
    this.loadRecommendations()
  },

  onShow(this: RecipeListPageInstance) {
    if (!this.data.loading) {
      this.loadRecommendations()
    }
  },

  async loadRecommendations(this: RecipeListPageInstance) {
    try {
      this.setData({
        loading: true,
        errorMessage: ''
      })

      const selectedIds = await readSelectedIngredientIds()
      const selectedIngredients = orderIngredientsByIds(
        await getIngredientsByIds(selectedIds),
        selectedIds
      )

      if (selectedIds.length === 0) {
        this.recommendations = []
        this.setData({
          loading: false,
          selectedIngredients: [],
          selectedCount: 0,
          recipes: [],
          noSelected: true,
          noRecommendation: false
        })
        return
      }

      this.recommendations = await getRecommendedRecipes(selectedIds)
      this.setData({
        loading: false,
        selectedIngredients: selectedIngredients.map(toSelectedIngredientView),
        selectedCount: selectedIds.length,
        noSelected: false,
        noRecommendation: this.recommendations.length === 0
      })
      this.applySortAndRender()
    } catch (_error) {
      this.recommendations = []
      this.setData({
        loading: false,
        errorMessage: '推荐菜谱获取失败，请重试。',
        recipes: [],
        noRecommendation: false
      })
    }
  },

  applySortAndRender(this: RecipeListPageInstance) {
    const sortedItems = sortRecommendations(this.recommendations, this.data.sortMode)

    this.setData({
      recipes: sortedItems.map(toRecipeCardView),
      sortOptions: buildSortOptions(this.data.sortMode),
      noRecommendation: sortedItems.length === 0 && !this.data.noSelected
    })
  },

  onSortTap(this: RecipeListPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const sortMode = getDatasetValue(event, 'value') as SortMode

    if (!sortMode || sortMode === this.data.sortMode) {
      return
    }

    this.setData({ sortMode })
    this.applySortAndRender()
  },

  goToIngredients() {
    wx.navigateTo({
      url: '/pages/ingredients/index'
    })
  },

  async onReselect() {
    await clearSelectedIngredientIds()
    wx.navigateTo({
      url: '/pages/ingredients/index'
    })
  },

  onRetry(this: RecipeListPageInstance) {
    this.loadRecommendations()
  },

  onRecipeTap(event: { currentTarget?: { dataset?: { id?: string } }, detail?: { recipeId?: string } }) {
    const recipeId = getDatasetValue(event, 'id')
    if (!recipeId) {
      return
    }

    wx.navigateTo({
      url: `/pages/recipe-detail/index?recipeId=${recipeId}`
    })
  }
})
