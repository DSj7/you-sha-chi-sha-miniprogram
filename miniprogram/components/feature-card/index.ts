Component({
  properties: {
    action: {
      type: String,
      value: ''
    },
    title: {
      type: String,
      value: ''
    },
    description: {
      type: String,
      value: ''
    },
    visual: {
      type: String,
      value: ''
    },
    variant: {
      type: String,
      value: 'warm'
    },
    showArrow: {
      type: Boolean,
      value: false
    },
    compact: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    onTap() {
      this.triggerEvent('featuretap', {
        action: this.data.action
      })
    }
  }
})
