Component({
  properties: {
    buttonText: {
      type: String,
      value: '完成'
    },
    disabled: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    onTap() {
      if (this.data.disabled) {
        return
      }

      this.triggerEvent('actiontap')
    }
  }
})
