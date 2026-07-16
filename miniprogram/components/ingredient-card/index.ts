Component({
  properties: {
    ingredientId: {
      type: String,
      value: ''
    },
    name: {
      type: String,
      value: ''
    },
    icon: {
      type: String,
      value: ''
    },
    image: {
      type: String,
      value: ''
    },
    selected: {
      type: Boolean,
      value: false
    }
  },

  data: {
    imageLoaded: false,
    imageFailed: false
  },

  observers: {
    image() {
      this.setData({
        imageLoaded: false,
        imageFailed: false
      })
    }
  },

  methods: {
    onImageLoad() {
      this.setData({ imageLoaded: true })
    },

    onImageError() {
      this.setData({ imageFailed: true })
    },

    onTap() {
      this.triggerEvent('cardtap', {
        ingredientId: this.data.ingredientId
      })
    }
  }
})
