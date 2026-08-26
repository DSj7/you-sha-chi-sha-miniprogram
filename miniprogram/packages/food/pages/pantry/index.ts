import type { IngredientCategoryId } from '../../../../models/ingredient'
import { PANTRY_UNITS, type PantryItem, type PantryUnit } from '../../../../models/pantry'
import { ingredientCategories, mockIngredients } from '../../../../mock/ingredients'
import {
  addPantryStoreItem,
  deletePantryStoreItem,
  loadPantryStore,
  markPantryStoreItemUsed,
  updatePantryStoreItem
} from '../../../../stores/pantry.store'
import { getExpiryInfo, sortByExpiryPriority, type ExpiryLevel } from '../../../../utils/expiry'

type SortMode = 'expiry' | 'category' | 'added'
type ExpiryFilter = 'all' | 'today' | 'tomorrow' | 'three-days'
type PantryEmptyState = 'none' | 'inventory' | 'search' | 'today' | 'tomorrow' | 'three-days' | 'category'

interface PantryItemView {
  id: string
  ingredientId: string
  name: string
  icon: string
  quantityText: string
  expireDateText: string
  expiryLabel: string
  expiryReminder: string
  expiryClass: string
  categoryName: string
  note: string
  addedText: string
}

interface FilterOption<T extends string> {
  value: T
  label: string
  active: boolean
}

interface PantryPageData {
  loading: boolean
  saving: boolean
  errorMessage: string
  empty: boolean
  emptyState: PantryEmptyState
  count: number
  query: string
  items: PantryItemView[]
  sortMode: SortMode
  sortOptions: Array<FilterOption<SortMode>>
  expiryFilter: ExpiryFilter
  expiryFilters: Array<FilterOption<ExpiryFilter>>
  todayCount: number
  tomorrowCount: number
  threeDayCount: number
  expiredCount: number
  formVisible: boolean
  editingId: string
  formTitle: string
  ingredientNames: string[]
  ingredientIndex: number
  unitNames: PantryUnit[]
  unitIndex: number
  formQuantity: string
  formExpireDate: string
  formNote: string
}

interface PantryPageInstance {
  data: PantryPageData
  rawItems: PantryItem[]
  setData(data: Partial<PantryPageData>): void
  loadPantry(): Promise<void>
  renderItems(): void
  closeForm(): void
}

const ingredientById = new Map(mockIngredients.map((ingredient) => [ingredient.id, ingredient]))
const categoryNameById = new Map(ingredientCategories.map((category) => [category.id, category.name]))

const SORT_OPTIONS: Array<Omit<FilterOption<SortMode>, 'active'>> = [
  { value: 'expiry', label: '快过期' },
  { value: 'category', label: '分类' },
  { value: 'added', label: '添加时间' }
]

const EXPIRY_FILTERS: Array<Omit<FilterOption<ExpiryFilter>, 'active'>> = [
  { value: 'all', label: '全部' },
  { value: 'today', label: '今天到期' },
  { value: 'tomorrow', label: '明天到期' },
  { value: 'three-days', label: '3 天内' }
]

function activeOptions<T extends string>(
  options: Array<Omit<FilterOption<T>, 'active'>>,
  value: T
): Array<FilterOption<T>> {
  return options.map((option) => ({ ...option, active: option.value === value }))
}

function eventValue(event: { detail?: { value?: string | number } }): string {
  const value = event.detail?.value
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function datasetValue(
  event: { currentTarget?: { dataset?: Record<string, string | undefined> } },
  key: string
): string {
  return event.currentTarget?.dataset?.[key] || ''
}

function dateText(timestamp: number): string {
  const date = new Date(timestamp)
  return `${date.getMonth() + 1}月${date.getDate()}日添加`
}

function expiryClass(level: ExpiryLevel): string {
  if (level === 'expired') return 'expiry-expired'
  if (level === 'today') return 'expiry-today'
  if (level === 'tomorrow') return 'expiry-tomorrow'
  if (level === 'three-days') return 'expiry-soon'
  return 'expiry-calm'
}

function toItemView(item: PantryItem): PantryItemView {
  const ingredient = ingredientById.get(item.ingredientId)
  const expiry = getExpiryInfo(item.expireDate)
  return {
    id: item.id,
    ingredientId: item.ingredientId,
    name: item.name,
    icon: ingredient?.icon || '·',
    quantityText: `${item.quantity} ${item.unit}`,
    expireDateText: item.expireDate || '',
    expiryLabel: expiry.label,
    expiryReminder: expiry.reminder,
    expiryClass: expiryClass(expiry.level),
    categoryName: categoryNameById.get(ingredient?.categoryId || 'common') || '其他',
    note: item.note,
    addedText: dateText(item.addedAt)
  }
}

function matchesExpiryFilter(item: PantryItem, filter: ExpiryFilter): boolean {
  if (filter === 'all') return true
  const info = getExpiryInfo(item.expireDate)
  if (filter === 'three-days') {
    const days = info.daysUntilExpiry
    return typeof days === 'number' && days >= 0 && days <= 3
  }
  return info.level === filter
}

Page({
  rawItems: [] as PantryItem[],

  data: {
    loading: true,
    saving: false,
    errorMessage: '',
    empty: false,
    emptyState: 'none' as PantryEmptyState,
    count: 0,
    query: '',
    items: [],
    sortMode: 'expiry' as SortMode,
    sortOptions: activeOptions(SORT_OPTIONS, 'expiry'),
    expiryFilter: 'all' as ExpiryFilter,
    expiryFilters: activeOptions(EXPIRY_FILTERS, 'all'),
    todayCount: 0,
    tomorrowCount: 0,
    threeDayCount: 0,
    expiredCount: 0,
    formVisible: false,
    editingId: '',
    formTitle: '添加食材',
    ingredientNames: mockIngredients.map((ingredient) => ingredient.name),
    ingredientIndex: 0,
    unitNames: [...PANTRY_UNITS],
    unitIndex: 0,
    formQuantity: '1',
    formExpireDate: '',
    formNote: ''
  },

  onLoad(this: PantryPageInstance) {
    this.loadPantry()
  },

  onShow(this: PantryPageInstance) {
    if (!this.data.loading) this.loadPantry()
  },

  async loadPantry(this: PantryPageInstance) {
    this.setData({ loading: true, errorMessage: '' })
    const result = await loadPantryStore()
    if (!result.ok) {
      this.rawItems = []
      this.setData({
        loading: false,
        errorMessage: result.message,
        empty: false,
        emptyState: 'none',
        count: 0,
        items: []
      })
      return
    }

    this.rawItems = result.data
    this.setData({ loading: false, errorMessage: '', count: result.data.length })
    this.renderItems()
  },

  renderItems(this: PantryPageInstance) {
    const query = this.data.query.trim().toLowerCase()
    const visible = this.rawItems
      .filter((item) => matchesExpiryFilter(item, this.data.expiryFilter))
      .filter((item) => !query || `${item.name} ${item.note}`.toLowerCase().includes(query))
    let sorted = [...visible]

    if (this.data.sortMode === 'expiry') {
      sorted = sortByExpiryPriority(sorted)
    } else if (this.data.sortMode === 'category') {
      sorted.sort((a, b) => {
        const aCategory = ingredientById.get(a.ingredientId)?.categoryId || 'common'
        const bCategory = ingredientById.get(b.ingredientId)?.categoryId || 'common'
        return aCategory.localeCompare(bCategory) || b.updatedAt - a.updatedAt
      })
    } else {
      sorted.sort((a, b) => b.addedAt - a.addedAt)
    }

    const levels = this.rawItems.map((item) => getExpiryInfo(item.expireDate))
    const hasInventory = this.rawItems.length > 0
    const emptyState: PantryEmptyState = !hasInventory
      ? 'inventory'
      : sorted.length > 0
        ? 'none'
        : query
          ? 'search'
          : this.data.expiryFilter === 'all'
            ? 'category'
            : this.data.expiryFilter

    this.setData({
      items: sorted.map(toItemView),
      empty: !hasInventory,
      emptyState,
      count: this.rawItems.length,
      todayCount: levels.filter((info) => info.level === 'today').length,
      tomorrowCount: levels.filter((info) => info.level === 'tomorrow').length,
      threeDayCount: levels.filter((info) => {
        const days = info.daysUntilExpiry
        return typeof days === 'number' && days >= 0 && days <= 3
      }).length,
      expiredCount: levels.filter((info) => info.level === 'expired').length
    })
  },

  onSearchInput(this: PantryPageInstance, event: { detail?: { value?: string } }) {
    this.setData({ query: eventValue(event) })
    this.renderItems()
  },

  onClearSearch(this: PantryPageInstance) {
    this.setData({ query: '' })
    this.renderItems()
  },

  onSortTap(this: PantryPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const value = datasetValue(event, 'value') as SortMode
    if (!SORT_OPTIONS.some((option) => option.value === value)) return
    this.setData({ sortMode: value, sortOptions: activeOptions(SORT_OPTIONS, value) })
    this.renderItems()
  },

  onExpiryFilterTap(this: PantryPageInstance, event: { currentTarget?: { dataset?: { value?: string } } }) {
    const value = datasetValue(event, 'value') as ExpiryFilter
    if (!EXPIRY_FILTERS.some((option) => option.value === value)) return
    this.setData({ expiryFilter: value, expiryFilters: activeOptions(EXPIRY_FILTERS, value) })
    this.renderItems()
  },

  onClearExpiryFilter(this: PantryPageInstance) {
    this.setData({
      expiryFilter: 'all',
      expiryFilters: activeOptions(EXPIRY_FILTERS, 'all')
    })
    this.renderItems()
  },

  openAddForm(this: PantryPageInstance) {
    this.setData({
      formVisible: true,
      editingId: '',
      formTitle: '添加食材',
      ingredientIndex: 0,
      unitIndex: 0,
      formQuantity: '1',
      formExpireDate: '',
      formNote: ''
    })
  },

  onEditTap(this: PantryPageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    const id = datasetValue(event, 'id')
    const item = this.rawItems.find((entry) => entry.id === id)
    if (!item) return
    const ingredientIndex = Math.max(0, mockIngredients.findIndex((entry) => entry.id === item.ingredientId))
    const unitIndex = Math.max(0, PANTRY_UNITS.indexOf(item.unit))
    this.setData({
      formVisible: true,
      editingId: item.id,
      formTitle: '编辑库存',
      ingredientIndex,
      unitIndex,
      formQuantity: String(item.quantity),
      formExpireDate: item.expireDate || '',
      formNote: item.note
    })
  },

  closeForm(this: PantryPageInstance) {
    if (!this.data.saving) this.setData({ formVisible: false })
  },

  onIngredientChange(this: PantryPageInstance, event: { detail?: { value?: number } }) {
    if (!this.data.editingId) this.setData({ ingredientIndex: Number(eventValue(event)) || 0 })
  },

  onUnitChange(this: PantryPageInstance, event: { detail?: { value?: number } }) {
    this.setData({ unitIndex: Number(eventValue(event)) || 0 })
  },

  onQuantityInput(this: PantryPageInstance, event: { detail?: { value?: string } }) {
    this.setData({ formQuantity: eventValue(event) })
  },

  onExpireDateChange(this: PantryPageInstance, event: { detail?: { value?: string } }) {
    this.setData({ formExpireDate: eventValue(event) })
  },

  clearExpireDate(this: PantryPageInstance) {
    this.setData({ formExpireDate: '' })
  },

  onNoteInput(this: PantryPageInstance, event: { detail?: { value?: string } }) {
    this.setData({ formNote: eventValue(event) })
  },

  async onSaveItem(this: PantryPageInstance) {
    const quantity = Number(this.data.formQuantity)
    if (!Number.isFinite(quantity) || quantity <= 0) {
      wx.showToast({ title: '请输入大于 0 的数量', icon: 'none' })
      return
    }

    this.setData({ saving: true })
    const unit = this.data.unitNames[this.data.unitIndex] || '份'
    const result = this.data.editingId
      ? await updatePantryStoreItem(this.data.editingId, {
        quantity,
        unit,
        expireDate: this.data.formExpireDate,
        note: this.data.formNote
      })
      : await addPantryStoreItem({
        ingredientId: mockIngredients[this.data.ingredientIndex].id,
        quantity,
        unit,
        expireDate: this.data.formExpireDate,
        note: this.data.formNote
      })

    this.setData({ saving: false })
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }

    this.setData({ formVisible: false })
    wx.showToast({ title: this.data.editingId ? '库存已更新' : '已放入冰箱', icon: 'success' })
    await this.loadPantry()
  },

  async onMarkUsed(this: PantryPageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    const result = await markPantryStoreItemUsed(datasetValue(event, 'id'))
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: 'none' })
      return
    }
    wx.showToast({ title: '已标记用完', icon: 'success' })
    await this.loadPantry()
  },

  onDeleteTap(this: PantryPageInstance, event: { currentTarget?: { dataset?: { id?: string } } }) {
    const id = datasetValue(event, 'id')
    const modal = (wx as unknown as {
      showModal?: (options: {
        title: string
        content: string
        confirmText: string
        confirmColor: string
        success(result: { confirm: boolean }): void
      }) => void
    }).showModal

    const remove = async () => {
      const result = await deletePantryStoreItem(id)
      if (!result.ok) {
        wx.showToast({ title: result.message, icon: 'none' })
        return
      }
      wx.showToast({ title: '已移出冰箱', icon: 'success' })
      await this.loadPantry()
    }

    if (typeof modal !== 'function') {
      remove()
      return
    }

    modal({
      title: '移出这份食材？',
      content: '删除后不会再参与菜单推荐。',
      confirmText: '确认移出',
      confirmColor: '#8C6A43',
      success: (result) => {
        if (result.confirm) remove()
      }
    })
  },

  onRetry(this: PantryPageInstance) {
    this.loadPantry()
  },

  goToIngredients() {
    wx.navigateTo({ url: '/packages/food/pages/ingredients/index' })
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },

  noop() {
    // Keep the modal sheet from passing touch events to the page beneath it.
  }
})
