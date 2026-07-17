export const PANTRY_UNITS = ['个', '块', '克', '斤', '盒', '袋', '瓶', '份'] as const

export type PantryUnit = typeof PANTRY_UNITS[number]

export type PantryItemStatus = 'active' | 'used' | 'expired' | 'deleted'

export interface PantryItem {
  id: string
  ingredientId: string
  name: string
  quantity: number
  unit: PantryUnit
  expireDate?: string
  addedAt: number
  updatedAt: number
  note: string
  status: PantryItemStatus
}

export interface PantryItemInput {
  ingredientId: string
  name?: string
  quantity: number
  unit: PantryUnit
  expireDate?: string
  note?: string
}

export type PantryItemUpdate = Partial<Pick<
  PantryItem,
  'quantity' | 'unit' | 'expireDate' | 'note' | 'status'
>>
