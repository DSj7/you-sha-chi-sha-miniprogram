Component({
  properties: {
    item: { type: Object, value: null }
  },
  methods: {
    onToggle() {
      const item = this.data.item as { id?: string; selected?: boolean } | null
      if (!item?.id) return
      this.triggerEvent('selectionchange', {
        ingredientId: item.id,
        selected: !item.selected
      })
    },
    onUseOriginal() {
      const item = this.data.item as { id?: string } | null
      if (!item?.id) return
      this.triggerEvent('alternativechange', { ingredientId: item.id, alternativeIndex: -1 })
    },
    onUseAlternative(event: { currentTarget?: { dataset?: { index?: number | string } } }) {
      const item = this.data.item as { id?: string } | null
      if (!item?.id) return
      this.triggerEvent('alternativechange', {
        ingredientId: item.id,
        alternativeIndex: Number(event.currentTarget?.dataset?.index ?? -1)
      })
    }
  }
})
