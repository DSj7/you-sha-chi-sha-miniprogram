import type { PantryItem } from '../models/pantry'

export type ExpiryLevel = 'none' | 'expired' | 'today' | 'tomorrow' | 'three-days' | 'future'

export interface ExpiryInfo {
  level: ExpiryLevel
  daysUntilExpiry?: number
  label: string
  reminder: string
  priority: number
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 24 * 60 * 60 * 1000

export function normalizeExpireDate(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }

  const trimmed = value.trim()
  const match = DATE_PATTERN.exec(trimmed)
  if (!match) {
    return undefined
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))

  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    return undefined
  }

  return trimmed
}

function calendarDayValue(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
}

function expiryDayValue(expireDate: string): number | undefined {
  const normalized = normalizeExpireDate(expireDate)
  if (!normalized) {
    return undefined
  }

  const [year, month, day] = normalized.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

export function daysUntilExpiry(expireDate?: string, now = new Date()): number | undefined {
  if (!expireDate) {
    return undefined
  }

  const expiryDay = expiryDayValue(expireDate)
  if (expiryDay === undefined) {
    return undefined
  }

  return Math.round((expiryDay - calendarDayValue(now)) / DAY_MS)
}

export function getExpiryInfo(expireDate?: string, now = new Date()): ExpiryInfo {
  const days = daysUntilExpiry(expireDate, now)

  if (days === undefined) {
    return { level: 'none', label: '未设置保质期', reminder: '', priority: 0 }
  }

  if (days < 0) {
    return {
      level: 'expired',
      daysUntilExpiry: days,
      label: '已过期',
      reminder: '建议确认状态后再决定是否使用',
      priority: 4
    }
  }

  if (days === 0) {
    return {
      level: 'today',
      daysUntilExpiry: 0,
      label: '今天到期',
      reminder: '今天优先安排',
      priority: 5
    }
  }

  if (days === 1) {
    return {
      level: 'tomorrow',
      daysUntilExpiry: 1,
      label: '明天到期',
      reminder: '建议尽快使用',
      priority: 3
    }
  }

  if (days <= 3) {
    return {
      level: 'three-days',
      daysUntilExpiry: days,
      label: `${days} 天后到期`,
      reminder: '可优先加入这几天的菜单',
      priority: 2
    }
  }

  return {
    level: 'future',
    daysUntilExpiry: days,
    label: `${days} 天后到期`,
    reminder: '',
    priority: 1
  }
}

export function isExpiringSoon(item: PantryItem, now = new Date()): boolean {
  const level = getExpiryInfo(item.expireDate, now).level
  return item.status !== 'used'
    && item.status !== 'deleted'
    && (level === 'today' || level === 'tomorrow' || level === 'three-days')
}

export function getExpiryRecommendationBonus(item: PantryItem, now = new Date()): number {
  if (item.status === 'used' || item.status === 'deleted' || item.status === 'expired') {
    return 0
  }

  const level = getExpiryInfo(item.expireDate, now).level
  if (level === 'today') return 4
  if (level === 'tomorrow') return 3
  if (level === 'three-days') return 2
  return 0
}

export function sortByExpiryPriority<T extends { expireDate?: string }>(items: T[], now = new Date()): T[] {
  return [...items].sort((a, b) => {
    const aInfo = getExpiryInfo(a.expireDate, now)
    const bInfo = getExpiryInfo(b.expireDate, now)
    const priorityGap = bInfo.priority - aInfo.priority
    if (priorityGap !== 0) {
      return priorityGap
    }

    return (aInfo.daysUntilExpiry ?? Number.MAX_SAFE_INTEGER)
      - (bInfo.daysUntilExpiry ?? Number.MAX_SAFE_INTEGER)
  })
}
