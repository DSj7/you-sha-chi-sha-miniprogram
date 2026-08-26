import { shouldResetIngredientImageState } from '../../utils/recipe-image'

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
    image(nextImage: string, previousImage: string) {
      // renderByState 会重建 displayIngredients；相同 src 的卡片不能因此丢失 load 状态。
      if (shouldResetIngredientImageState(nextImage, previousImage)) {
        this.setData({
          imageLoaded: false,
          imageFailed: false
        })
      }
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
