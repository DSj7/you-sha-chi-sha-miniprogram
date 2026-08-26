import { PANTRY_UNITS, type PantryUnit } from '../../../../models/pantry'
import type { ShoppingListItem, ShoppingListPantryDraft } from '../../../../models/shopping-list'
import {
  clearCompletedShoppingListStoreItems,
  deleteShoppingListStoreItem,
  loadShoppingListStore,
  moveCheckedShoppingStoreItemsToPantry,
  toggleShoppingListStoreItem
} from '../../../../stores/shopping-list.store'

interface ShoppingItemView extends ShoppingListItem {
  quantityText: string
  sourceText: string
}

interface PantryDraftView {
  shoppingItemId: string
  ingredientId: string
  name: string
  quantityText: string
  unitIndex: number
  expireDate: string
}

interface ShoppingListPageData {
  loading: boolean
  submitting: boolean
  errorMessage: string
  activeItems: ShoppingItemView[]
  completedItems: ShoppingItemView[]
  pendingCount: number
  completedCount: number
  showPantryPanel: boolean
  pantryDrafts: PantryDraftView[]
  unitLabels: PantryUnit[]
}

interface ShoppingListPageInstance {
  data: ShoppingListPageData
  setData(data: Partial<ShoppingListPageData>): void
  loadList(): Promise<void>
}

function toView(item: ShoppingListItem): ShoppingItemView {
  return {
    ...item,
    quantityText: item.amountText || `${item.quantity}${item.unit}`,
    sourceText: item.sourceRecipeNames.join('、') || item.sourceRecipeName || '手动添加'
  }
}

function eventId(event: { detail?: { id?: string } }): string {
  return event.detail?.id || ''
}

function datasetIndex(event: { currentTarget?: { dataset?: { index?: number | string } } }): number {
  return Number(event.currentTarget?.dataset?.index ?? -1)
}

Page({
  data: {
    loading: true,
    submitting: false,
    errorMessage: '',
    activeItems: [],
    completedItems: [],
    pendingCount: 0,
    completedCount: 0,
    showPantryPanel: false,
    pantryDrafts: [],
    unitLabels: [...PANTRY_UNITS]
  },

  onLoad(this: ShoppingListPageInstance) {
    this.loadList()
  },

  onShow(this: ShoppingListPageInstance) {
    if (!this.data.loading) this.loadList()
  },

  async loadList(this: ShoppingListPageInstance) {
    this.setData({ loading: true, errorMessage: '' })
    const result = await loadShoppingListStore()
    if (!result.ok) {
      this.setData({ loading: false, errorMessage: result.message })
      return
    }
    const views = result.data.map(toView)
    const activeItems = views.filter((item) => !item.checked)
    const completedItems = views.filter((item) => item.checked)
    this.setData({
      loading: false,
      activeItems,
      completedItems,
      pendingCount: activeItems.length,
      completedCount: completedItems.length,
      errorMessage: ''
    })
  },

  async onToggleItem(this: ShoppingListPageInstance, event: { detail?: { id?: string; checked?: boolean } }) {
    const id = eventId(event)
    if (!id) return
    const result = await toggleShoppingListStoreItem(id, event.detail?.checked === true)
    if (!result.ok) wx.showToast({ title: result.message, icon: 'none' })
    await this.loadList()
  },

  async onDeleteItem(this: ShoppingListPageInstance, event: { detail?: { id?: string } }) {
    const id = eventId(event)
    if (!id) return
    const result = await deleteShoppingListStoreItem(id)
    wx.showToast({ title: result.ok ? '已移除' : result.message, icon: 'none' })
    await this.loadList()
  },

  async onClearCompleted(this: ShoppingListPageInstance) {
    if (this.data.completedCount === 0) return
    const result = await clearCompletedShoppingListStoreItems()
    wx.showToast({ title: result.ok ? '已清理完成项' : result.message, icon: 'none' })
    await this.loadList()
  },

  onOpenPantryPanel(this: ShoppingListPageInstance) {
    if (this.data.completedItems.length === 0) {
      wx.showToast({ title: '请先勾选已购买食材', icon: 'none' })
      return
    }
    this.setData({
      showPantryPanel: true,
      pantryDrafts: this.data.completedItems.map((item) => ({
        shoppingItemId: item.id,
        ingredientId: item.ingredientId,
        name: item.name,
        quantityText: String(item.quantity),
        unitIndex: Math.max(PANTRY_UNITS.indexOf(item.unit), 0),
        expireDate: ''
      }))
    })
  },

  onClosePantryPanel(this: ShoppingListPageInstance) {
    if (!this.data.submitting) this.setData({ showPantryPanel: false })
  },

  onDraftQuantityInput(this: ShoppingListPageInstance, event: { currentTarget?: { dataset?: { index?: number | string } }; detail?: { value?: string } }) {
    const index = datasetIndex(event)
    if (index < 0) return
    this.setData({ [`pantryDrafts[${index}].quantityText`]: event.detail?.value || '' } as unknown as Partial<ShoppingListPageData>)
  },

  onDraftUnitChange(this: ShoppingListPageInstance, event: { currentTarget?: { dataset?: { index?: number | string } }; detail?: { value?: string | number } }) {
    const index = datasetIndex(event)
    if (index < 0) return
    this.setData({ [`pantryDrafts[${index}].unitIndex`]: Number(event.detail?.value || 0) } as unknown as Partial<ShoppingListPageData>)
  },

  onDraftDateChange(this: ShoppingListPageInstance, event: { currentTarget?: { dataset?: { index?: number | string } }; detail?: { value?: string } }) {
    const index = datasetIndex(event)
    if (index < 0) return
    this.setData({ [`pantryDrafts[${index}].expireDate`]: event.detail?.value || '' } as unknown as Partial<ShoppingListPageData>)
  },

  async onSubmitToPantry(this: ShoppingListPageInstance) {
    if (this.data.submitting) return
    const drafts: ShoppingListPantryDraft[] = this.data.pantryDrafts.map((draft) => ({
      shoppingItemId: draft.shoppingItemId,
      quantity: Number(draft.quantityText),
      unit: this.data.unitLabels[draft.unitIndex] || '份',
      expireDate: draft.expireDate || undefined
    }))
    this.setData({ submitting: true })
    const result = await moveCheckedShoppingStoreItemsToPantry(drafts)
    this.setData({ submitting: false })
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    this.setData({ showPantryPanel: false })
    wx.showToast({ title: `已将 ${result.data.pantryItems.length} 样加入冰箱`, icon: 'success' })
    await this.loadList()
  },

  goToRecipes() {
    wx.switchTab({ url: '/pages/ranking/index' })
  },

  onRetry(this: ShoppingListPageInstance) {
    this.loadList()
  },

  noop() {
    // Used to stop the overlay tap from closing while editing the sheet.
  }
})
