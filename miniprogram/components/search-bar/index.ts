function getEventValue(event: { detail?: { value?: string } }): string {
  return event.detail && typeof event.detail.value === 'string'
    ? event.detail.value
    : ''
}

Component({
  properties: {
    value: {
      type: String,
      value: ''
    },
    placeholder: {
      type: String,
      value: '搜索食材或菜谱'
    },
    buttonText: {
      type: String,
      value: '搜索'
    },
    showButton: {
      type: Boolean,
      value: true
    }
  },

  methods: {
    onInput(event: { detail?: { value?: string } }) {
      this.triggerEvent('inputchange', {
        value: getEventValue(event)
      })
    },

    onConfirm(event: { detail?: { value?: string } }) {
      this.triggerEvent('search', {
        value: getEventValue(event)
      })
    },

    onSearchTap() {
      this.triggerEvent('search', {
        value: this.data.value
      })
    }
  }
})
