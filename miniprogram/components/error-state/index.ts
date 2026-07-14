Component({
  properties: {
    title: {
      type: String,
      value: '出错了'
    },
    description: {
      type: String,
      value: '请稍后再试'
    },
    reason: {
      type: String,
      value: ''
    },
    actionText: {
      type: String,
      value: '重试'
    },
    secondaryActionText: {
      type: String,
      value: ''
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
