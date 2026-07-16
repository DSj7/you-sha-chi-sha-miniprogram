export interface StatusFeedback {
  eyebrow: string
  title: string
  description: string
  reason: string
  actionText: string
  secondaryActionText: string
}

export type StatusFeedbackKey =
  | 'homeLoadFailed'
  | 'ingredientSearchEmpty'
  | 'noIngredientsSelected'
  | 'noRecommendations'
  | 'recipeNotFound'
  | 'noFavorites'
  | 'noHistory'
  | 'imageRecognitionFailed'
  | 'aiRecommendationFailed'
  | 'aiRecipeFailed'
  | 'aiChatFailed'
  | 'cloudUnavailable'
  | 'aiKeyMissing'
  | 'networkError'

export const STATUS_FEEDBACK: Record<StatusFeedbackKey, StatusFeedback> = {
  homeLoadFailed: {
    eyebrow: 'TODAY’S MENU',
    title: '今日灵感暂未呈现',
    description: '首页内容还在准备中，稍后回来依然会为你保留今日精选。',
    reason: '连接可能有些不稳定。',
    actionText: '重新尝试',
    secondaryActionText: '查看主厨推荐'
  },
  ingredientSearchEmpty: {
    eyebrow: 'INGREDIENT SEARCH',
    title: '没有找到这味食材',
    description: '换一个更简短的名称，或从食材清单中慢慢挑选。',
    reason: '',
    actionText: '清除搜索',
    secondaryActionText: '手动选择食材'
  },
  noIngredientsSelected: {
    eyebrow: 'YOUR PANTRY',
    title: '先选择几样食材',
    description: '告诉我手边有什么，我来为你搭配更合适的菜单。',
    reason: '',
    actionText: '手动选择食材',
    secondaryActionText: '查看主厨推荐'
  },
  noRecommendations: {
    eyebrow: 'CHEF’S SELECTION',
    title: '暂时还没有灵感',
    description: '可以调整食材或放宽偏好，我们再为你搭配一次。',
    reason: '',
    actionText: '手动选择食材',
    secondaryActionText: '查看主厨推荐'
  },
  recipeNotFound: {
    eyebrow: 'RECIPE',
    title: '这份菜单暂时不在餐桌上',
    description: '菜谱暂时无法打开，请稍后再试。',
    reason: '链接可能已更新，或这份菜单正在调整。',
    actionText: '返回首页',
    secondaryActionText: '查看主厨推荐'
  },
  noFavorites: {
    eyebrow: 'SAVED MENUS',
    title: '这里还没有收藏的菜单',
    description: '遇到喜欢的料理时轻点收藏，就能在这里再次找到。',
    reason: '',
    actionText: '查看主厨推荐',
    secondaryActionText: '返回首页'
  },
  noHistory: {
    eyebrow: 'RECENTLY VIEWED',
    title: '还没有浏览过菜单',
    description: '看过的料理会安静地留在这里，方便你再次回味。',
    reason: '',
    actionText: '查看主厨推荐',
    secondaryActionText: '返回首页'
  },
  imageRecognitionFailed: {
    eyebrow: 'INGREDIENT SCAN',
    title: '没有识别到明确食材',
    description: '识别过程遇到问题，可以重新尝试或手动选择。',
    reason: '清晰、光线充足且无遮挡的照片更容易识别。',
    actionText: '重新尝试',
    secondaryActionText: '手动选择食材'
  },
  aiRecommendationFailed: {
    eyebrow: 'AI CHEF',
    title: 'AI 暂时没有回应',
    description: '已为你保留基础推荐，仍然可以继续挑选菜单。',
    reason: '私人主厨可能正在忙碌。',
    actionText: '重新尝试',
    secondaryActionText: '使用基础推荐'
  },
  aiRecipeFailed: {
    eyebrow: 'CUSTOM RECIPE',
    title: '这份定制菜单还未完成',
    description: 'AI 暂时没有回应，你的食材与偏好已经保留。',
    reason: '稍后可以从原来的选择继续生成。',
    actionText: '重新尝试',
    secondaryActionText: '使用基础推荐'
  },
  aiChatFailed: {
    eyebrow: 'CHEF’S NOTE',
    title: '主厨暂时没有回应',
    description: '这次对话没有送达，你可以重新发送或先浏览精选菜单。',
    reason: '已为你保留当前对话。',
    actionText: '重新尝试',
    secondaryActionText: '查看主厨推荐'
  },
  cloudUnavailable: {
    eyebrow: 'ONLINE SERVICE',
    title: '在线服务正在稍作休息',
    description: '云端能力暂时不可用，本地菜单仍可正常浏览。',
    reason: '服务恢复后即可继续使用智能功能。',
    actionText: '重新尝试',
    secondaryActionText: '使用基础推荐'
  },
  aiKeyMissing: {
    eyebrow: 'AI CHEF',
    title: '私人主厨尚未就绪',
    description: '智能服务暂未完成配置，基础推荐仍可正常使用。',
    reason: '配置完成后即可继续使用 AI 功能。',
    actionText: '重新尝试',
    secondaryActionText: '使用基础推荐'
  },
  networkError: {
    eyebrow: 'CONNECTION',
    title: '连接暂时走远了',
    description: '网络恢复后，可以从刚才的位置继续。',
    reason: '请检查网络连接。',
    actionText: '重新尝试',
    secondaryActionText: '返回首页'
  }
}

export function isStatusFeedbackKey(value: string): value is StatusFeedbackKey {
  return Object.prototype.hasOwnProperty.call(STATUS_FEEDBACK, value)
}

function errorText(code = '', message = ''): string {
  return `${code} ${message}`.toLowerCase()
}

export function resolveFailureFeedback(
  fallback: StatusFeedbackKey,
  code = '',
  message = ''
): StatusFeedback {
  const text = errorText(code, message)

  if (code === 'AI_KEY_MISSING' || /key.*(?:missing|not configured|未配置|缺少)/i.test(text)) {
    return STATUS_FEEDBACK.aiKeyMissing
  }

  if (code === 'NETWORK_ERROR' || /network|request:fail|socket|dns|网络|断网/i.test(text)) {
    return STATUS_FEEDBACK.networkError
  }

  if (
    code === 'CLOUD_UNAVAILABLE'
    || /cloud|云函数|云环境|not initialized|function not found/i.test(text)
  ) {
    return STATUS_FEEDBACK.cloudUnavailable
  }

  return STATUS_FEEDBACK[fallback]
}
