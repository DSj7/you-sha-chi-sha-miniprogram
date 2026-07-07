const DEFAULT_RECIPE_COVER = '/assets/images/recipe-placeholder.png'

Component({
  properties: {
    recipeId: {
      type: String,
      value: ''
    },
    name: {
      type: String,
      value: ''
    },
    description: {
      type: String,
      value: ''
    },
    coverImage: {
      type: String,
      value: DEFAULT_RECIPE_COVER
    },
    rankText: {
      type: String,
      value: ''
    },
    matchRateText: {
      type: String,
      value: ''
    },
    ownedCountText: {
      type: String,
      value: ''
    },
    missingRequiredText: {
      type: String,
      value: ''
    },
    missingSeasoningText: {
      type: String,
      value: ''
    },
    timeText: {
      type: String,
      value: ''
    },
    difficultyText: {
      type: String,
      value: ''
    },
    scoreText: {
      type: String,
      value: ''
    },
    cookedText: {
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
    showAction: {
      type: Boolean,
      value: false
    },
    compact: {
      type: Boolean,
      value: false
    },
    tile: {
      type: Boolean,
      value: false
    }
  },

  data: {
    currentCover: DEFAULT_RECIPE_COVER
  },

  observers: {
    coverImage(this: any, value: string) {
      this.setData({
        currentCover: value || DEFAULT_RECIPE_COVER
      })
    }
  },

  lifetimes: {
    attached(this: any) {
      this.setData({
        currentCover: this.data.coverImage || DEFAULT_RECIPE_COVER
      })
    }
  },

  methods: {
    onImageError(this: any) {
      if (this.data.currentCover === DEFAULT_RECIPE_COVER) {
        return
      }

      this.setData({
        currentCover: DEFAULT_RECIPE_COVER
      })
    },

    onCardTap(this: any) {
      this.triggerEvent('taprecipe', {
        recipeId: this.data.recipeId
      })
    },

    onActionTap(this: any) {
      this.triggerEvent('actiontap', {
        recipeId: this.data.recipeId
      })
    }
  }
})
