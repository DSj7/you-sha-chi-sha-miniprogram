Component({
  properties: {
    stepNumber: { type: Number, value: 1 },
    totalSteps: { type: Number, value: 1 },
    text: { type: String, value: '' },
    image: { type: String, value: '' },
    heatText: { type: String, value: '' },
    tips: { type: String, value: '' }
  },

  data: {
    imageFailed: false
  },

  observers: {
    image() {
      this.setData({ imageFailed: false })
    }
  },

  methods: {
    onImageError() {
      this.setData({ imageFailed: true })
    }
  }
})
