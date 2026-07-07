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
    selected: {
      type: Boolean,
      value: false
    },
    removable: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    onTap() {
      this.triggerEvent('chiptap', {
        ingredientId: this.data.ingredientId
      })
    }
  }
})
