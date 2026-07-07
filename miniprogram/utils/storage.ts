export function getStorageValue<T>(key: string, fallback: T): T {
  try {
    const value = wx.getStorageSync(key) as T | ''
    return value === '' ? fallback : value
  } catch (_error) {
    return fallback
  }
}

export function setStorageValue<T>(key: string, value: T): void {
  try {
    wx.setStorageSync(key, value)
  } catch (_error) {
    // Keep callers simple in the base version; failed writes are non-fatal.
  }
}
