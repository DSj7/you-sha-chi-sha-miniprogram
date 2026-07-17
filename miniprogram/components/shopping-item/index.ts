Component({
  properties: {
    itemId: { type: String, value: '' },
    name: { type: String, value: '' },
    quantityText: { type: String, value: '' },
    sourceText: { type: String, value: '' },
    note: { type: String, value: '' },
    checked: { type: Boolean, value: false }
  },
  methods: {
    onToggle() {
      this.triggerEvent('toggle', {
        id: this.data.itemId,
        checked: !this.data.checked
      })
    },
    onDelete() {
      this.triggerEvent('delete', { id: this.data.itemId })
    }
  }
})
