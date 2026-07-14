export interface StatusFeedback {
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
    title: '首页加载失败',
    description: '暂时没能准备好首页内容。',
    reason: '可能是网络不稳定，或本地数据读取失败。',
    actionText: '重试',
    secondaryActionText: ''
  },
  ingredientSearchEmpty: {
    title: '没有找到相关食材',
    description: '当前关键词没有匹配到食材。',
    reason: '可能是名称或别名不同，可以换个更短的关键词。',
    actionText: '清除搜索',
    secondaryActionText: ''
  },
  noIngredientsSelected: {
    title: '还没有选择食材',
    description: '先告诉我们家里有什么，才能为你匹配菜谱。',
    reason: '当前食材清单是空的。',
    actionText: '手动选择食材',
    secondaryActionText: ''
  },
  noRecommendations: {
    title: '暂时没有推荐结果',
    description: '当前条件下没有合适的菜谱。',
    reason: '食材较少或筛选条件较严格，可以增加食材或放宽条件。',
    actionText: '手动选择食材',
    secondaryActionText: '查看热门菜谱'
  },
  recipeNotFound: {
    title: '菜谱不存在',
    description: '这份菜谱现在无法打开。',
    reason: '链接可能已失效，或菜谱已经下线。',
    actionText: '返回首页',
    secondaryActionText: '查看热门菜谱'
  },
  noFavorites: {
    title: '还没有收藏',
    description: '收藏喜欢的菜谱后，可以在这里快速找到。',
    reason: '你目前还没有收藏任何菜谱。',
    actionText: '查看热门菜谱',
    secondaryActionText: ''
  },
  noHistory: {
    title: '还没有浏览历史',
    description: '打开过的菜谱会自动记录在这里。',
    reason: '你目前还没有浏览过菜谱详情。',
    actionText: '查看热门菜谱',
    secondaryActionText: ''
  },
  imageRecognitionFailed: {
    title: '图片识别失败',
    description: '这次没有从图片中识别出可用食材。',
    reason: '图片可能不够清晰、上传失败，或 AI 服务暂时不可用。',
    actionText: '重试识别',
    secondaryActionText: '手动选择食材'
  },
  aiRecommendationFailed: {
    title: 'AI 推荐失败',
    description: 'AI 暂时没有返回可用的推荐结果。',
    reason: 'AI 服务可能繁忙，基础推荐仍可正常使用。',
    actionText: '重试 AI 推荐',
    secondaryActionText: '使用基础推荐'
  },
  aiRecipeFailed: {
    title: 'AI 生成菜谱失败',
    description: '这次没有生成一份完整、可用的菜谱。',
    reason: 'AI 服务可能繁忙，或生成结果没有通过完整性校验。',
    actionText: '重新生成',
    secondaryActionText: '使用基础推荐'
  },
  aiChatFailed: {
    title: 'AI 聊天失败',
    description: '这次没有生成回答。',
    reason: 'AI 服务可能繁忙或请求超时。',
    actionText: '重试',
    secondaryActionText: '使用基础推荐'
  },
  cloudUnavailable: {
    title: '云函数不可用',
    description: '当前无法连接需要的云端能力。',
    reason: '云环境可能未初始化、云函数未部署，或服务正在维护。',
    actionText: '重试',
    secondaryActionText: '使用基础推荐'
  },
  aiKeyMissing: {
    title: '没有配置 AI Key',
    description: 'AI 功能暂时不能使用。',
    reason: '服务端还没有配置有效的 AI Key；基础推荐不受影响。',
    actionText: '重试',
    secondaryActionText: '使用基础推荐'
  },
  networkError: {
    title: '网络异常',
    description: '请求没有成功发送或返回。',
    reason: '请检查网络连接，网络恢复后再试。',
    actionText: '重试',
    secondaryActionText: '返回首页'
  }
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
