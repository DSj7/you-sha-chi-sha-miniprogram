import type { AllergenTag, Ingredient } from '../../../../models/ingredient'
import type { RecipeDifficulty } from '../../../../models/recipe'
import type { RecommendationSource, RecipeRecommendation } from '../../../../models/recommendation'
import { mockIngredients } from '../../../../mock/ingredients'
import { getIngredientsByIds } from '../../../../services/ingredient.service'
import { getRecommendedRecipes } from '../../../../services/recipe.service'
import { getRecipeDetailImage } from '../../../../utils/recipe-image'
import {
  clearSelectedIngredientIds,
  readSelectedIngredientIds
} from '../../../../stores/ingredient.store'
import {
  readBrowsingHistoryRecipeIds,
  readUserProfile,
  toRecommendationPreferences,
  type LocalUserProfile
} from '../../../../stores/user.store'

type SortMode = 'recommend' | 'match' | 'time' | 'score'
type TimeFilterValue = 'all' | '15' | '30' | '45' | '60'
type DifficultyFilterValue = 'all' | RecipeDifficulty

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

interface FilterOptionView<T extends string = string> {
  value: T
  label: string
  active: boolean
}

interface RecipeCardView {
  id: string
  name: string
  description: string
  coverImage: string
  matchRateText: string
  tags: string[]
  ownedIngredientCount: number
  missingIngredientCount: number
  hasSubstitute: boolean
  substituteText: string
  aiReason: string
  timeText: string
  difficultyText: string
  sourceText: string
  sourceClass: string
}

interface RecipeListPageData {
  loading: boolean
  errorMessage: string
  selectedIngredients: SelectedIngredientView[]
  selectedCount: number
  recipes: RecipeCardView[]
  sortMode: SortMode
  sortOptions: SortOptionView[]
  timeFilter: TimeFilterValue
  difficultyFilter: DifficultyFilterValue
  activeAllergenTags: AllergenTag[]
  dislikedIngredientIds: string[]
  timeOptions: Array<FilterOptionView<TimeFilterValue>>
  difficultyOptions: Array<FilterOptionView<DifficultyFilterValue>>
  allergenOptions: Array<FilterOptionView<AllergenTag>>
  dislikedOptions: FilterOptionView[]
  activeFilterCount: number
  noSelected: boolean
  noRecommendation: boolean
  sourceNoticeText: string
  sourceNoticeDesc: string
  sourceNoticeClass: string
}

interface RecipeListPageInstance {
  data: RecipeListPageData
  recommendations: RecipeRecommendation[]
  setData(data: Partial<RecipeListPageData>): void
  loadRecommendations(): Promise<void>
  applySortAndRender(): void
  refreshFilterOptions(): void
}

const DEFAULT_RECIPE_COVER = '/assets/images/recipe-placeholder.png'
const ingredientById = new Map(mockIngredients.map((ingredient) => [ingredient.id, ingredient]))

const SORT_OPTIONS: Array<Omit<SortOptionView, 'active'>> = [
  { value: 'recommend', label: '推荐' },
  { value: 'match', label: '匹配度' },
  { value: 'time', label: '时间' },
  { value: 'score', label: '评分' }
]

const TIME_OPTIONS: Array<Omit<FilterOptionView<TimeFilterValue>, 'active'>> = [
  { value: 'all', label: '不限' },
  { value: '15', label: '15分钟内' },
  { value: '30', label: '30分钟内' },
  { value: '45', label: '45分钟内' },
  { value: '60', label: '60分钟内' }
]

const DIFFICULTY_OPTIONS: Array<Omit<FilterOptionView<DifficultyFilterValue>, 'active'>> = [
  { value: 'all', label: '不限' },
  { value: 'easy', label: '简单' },
  { value: 'medium', label: '中等' },
  { value: 'hard', label: '较难' }
]

const ALLERGEN_OPTIONS: Array<Omit<FilterOptionView<AllergenTag>, 'active'>> = [
  { value: 'egg', label: '鸡蛋' },
  { value: 'dairy', label: '乳制品' },
  { value: 'soy', label: '大豆' },
  { value: 'seafood', label: '海鲜' },
  { value: 'shellfish', label: '贝壳类' },
  { value: 'gluten', label: '麸质' },
  { value: 'peanut', label: '花生' },
  { value: 'sesame', label: '芝麻' },
  { value: 'mushroom', label: '菌菇' }
]

const DISLIKED_OPTIONS: Array<Omit<FilterOptionView, 'active'>> = [
  { value: 'ing_coriander', label: '香菜' },
  { value: 'ing_green_onion', label: '葱' },
  { value: 'ing_garlic', label: '蒜' },
  { value: 'ing_ginger', label: '姜' },
  { value: 'ing_onion', label: '洋葱' },
  { value: 'ing_dried_chili', label: '干辣椒' }
]

const DIFFICULTY_TEXT: Record<RecipeDifficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '较难'
}

const SOURCE_TEXT: Record<RecommendationSource, string> = {
  ai: 'AI CURATED',
  'mock-ai': 'AI CURATED',
  rule: 'BASIC CURATED',
  fallback: 'BASIC CURATED'
}

function getDatasetValue(
  event: { currentTarget?: { dataset?: { value?: string; id?: string } }, detail?: { recipeId?: string } },
  key: 'value' | 'id'
): string {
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

function buildSortOptions(mode: SortMode): SortOptionView[] {
  return SORT_OPTIONS.map((item) => ({
    ...item,
    active: item.value === mode
  }))
}

function buildTimeOptions(value: TimeFilterValue): Array<FilterOptionView<TimeFilterValue>> {
  return TIME_OPTIONS.map((item) => ({
    ...item,
    active: item.value === value
  }))
}

function buildDifficultyOptions(value: DifficultyFilterValue): Array<FilterOptionView<DifficultyFilterValue>> {
  return DIFFICULTY_OPTIONS.map((item) => ({
    ...item,
    active: item.value === value
  }))
}

function buildToggleOptions<T extends string>(
  options: Array<Omit<FilterOptionView<T>, 'active'>>,
  activeValues: T[]
): Array<FilterOptionView<T>> {
  const activeSet = new Set(activeValues)

  return options.map((item) => ({
    ...item,
    active: activeSet.has(item.value)
  }))
}

function toggleValue<T extends string>(values: T[], value: T): T[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value]
}

function sortRecommendations(items: RecipeRecommendation[], mode: SortMode): RecipeRecommendation[] {
  if (mode === 'recommend') {
    return [...items]
  }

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

function buildIngredientNameMap(item: RecipeRecommendation): Map<string, string> {
  return new Map(
    item.recipe.ingredients.map((ingredient) => [ingredient.ingredientId, ingredient.name])
  )
}

function namesText(ids: string[], ingredientNameMap: Map<string, string>): string {
  if (ids.length === 0) {
    return '无'
  }

  return ids.map((id) => ingredientNameMap.get(id) || id).join('、')
}

function ingredientViews(ids: string[], ingredientNameMap: Map<string, string>): SelectedIngredientView[] {
  return Array.from(new Set(ids)).map((id) => ({
    id,
    name: ingredientNameMap.get(id) || ingredientById.get(id)?.name || id,
    icon: ingredientById.get(id)?.icon || '·'
  }))
}

function buildMenuTags(item: RecipeRecommendation): string[] {
  const occasionTag = item.recipe.timeMinutes <= 20 ? '快手家常' : '适合晚餐'
  return Array.from(new Set([occasionTag, ...item.recipe.tags])).slice(0, 2)
}

function buildCuratedReason(item: RecipeRecommendation): string {
  if (item.missingRequiredIngredientIds.length === 0 && item.missingSeasoningIds.length > 0) {
    return '现有食材已足够支撑主要风味，仅需少量基础调味。'
  }

  if (item.missingRequiredIngredientIds.length === 0) {
    return '经典搭配，风味平衡，适合作为今晚的一道主菜。'
  }

  return '用料克制，主味清晰，补充少量食材即可完整呈现。'
}

function buildLocalAlternativeSuggestions(
  item: RecipeRecommendation,
  ingredientNameMap: Map<string, string>
): string[] {
  const missingRequiredText = namesText(item.missingRequiredIngredientIds, ingredientNameMap)
  const missingSeasoningText = namesText(item.missingSeasoningIds, ingredientNameMap)
  const suggestions: string[] = []

  if (item.missingRequiredIngredientIds.length > 0) {
    suggestions.push(`缺少${missingRequiredText}时，优先选择同类食材替代。`)
  }

  if (item.missingSeasoningIds.length > 0) {
    suggestions.push(`缺少${missingSeasoningText}时，可用基础调味料先调整咸鲜味。`)
  }

  if (suggestions.length === 0) {
    suggestions.push('食材基本齐，可以按口味微调调味料。')
  }

  return suggestions
}

function toRecipeCardView(item: RecipeRecommendation): RecipeCardView {
  const recipe = item.recipe
  const sourceText = SOURCE_TEXT[item.source] || 'BASIC CURATED'
  const expiryReason = item.signals?.find((signal) => signal.type === 'expiring-pantry')?.reason
  const substitutes = item.substituteSuggestions || []
  const firstSubstitute = substitutes[0]

  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    coverImage: getRecipeDetailImage(recipe.id),
    matchRateText: `${item.matchRate}%`,
    tags: buildMenuTags(item),
    ownedIngredientCount: Math.max(0, recipe.requiredIngredientIds.length - item.missingRequiredIngredientIds.length),
    missingIngredientCount: item.missingRequiredIngredientIds.length,
    hasSubstitute: substitutes.length > 0,
    substituteText: firstSubstitute
      ? `${firstSubstitute.missingIngredientName}可替换`
      : '按原配方准备',
    aiReason: expiryReason || item.aiReason || item.reason || buildCuratedReason(item),
    timeText: `${recipe.timeMinutes} 分钟`,
    difficultyText: DIFFICULTY_TEXT[recipe.difficulty],
    sourceText,
    sourceClass: item.source === 'ai' || item.source === 'mock-ai' ? 'source-ai' : 'source-basic'
  }
}

function buildSourceNotice(items: RecipeRecommendation[]): Pick<
  RecipeListPageData,
  'sourceNoticeText' | 'sourceNoticeDesc' | 'sourceNoticeClass'
> {
  if (items.length === 0) {
    return { sourceNoticeText: '', sourceNoticeDesc: '', sourceNoticeClass: '' }
  }

  const hasAi = items.some((item) => item.source === 'ai' || item.source === 'mock-ai')
  const hasFallback = items.some((item) => item.source === 'fallback')

  if (hasFallback || !hasAi) {
    return {
      sourceNoticeText: '当前呈现主厨推荐',
      sourceNoticeDesc: 'AI 私人主厨暂未回应，精选菜单仍可正常查看。',
      sourceNoticeClass: 'notice-basic'
    }
  }

  return {
    sourceNoticeText: '私人主厨建议已准备',
    sourceNoticeDesc: '已结合现有食材与用餐偏好，为你编排菜单。',
    sourceNoticeClass: 'notice-ai'
  }
}

function uniqueValues<T extends string>(values: T[]): T[] {
  return Array.from(new Set(values))
}

function buildPreferenceOptions(
  data: RecipeListPageData,
  profile: LocalUserProfile,
  recentRecipeIds: string[]
) {
  const profileOptions = toRecommendationPreferences(profile, recentRecipeIds)

  return {
    ...profileOptions,
    maxTimeMinutes: data.timeFilter === 'all' ? profile.maxTimeMinutes : Number(data.timeFilter),
    maxDifficulty: data.difficultyFilter === 'all' ? profile.maxDifficulty : data.difficultyFilter,
    allergenTags: uniqueValues([
      ...(profileOptions.allergenTags || []),
      ...data.activeAllergenTags
    ] as AllergenTag[]),
    dislikedIngredientIds: uniqueValues([
      ...(profileOptions.dislikedIngredientIds || []),
      ...data.dislikedIngredientIds
    ])
  }
}

function countActiveFilters(data: RecipeListPageData): number {
  return (data.timeFilter === 'all' ? 0 : 1)
    + (data.difficultyFilter === 'all' ? 0 : 1)
    + data.activeAllergenTags.length
    + data.dislikedIngredientIds.length
}

Page({
  recommendations: [],

  data: {
    loading: true,
    errorMessage: '',
    selectedIngredients: [],
    selectedCount: 0,
    recipes: [],
    sortMode: 'recommend',
    sortOptions: buildSortOptions('recommend'),
    timeFilter: 'all',
    difficultyFilter: 'all',
    activeAllergenTags: [],
    dislikedIngredientIds: [],
    timeOptions: buildTimeOptions('all'),
    difficultyOptions: buildDifficultyOptions('all'),
    allergenOptions: buildToggleOptions(ALLERGEN_OPTIONS, []),
    dislikedOptions: buildToggleOptions(DISLIKED_OPTIONS, []),
    activeFilterCount: 0,
    noSelected: false,
    noRecommendation: false,
    sourceNoticeText: '',
    sourceNoticeDesc: '',
    sourceNoticeClass: ''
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
        this.recommendations = []
        this.setData({
          loading: false,
          selectedIngredients: [],
          selectedCount: 0,
          recipes: [],
          noSelected: true,
          noRecommendation: false,
          sourceNoticeText: '',
          sourceNoticeDesc: '',
          sourceNoticeClass: ''
        })
        this.refreshFilterOptions()
        return
      }

      this.recommendations = await getRecommendedRecipes(
        selectedIds,
        buildPreferenceOptions(this.data, profile, recentRecipeIds)
      )
      const sourceNotice = buildSourceNotice(this.recommendations)
      this.setData({
        loading: false,
        selectedIngredients: selectedIngredients.map(toSelectedIngredientView),
        selectedCount: selectedIds.length,
        noSelected: false,
        noRecommendation: this.recommendations.length === 0,
        ...sourceNotice
      })
      this.refreshFilterOptions()
      this.applySortAndRender()
    } catch (_error) {
      this.recommendations = []
      this.setData({
        loading: false,
        errorMessage: '推荐菜谱获取失败，请重试。',
        recipes: [],
        noRecommendation: false,
        sourceNoticeText: '',
        sourceNoticeDesc: '',
        sourceNoticeClass: ''
      })
    }
  },

  refreshFilterOptions(this: RecipeListPageInstance) {
    this.setData({
      sortOptions: buildSortOptions(this.data.sortMode),
      timeOptions: buildTimeOptions(this.data.timeFilter),
      difficultyOptions: buildDifficultyOptions(this.data.difficultyFilter),
      allergenOptions: buildToggleOptions(ALLERGEN_OPTIONS, this.data.activeAllergenTags),
      dislikedOptions: buildToggleOptions(DISLIKED_OPTIONS, this.data.dislikedIngredientIds),
      activeFilterCount: countActiveFilters(this.data)
    })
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

  async onTimeFilterTap(this: RecipeListPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const timeFilter = getDatasetValue(event, 'value') as TimeFilterValue

    if (!timeFilter || timeFilter === this.data.timeFilter) {
      return
    }

    this.setData({ timeFilter })
    this.refreshFilterOptions()
    await this.loadRecommendations()
  },

  async onDifficultyFilterTap(this: RecipeListPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const difficultyFilter = getDatasetValue(event, 'value') as DifficultyFilterValue

    if (!difficultyFilter || difficultyFilter === this.data.difficultyFilter) {
      return
    }

    this.setData({ difficultyFilter })
    this.refreshFilterOptions()
    await this.loadRecommendations()
  },

  async onAllergenTap(this: RecipeListPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const value = getDatasetValue(event, 'value') as AllergenTag

    if (!value) {
      return
    }

    this.setData({
      activeAllergenTags: toggleValue(this.data.activeAllergenTags, value)
    })
    this.refreshFilterOptions()
    await this.loadRecommendations()
  },

  async onDislikedTap(this: RecipeListPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const value = getDatasetValue(event, 'value')

    if (!value) {
      return
    }

    this.setData({
      dislikedIngredientIds: toggleValue(this.data.dislikedIngredientIds, value)
    })
    this.refreshFilterOptions()
    await this.loadRecommendations()
  },

  async onClearFilters(this: RecipeListPageInstance) {
    this.setData({
      timeFilter: 'all',
      difficultyFilter: 'all',
      activeAllergenTags: [],
      dislikedIngredientIds: []
    })
    this.refreshFilterOptions()
    await this.loadRecommendations()
  },

  goToIngredients() {
    wx.navigateTo({
      url: '/packages/food/pages/ingredients/index'
    })
  },

  goToRanking() {
    wx.switchTab({ url: '/pages/ranking/index' })
  },

  async onReselect() {
    await clearSelectedIngredientIds()
    wx.navigateTo({
      url: '/packages/food/pages/ingredients/index'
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
      url: `/packages/recipes/pages/recipe-detail/index?recipeId=${recipeId}`
    })
  }
})
