import {
  isStatusFeedbackKey,
  STATUS_FEEDBACK,
  type StatusFeedback
} from '../../utils/status-feedback'

const DEFAULT_FEEDBACK: StatusFeedback = {
  eyebrow: 'A BRIEF PAUSE',
  title: '这一页暂时没有准备好',
  description: '稍后再试，我们会从这里继续。',
  reason: '',
  actionText: '重新尝试',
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
