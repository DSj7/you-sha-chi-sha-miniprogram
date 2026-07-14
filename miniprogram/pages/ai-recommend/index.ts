import type { Ingredient } from '../../models/ingredient'
import type { RecipeDifficulty } from '../../models/recipe'
import type { RecommendationSource, RecipeRecommendation } from '../../models/recommendation'
import { getIngredientsByIds } from '../../services/ingredient.service'
import { getRecommendedRecipes } from '../../services/recipe.service'
import { readSelectedIngredientIds } from '../../stores/ingredient.store'
import {
  readBrowsingHistoryRecipeIds,
  readUserProfile,
  toRecommendationPreferences
} from '../../stores/user.store'

interface SelectedIngredientView {
  id: string
  name: string
  icon: string
}

interface IngredientPillView {
  id: string
  name: string
}

interface RecommendationCardView {
  id: string
  name: string
  description: string
  coverImage: string
  matchRateText: string
  ownedIngredients: IngredientPillView[]
  missingIngredients: IngredientPillView[]
  alternativeSuggestions: string[]
  aiReason: string
  timeText: string
  difficultyText: string
  sourceText: string
  sourceClass: string
}

interface AiRecommendPageData {
  statusBarHeight: number
  loading: boolean
  errorMessage: string
  selectedIngredients: SelectedIngredientView[]
  selectedCount: number
  recipes: RecommendationCardView[]
  noSelected: boolean
  noRecommendation: boolean
  sourceNoticeText: string
  sourceNoticeDesc: string
  sourceNoticeClass: string
}

interface AiRecommendPageInstance {
  data: AiRecommendPageData
  setData(data: Partial<AiRecommendPageData>): void
  loadRecommendations(): Promise<void>
}

const DEFAULT_RECIPE_COVER = '/assets/images/recipe-placeholder.png'

const DIFFICULTY_TEXT: Record<RecipeDifficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '较难'
}

const SOURCE_TEXT: Record<RecommendationSource, string> = {
  ai: 'AI 推荐',
  'mock-ai': 'AI 推荐',
  rule: '基础推荐',
  fallback: '基础推荐'
}

function getDatasetId(event: { currentTarget?: { dataset?: { id?: string } } }): string {
  return event.currentTarget?.dataset?.id || ''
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

function buildIngredientNameMap(item: RecipeRecommendation): Map<string, string> {
  return new Map(
    item.recipe.ingredients.map((ingredient) => [ingredient.ingredientId, ingredient.name])
  )
}

function ingredientPills(ids: string[], ingredientNameMap: Map<string, string>): IngredientPillView[] {
  return ids.map((id) => ({
    id,
    name: ingredientNameMap.get(id) || id
  }))
}

function namesText(ids: string[], ingredientNameMap: Map<string, string>): string {
  return ids.map((id) => ingredientNameMap.get(id) || id).join('、')
}

function uniqueIds(ids: string[]): string[] {
  return Array.from(new Set(ids))
}

function buildLocalAlternativeSuggestions(
  item: RecipeRecommendation,
  ingredientNameMap: Map<string, string>
): string[] {
  const suggestions: string[] = []
  const missingRequiredText = namesText(item.missingRequiredIngredientIds, ingredientNameMap)
  const missingSeasoningText = namesText(item.missingSeasoningIds, ingredientNameMap)

  if (item.missingRequiredIngredientIds.length > 0) {
    suggestions.push(`缺少${missingRequiredText}时，优先选择口感或蛋白类型接近的食材。`)
  }

  if (item.missingSeasoningIds.length > 0) {
    suggestions.push(`缺少${missingSeasoningText}时，可先用盐、生抽、食用油等基础调味调整。`)
  }

  if (suggestions.length === 0) {
    suggestions.push('主要食材基本齐，可以按原菜谱做，再按口味微调。')
  }

  return suggestions
}

function sourceClass(source: RecommendationSource): string {
  return source === 'ai' || source === 'mock-ai' ? 'source-ai' : 'source-basic'
}

function toRecipeCardView(item: RecipeRecommendation): RecommendationCardView {
  const ingredientNameMap = buildIngredientNameMap(item)
  const missingIds = uniqueIds([
    ...item.missingRequiredIngredientIds,
    ...item.missingSeasoningIds
  ])
  const suggestions = item.alternativeSuggestions && item.alternativeSuggestions.length > 0
    ? item.alternativeSuggestions
    : buildLocalAlternativeSuggestions(item, ingredientNameMap)

  return {
    id: item.recipe.id,
    name: item.recipe.name,
    description: item.recipe.description,
    coverImage: item.recipe.image || DEFAULT_RECIPE_COVER,
    matchRateText: `${item.matchRate}%`,
    ownedIngredients: ingredientPills(item.matchedIngredientIds, ingredientNameMap),
    missingIngredients: ingredientPills(missingIds, ingredientNameMap),
    alternativeSuggestions: suggestions.slice(0, 2),
    aiReason: item.aiReason || item.reason,
    timeText: `${item.recipe.timeMinutes} 分钟`,
    difficultyText: DIFFICULTY_TEXT[item.recipe.difficulty],
    sourceText: SOURCE_TEXT[item.source] || '基础推荐',
    sourceClass: sourceClass(item.source)
  }
}

function buildSourceNotice(items: RecipeRecommendation[]): Pick<
  AiRecommendPageData,
  'sourceNoticeText' | 'sourceNoticeDesc' | 'sourceNoticeClass'
> {
  if (items.length === 0) {
    return {
      sourceNoticeText: '',
      sourceNoticeDesc: '',
      sourceNoticeClass: ''
    }
  }

  const hasAi = items.some((item) => item.source === 'ai' || item.source === 'mock-ai')
  const hasFallback = items.some((item) => item.source === 'fallback')

  if (hasFallback || !hasAi) {
    return {
      sourceNoticeText: '当前使用基础推荐',
      sourceNoticeDesc: 'AI 暂时没有返回可用结果，已用本地推荐规则继续排序。',
      sourceNoticeClass: 'notice-basic'
    }
  }

  return {
    sourceNoticeText: 'AI 推荐已完成',
    sourceNoticeDesc: '已结合食材匹配、偏好、时间和难度重新排序。',
    sourceNoticeClass: 'notice-ai'
  }
}

Page({
  data: {
    statusBarHeight: 0,
    loading: true,
    errorMessage: '',
    selectedIngredients: [],
    selectedCount: 0,
    recipes: [],
    noSelected: false,
    noRecommendation: false,
    sourceNoticeText: '',
    sourceNoticeDesc: '',
    sourceNoticeClass: ''
  },

  onLoad(this: AiRecommendPageInstance) {
    this.setData({
      statusBarHeight: wx.getSystemInfoSync().statusBarHeight || 0
    })
    this.loadRecommendations()
  },

  onShow(this: AiRecommendPageInstance) {
    if (!this.data.loading) {
      this.loadRecommendations()
    }
  },

  async loadRecommendations(this: AiRecommendPageInstance) {
    try {
      this.setData({
        loading: true,
        errorMessage: '',
        noSelected: false,
        noRecommendation: false
      })

      const [selectedIds, profile, recentRecipeIds] = await Promise.all([
        readSelectedIngredientIds(),
        readUserProfile(),
        readBrowsingHistoryRecipeIds()
      ])
      const selectedIngredients = orderIngredientsByIds(
        await getIngredientsByIds(selectedIds),
        selectedIds
      )

      if (selectedIds.length === 0) {
        this.setData({
          loading: false,
          selectedIngredients: [],
          selectedCount: 0,
          recipes: [],
          noSelected: true,
          sourceNoticeText: '',
          sourceNoticeDesc: '',
          sourceNoticeClass: ''
        })
        return
      }

      const recommendations = await getRecommendedRecipes(
        selectedIds,
        toRecommendationPreferences(profile, recentRecipeIds)
      )
      const sourceNotice = buildSourceNotice(recommendations)

      this.setData({
        loading: false,
        selectedIngredients: selectedIngredients.map(toSelectedIngredientView),
        selectedCount: selectedIngredients.length,
        recipes: recommendations.map(toRecipeCardView),
        noSelected: false,
        noRecommendation: recommendations.length === 0,
        ...sourceNotice
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: 'AI 推荐加载失败，请重试。',
        recipes: [],
        noSelected: false,
        noRecommendation: false,
        sourceNoticeText: '',
        sourceNoticeDesc: '',
        sourceNoticeClass: ''
      })
    }
  },

  goBack() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack({ delta: 1 })
      return
    }

    wx.switchTab({ url: '/pages/index/index' })
  },

  goToIngredients() {
    wx.navigateTo({
      url: '/pages/ingredients/index'
    })
  },

  onRetry(this: AiRecommendPageInstance) {
    this.loadRecommendations()
  },

  onUseBasicRecommendations() {
    wx.navigateTo({ url: '/pages/recipe-list/index' })
  },

  goToRanking() {
    wx.switchTab({ url: '/pages/ranking/index' })
  },

  onRecipeTap(event: { currentTarget?: { dataset?: { id?: string } } }) {
    const recipeId = getDatasetId(event)
    if (!recipeId) {
      return
    }

    wx.navigateTo({
      url: `/pages/recipe-detail/index?recipeId=${recipeId}`
    })
  }
})
