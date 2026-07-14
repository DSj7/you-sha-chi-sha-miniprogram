Component({
  properties: {
    title: {
      type: String,
      value: '暂无内容'
    },
    description: {
      type: String,
      value: ''
    },
    reason: {
      type: String,
      value: ''
    },
    actionText: {
      type: String,
      value: ''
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
