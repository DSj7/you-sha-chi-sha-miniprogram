import {
  isStatusFeedbackKey,
  STATUS_FEEDBACK,
  type StatusFeedback
} from '../../utils/status-feedback'

const DEFAULT_FEEDBACK: StatusFeedback = {
  eyebrow: 'A QUIET MOMENT',
  title: '暂时还没有内容',
  description: '稍后再来看看，新的灵感正在准备。',
  reason: '',
  actionText: '返回首页',
  secondaryActionText: ''
}

Component({
  properties: {
    preset: { type: String, value: '' },
    eyebrow: { type: String, value: '' },
    title: { type: String, value: '' },
    description: { type: String, value: '' },
    reason: { type: String, value: '' },
    actionText: { type: String, value: '' },
    secondaryActionText: { type: String, value: '' }
  },

  data: {
    presetFeedback: DEFAULT_FEEDBACK
  },

  observers: {
    preset(value: string) {
      this.setData({
        presetFeedback: isStatusFeedbackKey(value) ? STATUS_FEEDBACK[value] : DEFAULT_FEEDBACK
      })
    }
  },

  methods: {
    onActionTap() {
      this.triggerEvent('actiontap')
    },
    onSecondaryActionTap() {
      this.triggerEvent('secondaryactiontap')
    }
  }
})
