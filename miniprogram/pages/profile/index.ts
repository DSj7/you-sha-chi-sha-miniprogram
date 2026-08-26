import { getCommonIngredients } from '../../services/ingredient.service'
import {
  clearUserCache,
  readBrowsingHistoryRecipeIds,
  readFavoriteRecipeIds,
  readUserProfile,
  syncUserProfile,
  writeUserProfile,
  type LocalUserProfile
} from '../../stores/user.store'
import {
  getAiMode,
  hasCloudAiRuntime
} from '../../utils/ai-config'
import type { RecipeDifficulty } from '../../models/recipe'
import { USER_PREFERENCE_LEARNING_VERSION } from '../../models/user'
import { readShoppingListItems } from '../../services/shopping-list.service'
import { readPantryItems } from '../../services/pantry.service'
import { loadFeedbackStore } from '../../stores/feedback.store'

interface SelectOption {
  id: string
  label: string
  selected: boolean
}

interface ProfilePageData {
  loading: boolean
  saving: boolean
  errorMessage: string
  profile: LocalUserProfile
  favoriteCount: number
  historyCount: number
  selectedCount: number
  shoppingPendingCount: number
  feedbackCount: number
  aiStatusText: string
  aiStatusHint: string
  aiReady: boolean
  tasteOptions: SelectOption[]
  allergenOptions: SelectOption[]
  dietOptions: SelectOption[]
  toolOptions: SelectOption[]
  commonIngredientOptions: SelectOption[]
  dislikedText: string
  timeLabels: string[]
  timeValues: number[]
  selectedTimeIndex: number
  difficultyLabels: string[]
  difficultyValues: RecipeDifficulty[]
  selectedDifficultyIndex: number
  familySize: number
  syncText: string
}

interface ProfilePageInstance {
  data: ProfilePageData
  setData(data: Partial<ProfilePageData>): void
  loadProfile(): Promise<void>
}

const DEFAULT_PROFILE: LocalUserProfile = {
  nickname: '我的厨房',
  avatarText: '食',
  slogan: '依照现有食材，安排每日菜单。',
  tasteTags: [],
  dislikedIngredientIds: [],
  dislikedIngredients: [],
  allergenTags: [],
  dietTypes: [],
  maxTimeMinutes: undefined,
  maxDifficulty: undefined,
  availableTools: ['炒锅', '锅铲', '刀', '砧板'],
  commonIngredientIds: [],
  familySize: 2,
  ingredientWeights: {},
  recipeTagWeights: {},
  tasteSignalWeights: {},
  learningVersion: USER_PREFERENCE_LEARNING_VERSION,
  updatedAt: 0,
  syncStatus: 'synced'
}

const TASTE_OPTIONS: Array<Omit<SelectOption, 'selected'>> = [
  { id: '家常', label: '家常' },
  { id: '清淡', label: '清淡' },
  { id: '香辣', label: '香辣' },
  { id: '酸甜', label: '酸甜' },
  { id: '鲜香', label: '鲜香' },
  { id: '少油', label: '少油' },
  { id: '低盐', label: '低盐' }
]

const ALLERGEN_OPTIONS: Array<Omit<SelectOption, 'selected'>> = [
  { id: 'egg', label: '蛋类' },
  { id: 'dairy', label: '奶类' },
  { id: 'soy', label: '大豆' },
  { id: 'seafood', label: '海鲜' },
  { id: 'shellfish', label: '甲壳贝类' },
  { id: 'gluten', label: '麸质' },
  { id: 'peanut', label: '花生' },
  { id: 'sesame', label: '芝麻' },
  { id: 'mushroom', label: '菌菇' }
]

const DIET_OPTIONS: Array<Omit<SelectOption, 'selected'>> = [
  { id: 'vegetarian', label: '素食' },
  { id: 'light', label: '清淡' },
  { id: 'high_protein', label: '高蛋白' }
]

const TOOL_OPTIONS: Array<Omit<SelectOption, 'selected'>> = [
  { id: '炒锅', label: '炒锅' },
  { id: '锅铲', label: '锅铲' },
  { id: '刀', label: '刀' },
  { id: '砧板', label: '砧板' },
  { id: '汤锅', label: '汤锅' },
  { id: '平底锅', label: '平底锅' },
  { id: '蒸锅', label: '蒸锅' },
  { id: '电饭煲', label: '电饭煲' },
  { id: '空气炸锅', label: '空气炸锅' },
  { id: '烤箱', label: '烤箱' },
  { id: '微波炉', label: '微波炉' }
]

function buildOptions(options: Array<Omit<SelectOption, 'selected'>>, activeValues: string[]): SelectOption[] {
  const activeSet = new Set(activeValues)
  return options.map((item) => ({
    ...item,
    selected: activeSet.has(item.id) || activeSet.has(item.label)
  }))
}

function selectedValues(options: SelectOption[]): string[] {
  return options.filter((item) => item.selected).map((item) => item.id)
}

function toggleOption(options: SelectOption[], id: string): SelectOption[] {
  return options.map((item) => item.id === id ? { ...item, selected: !item.selected } : item)
}

function parseListText(value: string): string[] {
  return Array.from(new Set(
    value
      .split(/[，,、\s]+/)
      .map((item) => item.trim())
      .filter(Boolean)
  )).slice(0, 30)
}

function getDatasetId(event: { currentTarget?: { dataset?: { id?: string } } }): string {
  return event.currentTarget?.dataset?.id || ''
}

function findNumberIndex(values: number[], value?: number): number {
  if (!value) {
    return 0
  }

  const exactIndex = values.indexOf(value)
  return exactIndex >= 0 ? exactIndex : Math.max(values.findIndex((item) => item >= value), 0)
}

function findDifficultyIndex(values: RecipeDifficulty[], value?: RecipeDifficulty): number {
  if (!value) {
    return 0
  }

  const index = values.findIndex((item, itemIndex) => itemIndex > 0 && item === value)
  return index >= 0 ? index : 0
}

function syncText(profile: LocalUserProfile): string {
  if (profile.syncStatus === 'synced') {
    return '已同步'
  }

  if (profile.syncStatus === 'error') {
    return '已本地保存，等待云端恢复后同步'
  }

  return '待同步'
}

Page({
  data: {
    profile: DEFAULT_PROFILE,
    loading: true,
    saving: false,
    errorMessage: '',
    favoriteCount: 0,
    historyCount: 0,
    selectedCount: 0,
    shoppingPendingCount: 0,
    feedbackCount: 0,
    aiStatusText: '正在检查',
    aiStatusHint: '正在确认私人主厨服务状态',
    aiReady: false,
    tasteOptions: buildOptions(TASTE_OPTIONS, []),
    allergenOptions: buildOptions(ALLERGEN_OPTIONS, []),
    dietOptions: buildOptions(DIET_OPTIONS, []),
    toolOptions: buildOptions(TOOL_OPTIONS, DEFAULT_PROFILE.availableTools),
    commonIngredientOptions: [],
    dislikedText: '',
    timeLabels: ['不限', '15 分钟', '30 分钟', '45 分钟', '60 分钟', '90 分钟', '120 分钟'],
    timeValues: [0, 15, 30, 45, 60, 90, 120],
    selectedTimeIndex: 0,
    difficultyLabels: ['不限', '简单', '中等', '较难'],
    difficultyValues: ['easy', 'easy', 'medium', 'hard'],
    selectedDifficultyIndex: 0,
    familySize: 2,
    syncText: '已同步'
  },

  onLoad(this: ProfilePageInstance) {
    this.loadProfile()
  },

  onShow(this: ProfilePageInstance) {
    if (!this.data.loading) {
      this.loadProfile()
    }
  },

  async loadProfile(this: ProfilePageInstance) {
    try {
      this.setData({
        loading: true,
        errorMessage: ''
      })

      const [
        profile,
        favoriteIds,
        historyIds,
        pantryResult,
        commonIngredients,
        shoppingListResult,
        feedbackResult
      ] = await Promise.all([
        syncUserProfile(),
        readFavoriteRecipeIds(),
        readBrowsingHistoryRecipeIds(),
        readPantryItems(),
        getCommonIngredients(24),
        readShoppingListItems(),
        loadFeedbackStore()
      ])
      const commonOptions = commonIngredients.map((ingredient) => ({
        id: ingredient.id,
        label: ingredient.name,
        selected: profile.commonIngredientIds.includes(ingredient.id)
      }))

      this.setData({
        loading: false,
        profile,
        favoriteCount: favoriteIds.length,
        historyCount: historyIds.length,
        selectedCount: pantryResult.ok
          ? pantryResult.data.filter((item) => item.status === 'active' && item.quantity > 0).length
          : 0,
        shoppingPendingCount: shoppingListResult.ok ? shoppingListResult.data.filter((item) => !item.checked).length : 0,
        feedbackCount: feedbackResult.ok ? feedbackResult.data.length : 0,
        aiReady: getAiMode() === 'cloud' && hasCloudAiRuntime(),
        aiStatusText: getAiMode() === 'cloud' && hasCloudAiRuntime() ? 'AI 私人主厨可用' : '当前使用基础推荐',
        aiStatusHint: getAiMode() === 'cloud' && hasCloudAiRuntime()
          ? '菜单推荐与咨询将由 AI 私人主厨提供'
          : '主厨推荐仍可正常使用',
        tasteOptions: buildOptions(TASTE_OPTIONS, profile.tasteTags),
        allergenOptions: buildOptions(ALLERGEN_OPTIONS, profile.allergenTags),
        dietOptions: buildOptions(DIET_OPTIONS, profile.dietTypes),
        toolOptions: buildOptions(TOOL_OPTIONS, profile.availableTools),
        commonIngredientOptions: commonOptions,
        dislikedText: profile.dislikedIngredients.join('、'),
        selectedTimeIndex: profile.maxTimeMinutes ? findNumberIndex(this.data.timeValues, profile.maxTimeMinutes) : 0,
        selectedDifficultyIndex: findDifficultyIndex(this.data.difficultyValues, profile.maxDifficulty),
        familySize: profile.familySize,
        syncText: syncText(profile)
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: '厨房资料读取失败，请重试。'
      })
    }
  },

  onTasteTap(this: ProfilePageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    this.setData({ tasteOptions: toggleOption(this.data.tasteOptions, getDatasetId(event)) })
  },

  onAllergenTap(this: ProfilePageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    this.setData({ allergenOptions: toggleOption(this.data.allergenOptions, getDatasetId(event)) })
  },

  onDietTap(this: ProfilePageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    this.setData({ dietOptions: toggleOption(this.data.dietOptions, getDatasetId(event)) })
  },

  onToolTap(this: ProfilePageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    this.setData({ toolOptions: toggleOption(this.data.toolOptions, getDatasetId(event)) })
  },

  onCommonIngredientTap(this: ProfilePageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    this.setData({
      commonIngredientOptions: toggleOption(this.data.commonIngredientOptions, getDatasetId(event))
    })
  },

  onDislikedInput(this: ProfilePageInstance, event: { detail?: { value?: string } }) {
    this.setData({ dislikedText: event.detail?.value || '' })
  },

  onTimeChange(this: ProfilePageInstance, event: { detail?: { value?: string | number } }) {
    this.setData({ selectedTimeIndex: Number(event.detail?.value || 0) })
  },

  onDifficultyChange(this: ProfilePageInstance, event: { detail?: { value?: string | number } }) {
    this.setData({ selectedDifficultyIndex: Number(event.detail?.value || 0) })
  },

  onDecreaseFamilySize(this: ProfilePageInstance) {
    this.setData({ familySize: Math.max(1, this.data.familySize - 1) })
  },

  onIncreaseFamilySize(this: ProfilePageInstance) {
    this.setData({ familySize: Math.min(20, this.data.familySize + 1) })
  },

  async onSaveProfile(this: ProfilePageInstance) {
    if (this.data.saving) {
      return
    }

    this.setData({ saving: true })
    const maxTime = this.data.timeValues[this.data.selectedTimeIndex]
    const difficultyIndex = this.data.selectedDifficultyIndex
    const profile: LocalUserProfile = {
      ...this.data.profile,
      tasteTags: selectedValues(this.data.tasteOptions),
      dislikedIngredientIds: [],
      dislikedIngredients: parseListText(this.data.dislikedText),
      allergenTags: selectedValues(this.data.allergenOptions) as LocalUserProfile['allergenTags'],
      dietTypes: selectedValues(this.data.dietOptions),
      maxTimeMinutes: maxTime > 0 ? maxTime : undefined,
      maxDifficulty: difficultyIndex > 0 ? this.data.difficultyValues[difficultyIndex] : undefined,
      availableTools: selectedValues(this.data.toolOptions),
      commonIngredientIds: selectedValues(this.data.commonIngredientOptions),
      familySize: this.data.familySize
    }

    await writeUserProfile(profile)
    const savedProfile = await readUserProfile()
    this.setData({
      profile: savedProfile,
      saving: false,
      syncText: syncText(savedProfile)
    })
    wx.showToast({
      title: savedProfile.syncStatus === 'synced' ? '偏好已保存' : '已本地保存',
      icon: 'success'
    })
  },

  goToFavorites() {
    wx.navigateTo({
      url: '/packages/account/pages/favorites/index'
    })
  },

  goToHistory() {
    wx.navigateTo({
      url: '/packages/account/pages/history/index'
    })
  },

  goToPantry() {
    wx.navigateTo({
      url: '/packages/food/pages/pantry/index'
    })
  },

  goToShoppingList() {
    wx.navigateTo({
      url: '/packages/account/pages/shopping-list/index'
    })
  },

  goToFeedbackHistory() {
    wx.navigateTo({
      url: '/packages/account/pages/history/index?view=feedback'
    })
  },

  goToAiChat() {
    wx.navigateTo({
      url: '/packages/ai/pages/ai-chat/index'
    })
  },

  goToPreferences() {
    (wx as unknown as {
      pageScrollTo(options: { selector: string, duration: number }): void
    }).pageScrollTo({
      selector: '#preference-settings',
      duration: 300
    })
  },

  goToRanking() {
    wx.switchTab({
      url: '/pages/ranking/index'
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
  }
})
