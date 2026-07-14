import type { AiChatMessage } from '../../models/ai'
import type { Ingredient } from '../../models/ingredient'
import type { Recipe, RecipeHeat, RecipeStep } from '../../models/recipe'
import { chatWithCookingAssistant } from '../../services/ai.service'
import { getIngredientsByIds } from '../../services/ingredient.service'
import { getRecipeById } from '../../services/recipe.service'
import { readSelectedIngredientIds } from '../../stores/ingredient.store'
import { readUserProfile, toggleFavoriteRecipe } from '../../stores/user.store'
import { resolveFailureFeedback } from '../../utils/status-feedback'

type ChatMessageType = 'welcome' | 'user' | 'assistant' | 'recipe-card' | 'substitution' | 'error'

interface ChatMessageView {
  id: string
  type: ChatMessageType
  role: 'user' | 'assistant'
  content: string
  timeText: string
  recipe?: RecipeCardMessage
  suggestions?: string[]
  favorited?: boolean
  canRegenerate?: boolean
  sections?: string[]
}

interface RecipeCardMessage {
  id: string
  name: string
  description: string
  image: string
  metaText: string
  tags: string[]
}

interface ContextChip {
  value: string
  label: string
  active: boolean
}

interface QuickQuestion {
  text: string
}

interface AiChatPageData {
  loading: boolean
  generating: boolean
  stopped: boolean
  errorMessage: string
  inputValue: string
  messages: ChatMessageView[]
  quickQuestions: QuickQuestion[]
  visibleQuickQuestions: QuickQuestion[]
  showAllQuickQuestions: boolean
  canSend: boolean
  scrollTarget: string
  noAiKey: boolean
  keyboardOpen: boolean
  selectedIngredientText: string
  currentRecipeName: string
  currentStepText: string
  allergyOptions: ContextChip[]
  tasteOptions: ContextChip[]
  toolOptions: ContextChip[]
  hasAiError: boolean
  aiErrorTitle: string
  aiErrorReason: string
}

interface AiChatPageInstance {
  data: AiChatPageData
  selectedIngredients: Ingredient[]
  currentRecipe: Recipe | null
  currentStep: RecipeStep | null
  conversationSummary: string
  lastUserQuestion: string
  requestSeq: number
  loadOptions: Record<string, string | undefined>
  setData(data: Partial<AiChatPageData>): void
  initialize(options: Record<string, string | undefined>): Promise<void>
  sendQuestion(question: string, regenerate?: boolean): Promise<void>
  appendMessage(message: Omit<ChatMessageView, 'id' | 'timeText'>): string
  buildAiMessages(question: string): AiChatMessage[]
  refreshSummary(): void
  buildLocalFallback(): Promise<void>
}

const DEFAULT_RECIPE_IMAGE = '/assets/images/recipe-placeholder.png'
const MAX_RECENT_MESSAGES = 8
const SUMMARY_TRIGGER_COUNT = 12

const QUICK_QUESTIONS: QuickQuestion[] = [
  { text: '我现在能做什么？' },
  { text: '这道菜怎么做？' },
  { text: '没有这个食材怎么办？' },
  { text: '可以做成不辣的吗？' },
  { text: '两个人份量怎么调整？' },
  { text: '下一步怎么做？' }
]

const ALLERGY_OPTIONS = [
  { value: 'egg', label: '鸡蛋' },
  { value: 'dairy', label: '乳制品' },
  { value: 'soy', label: '大豆' },
  { value: 'seafood', label: '海鲜' },
  { value: 'shellfish', label: '贝壳类' },
  { value: 'gluten', label: '麸质' },
  { value: 'peanut', label: '花生' },
  { value: 'sesame', label: '芝麻' }
]

const TASTE_OPTIONS = [
  { value: 'less_spicy', label: '少辣' },
  { value: 'light', label: '清淡' },
  { value: 'less_oil', label: '少油' },
  { value: 'high_protein', label: '高蛋白' },
  { value: 'soft', label: '软烂' }
]

const TOOL_OPTIONS = [
  { value: '炒锅', label: '炒锅' },
  { value: '蒸锅', label: '蒸锅' },
  { value: '空气炸锅', label: '空气炸锅' },
  { value: '电饭煲', label: '电饭煲' },
  { value: '烤箱', label: '烤箱' }
]

const HEAT_TEXT: Record<RecipeHeat, string> = {
  none: '无需加热',
  low: '小火',
  medium: '中火',
  high: '大火'
}

function nowText(): string {
  const date = new Date()
  const hour = `${date.getHours()}`.padStart(2, '0')
  const minute = `${date.getMinutes()}`.padStart(2, '0')
  return `${hour}:${minute}`
}

function messageId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function buildChips(options: Array<{ value: string; label: string }>, activeValues: string[] = []): ContextChip[] {
  const activeSet = new Set(activeValues)
  return options.map((item) => ({
    ...item,
    active: activeSet.has(item.value)
  }))
}

function activeLabels(items: ContextChip[]): string[] {
  return items.filter((item) => item.active).map((item) => item.label)
}

function getOptionNumber(options: Record<string, string | undefined>, key: string): number {
  const value = Number(options[key] || 0)
  return Number.isFinite(value) ? value : 0
}

function compactText(value: string, maxLength: number): string {
  const text = value.replace(/\s+/g, ' ').trim()
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text
}

function splitMessageSections(value: string): string[] {
  const sections = value
    .split(/\n{2,}|\n(?=\s*(?:[-•]|\d+[.、]|第[一二三四五六七八九十\d]+步))/)
    .map((item) => item.trim())
    .filter(Boolean)

  return sections.length > 0 ? sections : [value]
}

function isMissingAiKey(error: string, message?: string): boolean {
  return error === 'AI_KEY_MISSING' || /key.*(?:missing|not configured)/i.test(message || '')
}

function getAiErrorContent(error: string, message?: string): string {
  if (isMissingAiKey(error, message)) {
    return 'AI 服务还没有配置密钥，暂时无法生成回答。你仍然可以使用基础推荐，按当前食材查找能做的菜。'
  }

  if (error === 'AI_TIMEOUT') {
    return '这次回答等得有点久，可能是网络拥挤。请重试一次，或先使用基础推荐。'
  }

  if (error === 'NETWORK_ERROR') {
    return '网络连接异常，这次回答没有发送成功。请检查网络后重试，或先使用基础推荐。'
  }

  if (error === 'CLOUD_UNAVAILABLE') {
    return '云函数暂时不可用，AI 助手无法回答。请稍后重试，或先使用基础推荐。'
  }

  if (error === 'AI_RATE_LIMIT') {
    return '今天的 AI 使用次数已达到上限。你可以先使用基础推荐继续做菜。'
  }

  return 'AI 助手刚刚走神了，没有生成成功。请重试一次，或先使用基础推荐。'
}

function recipeToCard(recipe: Recipe): RecipeCardMessage {
  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    image: recipe.image || DEFAULT_RECIPE_IMAGE,
    metaText: `${recipe.timeMinutes} 分钟 · ${recipe.servings} 人份 · ${recipe.requiredTools.join('、') || '常规厨具'}`,
    tags: recipe.tags.slice(0, 3)
  }
}

function buildStepText(step: RecipeStep | null): string {
  if (!step) {
    return '暂未选择步骤'
  }

  const timerText = step.timerSeconds > 0 ? `，约 ${Math.round(step.timerSeconds / 60)} 分钟` : ''
  return `第 ${step.order} 步：${step.text}。火候：${HEAT_TEXT[step.heat]}${timerText}`
}

function createSummary(messages: ChatMessageView[]): string {
  const turns = messages
    .filter((item) => item.type === 'user' || item.type === 'assistant')
    .slice(-SUMMARY_TRIGGER_COUNT)
    .map((item) => `${item.role === 'user' ? '用户' : '助手'}：${compactText(item.content, 80)}`)

  return turns.join(' / ')
}

function getDatasetValue(event: { currentTarget?: { dataset?: { value?: string; id?: string } } }, key: 'value' | 'id'): string {
  return event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset[key]
    ? event.currentTarget.dataset[key] || ''
    : ''
}

Page({
  selectedIngredients: [],
  currentRecipe: null,
  currentStep: null,
  conversationSummary: '',
  lastUserQuestion: '',
  requestSeq: 0,
  loadOptions: {},

  data: {
    loading: true,
    generating: false,
    stopped: false,
    errorMessage: '',
    inputValue: '',
    messages: [],
    quickQuestions: QUICK_QUESTIONS,
    visibleQuickQuestions: QUICK_QUESTIONS.slice(0, 3),
    showAllQuickQuestions: false,
    canSend: false,
    scrollTarget: '',
    noAiKey: false,
    keyboardOpen: false,
    selectedIngredientText: '未选择食材',
    currentRecipeName: '未指定菜谱',
    currentStepText: '暂未选择步骤',
    allergyOptions: buildChips(ALLERGY_OPTIONS),
    tasteOptions: buildChips(TASTE_OPTIONS, ['less_spicy']),
    toolOptions: buildChips(TOOL_OPTIONS, ['炒锅']),
    hasAiError: false,
    aiErrorTitle: 'AI 聊天失败',
    aiErrorReason: ''
  },

  onLoad(this: AiChatPageInstance, options: Record<string, string | undefined>) {
    this.loadOptions = options
    this.initialize(options)
  },

  async initialize(this: AiChatPageInstance, options: Record<string, string | undefined>) {
    try {
      this.setData({
        loading: true,
        errorMessage: ''
      })

      const selectedIds = await readSelectedIngredientIds()
      const recipeId = options.recipeId || options.id || ''
      const stepOrder = getOptionNumber(options, 'step')
      const [selectedIngredients, recipe, profile] = await Promise.all([
        getIngredientsByIds(selectedIds),
        recipeId ? getRecipeById(recipeId) : Promise.resolve(null),
        readUserProfile()
      ])
      const currentStep = recipe && stepOrder > 0
        ? recipe.steps.find((item) => item.order === stepOrder) || null
        : recipe && recipe.steps.length > 0
          ? recipe.steps[0]
          : null

      this.selectedIngredients = selectedIngredients
      this.currentRecipe = recipe
      this.currentStep = currentStep

      const welcomeContent = recipe
        ? `我会结合你正在看的「${recipe.name}」、当前步骤和家里的食材来回答。缺调料、改口味、换厨具都可以直接问我。`
        : '我会结合你已选择的食材、口味偏好、过敏信息和可用厨具，帮你判断现在能做什么。'

      const messages: ChatMessageView[] = [{
        id: messageId('welcome'),
        type: 'welcome',
        role: 'assistant',
        content: welcomeContent,
        timeText: nowText()
      }]

      if (recipe) {
        messages.push({
          id: messageId('recipe'),
          type: 'recipe-card',
          role: 'assistant',
          content: '当前菜谱',
          timeText: nowText(),
          recipe: recipeToCard(recipe)
        })
      }

      this.setData({
        loading: false,
        messages,
        selectedIngredientText: selectedIngredients.length > 0
          ? selectedIngredients.map((item) => item.name).join('、')
          : '未选择食材',
        currentRecipeName: recipe ? recipe.name : '未指定菜谱',
        currentStepText: buildStepText(currentStep),
        allergyOptions: buildChips(ALLERGY_OPTIONS, profile.allergenTags),
        tasteOptions: buildChips(TASTE_OPTIONS, profile.tasteTags),
        toolOptions: buildChips(TOOL_OPTIONS, profile.availableTools)
      })
    } catch (_error) {
      this.setData({
        loading: false,
        errorMessage: 'AI 做菜助手初始化失败，请稍后重试。'
      })
    }
  },

  appendMessage(this: AiChatPageInstance, message: Omit<ChatMessageView, 'id' | 'timeText'>): string {
    const id = messageId(message.type)
    const nextMessage = {
      ...message,
      id,
      timeText: nowText(),
      sections: message.sections || (message.role === 'assistant' ? splitMessageSections(message.content) : undefined)
    }
    this.setData({
      messages: [...this.data.messages, nextMessage],
      scrollTarget: id
    })
    return id
  },

  buildAiMessages(this: AiChatPageInstance, question: string): AiChatMessage[] {
    const selectedIngredients = this.selectedIngredients.map((item) => ({
      id: item.id,
      name: item.name,
      allergenTags: item.allergenTags,
      isSeasoning: item.isSeasoning
    }))
    const recipe = this.currentRecipe
    const context = {
      selectedIngredients,
      currentRecipe: recipe
        ? {
          id: recipe.id,
          name: recipe.name,
          servings: recipe.servings,
          ingredients: recipe.ingredients,
          requiredIngredientIds: recipe.requiredIngredientIds,
          optionalIngredientIds: recipe.optionalIngredientIds,
          seasoningIds: recipe.seasoningIds,
          requiredTools: recipe.requiredTools,
          allergenTags: recipe.allergenTags,
          steps: recipe.steps.map((step) => ({
            order: step.order,
            text: compactText(step.text, 90),
            heat: HEAT_TEXT[step.heat],
            timerSeconds: step.timerSeconds,
            tips: compactText(step.tips, 60)
          }))
        }
        : null,
      currentStep: this.currentStep
        ? {
          order: this.currentStep.order,
          text: compactText(this.currentStep.text, 140),
          heat: HEAT_TEXT[this.currentStep.heat],
          timerSeconds: this.currentStep.timerSeconds,
          tips: compactText(this.currentStep.tips, 90)
        }
        : null,
      allergies: activeLabels(this.data.allergyOptions),
      tastePreferences: activeLabels(this.data.tasteOptions),
      availableTools: activeLabels(this.data.toolOptions),
      recentConversationSummary: this.conversationSummary || '暂无'
    }
    const contextText = compactText(JSON.stringify(context), 1350)
    const recentMessages = this.data.messages
      .filter((item) => item.type === 'user' || item.type === 'assistant')
      .slice(-MAX_RECENT_MESSAGES)
      .map<AiChatMessage>((item) => ({
        role: item.role,
        content: compactText(item.content, 900)
      }))

    return [
      {
        role: 'system',
        content: [
          '你是 AI 做菜助手，只回答家庭烹饪相关问题。',
          '回答必须使用中文，简洁、可执行，优先结合用户当前食材、菜谱、步骤、过敏、口味、厨具和最近对话摘要。',
          '遇到过敏、变质食材、未熟肉蛋海鲜、压力锅和油锅等安全问题时，要保守提醒。',
          '如果用户问替代食材，给出 2-4 个可行替代和用量/口味影响。',
          `上下文 JSON 摘要：${contextText}`
        ].join('\n')
      },
      ...recentMessages,
      {
        role: 'user',
        content: question
      }
    ]
  },

  refreshSummary(this: AiChatPageInstance) {
    const talkMessages = this.data.messages.filter((item) => item.type === 'user' || item.type === 'assistant')
    if (talkMessages.length < SUMMARY_TRIGGER_COUNT) {
      return
    }

    this.conversationSummary = createSummary(talkMessages)
  },

  async sendQuestion(this: AiChatPageInstance, question: string, regenerate = false) {
    const trimmed = question.trim()
    if (!trimmed || this.data.generating) {
      return
    }

    this.lastUserQuestion = trimmed
    const requestSeq = this.requestSeq + 1
    this.requestSeq = requestSeq

    if (!regenerate) {
      this.appendMessage({
        type: 'user',
        role: 'user',
        content: trimmed
      })
    }

    this.setData({
      inputValue: '',
      canSend: false,
      generating: true,
      stopped: false,
      hasAiError: false,
      noAiKey: false,
      scrollTarget: 'generating-anchor'
    })

    const aiMessages = this.buildAiMessages(trimmed)
    let response: Awaited<ReturnType<typeof chatWithCookingAssistant>>
    try {
      response = await chatWithCookingAssistant({ messages: aiMessages })
    } catch (_error) {
      response = {
        ok: false,
        error: 'AI_UNAVAILABLE',
        message: 'AI request failed unexpectedly'
      }
    }

    if (this.requestSeq !== requestSeq || this.data.stopped) {
      this.setData({
        generating: false
      })
      return
    }

    if (!response.ok) {
      const noAiKey = isMissingAiKey(response.error, response.message)
      const feedback = resolveFailureFeedback('aiChatFailed', response.error, response.message)
      this.appendMessage({
        type: 'error',
        role: 'assistant',
        content: getAiErrorContent(response.error, response.message),
        canRegenerate: true
      })
      this.setData({
        generating: false,
        hasAiError: true,
        noAiKey,
        aiErrorTitle: feedback.title,
        aiErrorReason: feedback.reason
      })
      return
    }

    const assistantId = this.appendMessage({
      type: 'assistant',
      role: 'assistant',
      content: response.data.reply,
      favorited: false,
      canRegenerate: true
    })

    if (/替|代|没有|缺/.test(trimmed)) {
      this.appendMessage({
        type: 'substitution',
        role: 'assistant',
        content: '食材替代建议',
        suggestions: response.data.reply
          .split(/\n|。|；/)
          .map((item) => item.replace(/^[-\d.、\s]+/, '').trim())
          .filter((item) => item.length > 0)
          .slice(0, 4)
      })
    }

    this.setData({
      generating: false
    })
    this.refreshSummary()
    void assistantId
  },

  onInput(event: { detail?: { value?: string } }) {
    const value = event.detail && event.detail.value ? event.detail.value : ''
    this.setData({
      inputValue: value,
      canSend: value.trim().length > 0
    })
  },

  onSendTap(this: AiChatPageInstance) {
    this.sendQuestion(this.data.inputValue)
  },

  onQuickQuestionTap(this: AiChatPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const value = getDatasetValue(event, 'value')
    this.sendQuestion(value)
  },

  onToggleQuickQuestions(this: AiChatPageInstance) {
    const showAllQuickQuestions = !this.data.showAllQuickQuestions
    this.setData({
      showAllQuickQuestions,
      visibleQuickQuestions: showAllQuickQuestions ? QUICK_QUESTIONS : QUICK_QUESTIONS.slice(0, 3)
    })
  },

  onKeyboardHeightChange(this: AiChatPageInstance, event: { detail?: { height?: number } }) {
    const lastMessage = this.data.messages[this.data.messages.length - 1]
    this.setData({
      keyboardOpen: Boolean(event.detail && event.detail.height && event.detail.height > 0),
      scrollTarget: this.data.generating ? 'generating-anchor' : lastMessage ? lastMessage.id : ''
    })
  },

  onRetryInitialize(this: AiChatPageInstance) {
    this.initialize(this.loadOptions)
  },

  onStopTap(this: AiChatPageInstance) {
    this.requestSeq += 1
    this.setData({
      generating: false,
      stopped: true
    })
  },

  onRegenerateTap(this: AiChatPageInstance) {
    if (!this.lastUserQuestion) {
      wx.showToast({
        title: '还没有可重新生成的问题',
        icon: 'none'
      })
      return
    }

    this.sendQuestion(this.lastUserQuestion, true)
  },

  onCopyTap(event: { currentTarget?: { dataset?: { value?: string } } }) {
    const value = getDatasetValue(event, 'value')
    if (!value) {
      return
    }

    const clipboard = (wx as unknown as {
      setClipboardData?: (options: { data: string; success?: () => void }) => void
    }).setClipboardData

    if (typeof clipboard === 'function') {
      clipboard({
        data: value,
        success: () => {
          wx.showToast({
            title: '已复制',
            icon: 'success'
          })
        }
      })
      return
    }

    wx.showToast({
      title: '当前环境不支持复制',
      icon: 'none'
    })
  },

  onFavoriteMessageTap(this: AiChatPageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    const id = getDatasetValue(event, 'id')
    const messages = this.data.messages.map((item) => (
      item.id === id
        ? { ...item, favorited: !item.favorited }
        : item
    ))

    this.setData({ messages })
    wx.showToast({
      title: '已更新收藏',
      icon: 'success'
    })
  },

  async onFavoriteRecipeTap(this: AiChatPageInstance) {
    if (!this.currentRecipe) {
      return
    }

    const next = await toggleFavoriteRecipe(this.currentRecipe.id)
    wx.showToast({
      title: next ? '已收藏菜谱' : '已取消收藏',
      icon: 'success'
    })
  },

  onFollowUpTap(this: AiChatPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const value = getDatasetValue(event, 'value')
    const inputValue = value || '继续说说下一步'
    this.setData({
      inputValue,
      canSend: inputValue.trim().length > 0
    })
  },

  async buildLocalFallback(this: AiChatPageInstance) {
    const selectedIds = this.selectedIngredients.map((item) => item.id)

    if (selectedIds.length === 0) {
      wx.navigateTo({
        url: '/pages/ingredients/index'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/recipe-list/index'
    })
  },

  onFallbackTap(this: AiChatPageInstance) {
    this.buildLocalFallback()
  },

  onRecipeCardTap(this: AiChatPageInstance) {
    if (!this.currentRecipe) {
      return
    }

    wx.navigateTo({
      url: `/pages/recipe-detail/index?recipeId=${this.currentRecipe.id}`
    })
  },

  onContextChipTap(this: AiChatPageInstance, event: { currentTarget?: { dataset?: { value?: string; group?: string } } }) {
    const value = event.currentTarget && event.currentTarget.dataset ? event.currentTarget.dataset.value || '' : ''
    const group = event.currentTarget && event.currentTarget.dataset ? event.currentTarget.dataset.group || '' : ''

    if (!value) {
      return
    }

    const toggle = (items: ContextChip[]) => items.map((item) => (
      item.value === value ? { ...item, active: !item.active } : item
    ))

    if (group === 'allergy') {
      this.setData({ allergyOptions: toggle(this.data.allergyOptions) })
    } else if (group === 'taste') {
      this.setData({ tasteOptions: toggle(this.data.tasteOptions) })
    } else if (group === 'tool') {
      this.setData({ toolOptions: toggle(this.data.toolOptions) })
    }
  }
})
