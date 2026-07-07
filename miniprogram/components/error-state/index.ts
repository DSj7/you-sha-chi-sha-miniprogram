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
    actionText: {
      type: String,
      value: '重试'
    }
  },

  methods: {
    onActionTap() {
      this.triggerEvent('actiontap')
    }
  }
})
