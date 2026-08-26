import type {
  GeneratedRecipe,
  GeneratedRecipeResult,
  GeneratedRecipeStep
} from '../../../../models/ai'
import type { RecipeDifficulty } from '../../../../models/recipe'
import { getIngredientsByIds } from '../../../../services/ingredient.service'
import { generateRecipe } from '../../../../services/generated-recipe.service'
import { startOrResumeCookingSessionStore } from '../../../../stores/cooking-session.store'
import {
  readSelectedIngredientIds,
  toggleIngredientSelection
} from '../../../../stores/ingredient.store'
import { readUserProfile } from '../../../../stores/user.store'
import { resolveFailureFeedback } from '../../../../utils/status-feedback'
import { createGeneratedRecipeSnapshot } from '../../../../utils/recipe-snapshot'

interface SelectOption {
  id: string
  label: string
  selected: boolean
}

interface SelectedIngredientView {
  id: string
  name: string
  icon: string
}

interface RecipeStepView extends GeneratedRecipeStep {
  heatText: string
  timerText: string
}

interface GeneratedRecipeView extends Omit<GeneratedRecipe, 'steps'> {
  difficultyText: string
  timeText: string
  servingsText: string
  steps: RecipeStepView[]
}

interface GeneratedRecipePageData {
  statusBarHeight: number
  state: 'loading' | 'form' | 'generating' | 'result' | 'error'
  selectedIngredients: SelectedIngredientView[]
  selectedIngredientIds: string[]
  selectedCount: number
  tasteOptions: SelectOption[]
  allergenOptions: SelectOption[]
  toolOptions: SelectOption[]
  dislikedText: string
  timeLabels: string[]
  timeValues: number[]
  selectedTimeIndex: number
  difficultyLabels: string[]
  difficultyValues: RecipeDifficulty[]
  selectedDifficultyIndex: number
  servings: number
  errorMessage: string
  errorTitle: string
  errorReason: string
  validationMessages: string[]
  generatedRecipeId: string
  recipe: GeneratedRecipeView | null
  startingCooking: boolean
}

interface GeneratedRecipePageInstance {
  data: GeneratedRecipePageData
  setData(data: Partial<GeneratedRecipePageData>): void
  loadSelectedIngredients(): Promise<void>
  onGenerate(): Promise<void>
}

const TASTE_OPTIONS: SelectOption[] = [
  { id: '家常', label: '家常', selected: true },
  { id: '清淡', label: '清淡', selected: false },
  { id: '香辣', label: '香辣', selected: false },
  { id: '酸甜', label: '酸甜', selected: false },
  { id: '鲜香', label: '鲜香', selected: false },
  { id: '少油', label: '少油', selected: false },
  { id: '低盐', label: '低盐', selected: false }
]

const ALLERGEN_OPTIONS: SelectOption[] = [
  { id: 'egg', label: '蛋类', selected: false },
  { id: 'dairy', label: '奶类', selected: false },
  { id: 'soy', label: '大豆', selected: false },
  { id: 'seafood', label: '海鲜', selected: false },
  { id: 'shellfish', label: '甲壳贝类', selected: false },
  { id: 'gluten', label: '麸质', selected: false },
  { id: 'peanut', label: '花生', selected: false },
  { id: 'sesame', label: '芝麻', selected: false },
  { id: 'mushroom', label: '菌菇', selected: false }
]

const TOOL_OPTIONS: SelectOption[] = [
  { id: '炒锅', label: '炒锅', selected: true },
  { id: '锅铲', label: '锅铲', selected: true },
  { id: '刀', label: '刀', selected: true },
  { id: '砧板', label: '砧板', selected: true },
  { id: '汤锅', label: '汤锅', selected: false },
  { id: '平底锅', label: '平底锅', selected: false },
  { id: '蒸锅', label: '蒸锅', selected: false },
  { id: '电饭煲', label: '电饭煲', selected: false },
  { id: '空气炸锅', label: '空气炸锅', selected: false },
  { id: '烤箱', label: '烤箱', selected: false },
  { id: '微波炉', label: '微波炉', selected: false },
  { id: '砂锅', label: '砂锅', selected: false },
  { id: '料理机', label: '料理机', selected: false },
  { id: '碗', label: '碗', selected: true }
]

const DIFFICULTY_TEXT: Record<RecipeDifficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '较难'
}

const HEAT_TEXT: Record<GeneratedRecipeStep['heat'], string> = {
  none: '无需加热',
  low: '小火',
  medium: '中火',
  high: '大火'
}

function cloneOptions(options: SelectOption[]): SelectOption[] {
  return options.map((item) => ({ ...item }))
}

function getDatasetId(event: { currentTarget?: { dataset?: { id?: string } }, detail?: { ingredientId?: string } }): string {
  return event.detail?.ingredientId
    || event.currentTarget?.dataset?.id
    || ''
}

function toggleOption(options: SelectOption[], id: string): SelectOption[] {
  return options.map((item) => item.id === id
    ? { ...item, selected: !item.selected }
    : item)
}

function selectedValues(options: SelectOption[]): string[] {
  return options.filter((item) => item.selected).map((item) => item.id)
}

function applyOptionSelection(options: SelectOption[], values: string[], keepDefault = false): SelectOption[] {
  const valueSet = new Set(values)
  if (valueSet.size === 0 && keepDefault) {
    return cloneOptions(options)
  }

  return options.map((item) => ({
    ...item,
    selected: valueSet.has(item.id) || valueSet.has(item.label)
  }))
}

function findNumberIndex(values: number[], value?: number): number {
  if (!value) {
    return -1
  }

  const exactIndex = values.indexOf(value)
  if (exactIndex >= 0) {
    return exactIndex
  }

  return values.findIndex((item) => item >= value)
}

function formatTimer(seconds: number): string {
  if (seconds <= 0) {
    return '无需单独计时'
  }

  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  if (minutes > 0 && remainingSeconds > 0) {
    return `${minutes} 分 ${remainingSeconds} 秒`
  }

  return minutes > 0 ? `${minutes} 分钟` : `${remainingSeconds} 秒`
}

function toRecipeView(result: GeneratedRecipeResult): GeneratedRecipeView {
  const recipe = result.recipe
  return {
    ...recipe,
    difficultyText: DIFFICULTY_TEXT[recipe.difficulty],
    timeText: `${recipe.timeMinutes} 分钟`,
    servingsText: `${recipe.servings} 人份`,
    steps: recipe.steps.map((step) => ({
      ...step,
      heatText: HEAT_TEXT[step.heat],
      timerText: formatTimer(step.timerSeconds)
    }))
  }
}

function parseDislikedIngredients(value: string): string[] {
  return Array.from(new Set(
    value
      .split(/[，,、\s]+/)
      .map((item) => item.trim())
      .filter(Boolean)
  )).slice(0, 20)
}

Page({
  data: {
    statusBarHeight: 0,
    state: 'loading',
    selectedIngredients: [],
    selectedIngredientIds: [],
    selectedCount: 0,
    tasteOptions: cloneOptions(TASTE_OPTIONS),
    allergenOptions: cloneOptions(ALLERGEN_OPTIONS),
    toolOptions: cloneOptions(TOOL_OPTIONS),
    dislikedText: '',
    timeLabels: ['15 分钟', '30 分钟', '45 分钟', '60 分钟', '90 分钟', '120 分钟'],
    timeValues: [15, 30, 45, 60, 90, 120],
    selectedTimeIndex: 1,
    difficultyLabels: ['简单', '中等', '较难'],
    difficultyValues: ['easy', 'medium', 'hard'],
    selectedDifficultyIndex: 1,
    servings: 2,
    errorMessage: '',
    errorTitle: '菜单定制未完成',
    errorReason: '',
    validationMessages: [],
    generatedRecipeId: '',
    recipe: null,
    startingCooking: false
  },

  onLoad(this: GeneratedRecipePageInstance) {
    this.setData({
      statusBarHeight: wx.getWindowInfo().statusBarHeight || 0
    })
    this.loadSelectedIngredients()
  },

  onShow(this: GeneratedRecipePageInstance) {
    if (this.data.state === 'form' || this.data.state === 'error') {
      this.loadSelectedIngredients()
    }
  },

  async loadSelectedIngredients(this: GeneratedRecipePageInstance) {
    const [selectedIngredientIds, profile] = await Promise.all([
      readSelectedIngredientIds(),
      readUserProfile()
    ])
    const selectedIngredients = await getIngredientsByIds(selectedIngredientIds)
    const selectedTimeIndex = findNumberIndex(this.data.timeValues, profile.maxTimeMinutes)
    const selectedDifficultyIndex = profile.maxDifficulty
      ? this.data.difficultyValues.indexOf(profile.maxDifficulty)
      : -1

    this.setData({
      state: 'form',
      selectedIngredientIds,
      selectedIngredients: selectedIngredients.map((item) => ({
        id: item.id,
        name: item.name,
        icon: item.icon
      })),
      selectedCount: selectedIngredients.length,
      tasteOptions: applyOptionSelection(TASTE_OPTIONS, profile.tasteTags, true),
      allergenOptions: applyOptionSelection(ALLERGEN_OPTIONS, profile.allergenTags),
      toolOptions: applyOptionSelection(TOOL_OPTIONS, profile.availableTools, true),
      dislikedText: profile.dislikedIngredients.join('、'),
      selectedTimeIndex: selectedTimeIndex >= 0 ? selectedTimeIndex : this.data.selectedTimeIndex,
      selectedDifficultyIndex: selectedDifficultyIndex >= 0 ? selectedDifficultyIndex : this.data.selectedDifficultyIndex,
      servings: profile.familySize
    })
  },

  goBack() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack({ delta: 1 })
      return
    }
    wx.switchTab({ url: '/pages/index/index' })
  },

  goToIngredients() {
    wx.navigateTo({ url: '/packages/food/pages/ingredients/index' })
  },

  goToBasicRecommendations() {
    wx.navigateTo({ url: '/packages/recipes/pages/recipe-list/index' })
  },

  async onIngredientRemove(this: GeneratedRecipePageInstance, event: { detail?: { ingredientId?: string } }) {
    const ingredientId = getDatasetId(event)
    if (!ingredientId) {
      return
    }
    await toggleIngredientSelection(ingredientId)
    await this.loadSelectedIngredients()
  },

  onTasteTap(this: GeneratedRecipePageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    const id = getDatasetId(event)
    this.setData({ tasteOptions: toggleOption(this.data.tasteOptions, id) })
  },

  onAllergenTap(this: GeneratedRecipePageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    const id = getDatasetId(event)
    this.setData({ allergenOptions: toggleOption(this.data.allergenOptions, id) })
  },

  onToolTap(this: GeneratedRecipePageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    const id = getDatasetId(event)
    this.setData({ toolOptions: toggleOption(this.data.toolOptions, id) })
  },

  onDislikedInput(this: GeneratedRecipePageInstance, event: { detail?: { value?: string } }) {
    this.setData({
      dislikedText: event.detail?.value || ''
    })
  },

  onTimeChange(this: GeneratedRecipePageInstance, event: { detail?: { value?: string | number } }) {
    this.setData({
      selectedTimeIndex: Number(event.detail?.value || 0)
    })
  },

  onDifficultyChange(this: GeneratedRecipePageInstance, event: { detail?: { value?: string | number } }) {
    this.setData({
      selectedDifficultyIndex: Number(event.detail?.value || 0)
    })
  },

  onDecreaseServings(this: GeneratedRecipePageInstance) {
    this.setData({ servings: Math.max(1, this.data.servings - 1) })
  },

  onIncreaseServings(this: GeneratedRecipePageInstance) {
    this.setData({ servings: Math.min(10, this.data.servings + 1) })
  },

  async onGenerate(this: GeneratedRecipePageInstance) {
    if (this.data.state === 'generating') {
      return
    }

    if (this.data.selectedIngredientIds.length === 0) {
      wx.showToast({ title: '请先选择已有食材', icon: 'none' })
      return
    }

    const availableTools = selectedValues(this.data.toolOptions)
    if (availableTools.length === 0) {
      wx.showToast({ title: '请至少选择一种厨具', icon: 'none' })
      return
    }

    this.setData({
      state: 'generating',
      errorMessage: '',
      validationMessages: [],
      generatedRecipeId: '',
      recipe: null,
      startingCooking: false
    })

    const profile = await readUserProfile()
    const response = await generateRecipe({
      availableIngredientIds: this.data.selectedIngredientIds,
      tastePreferences: selectedValues(this.data.tasteOptions),
      dislikedIngredientIds: profile.dislikedIngredientIds,
      dislikedIngredients: Array.from(new Set([
        ...profile.dislikedIngredients,
        ...parseDislikedIngredients(this.data.dislikedText)
      ])),
      allergenTags: Array.from(new Set([
        ...profile.allergenTags,
        ...selectedValues(this.data.allergenOptions)
      ])),
      maxTimeMinutes: this.data.timeValues[this.data.selectedTimeIndex],
      maxDifficulty: this.data.difficultyValues[this.data.selectedDifficultyIndex],
      servings: this.data.servings,
      availableTools
    })

    if (!response.ok) {
      const feedback = resolveFailureFeedback('aiRecipeFailed', response.error, response.message)
      this.setData({
        state: 'error',
        errorTitle: feedback.title,
        errorMessage: feedback.description,
        errorReason: feedback.reason,
        validationMessages: (response.validationIssues || []).slice(0, 3).map((item) => item.message)
      })
      return
    }

    this.setData({
      state: 'result',
      generatedRecipeId: response.data.generatedRecipeId,
      recipe: toRecipeView(response.data)
    })
  },

  onRetry(this: GeneratedRecipePageInstance) {
    this.onGenerate()
  },

  async onStartCooking(this: GeneratedRecipePageInstance) {
    if (this.data.startingCooking || !this.data.generatedRecipeId || !this.data.recipe) {
      return
    }

    this.setData({ startingCooking: true })

    try {
      const snapshot = createGeneratedRecipeSnapshot(
        this.data.generatedRecipeId,
        this.data.recipe
      )
      const result = await startOrResumeCookingSessionStore({
        recipeId: this.data.generatedRecipeId,
        recipeSource: 'generated',
        recipeSnapshot: snapshot
      })

      if (!result.ok) {
        this.setData({ startingCooking: false })
        if (result.canReset) {
          wx.navigateTo({
            url: '/packages/recipes/pages/cooking-mode/index?sessionId=repair-cooking-progress'
          })
          return
        }
        wx.showToast({ title: result.message, icon: 'none' })
        return
      }

      this.setData({ startingCooking: false })
      wx.navigateTo({
        url: `/packages/recipes/pages/cooking-mode/index?sessionId=${encodeURIComponent(result.data.session.id)}&resumed=${result.data.resumed ? '1' : '0'}`
      })
    } catch (_error) {
      this.setData({ startingCooking: false })
      wx.showToast({ title: '料理模式准备失败，请稍后再试', icon: 'none' })
    }
  },

  onBackToForm(this: GeneratedRecipePageInstance) {
    this.setData({
      state: 'form',
      errorMessage: '',
      errorReason: '',
      validationMessages: []
    })
  }
})
