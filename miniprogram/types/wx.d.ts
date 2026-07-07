interface AppOptions<TData = Record<string, unknown>> {
  globalData?: TData
  onLaunch?: (this: { globalData: TData }) => void
}

declare function App<TData = Record<string, unknown>>(options: AppOptions<TData>): void

interface MiniProgramComponentThis {
  data: Record<string, any>
  setData(data: Record<string, any>): void
  triggerEvent(name: string, detail?: Record<string, any>): void
}

declare function Page<T extends Record<string, any>>(options: T & ThisType<any>): void

declare function Component<T extends Record<string, any>>(options: T & ThisType<MiniProgramComponentThis>): void

declare function getCurrentPages(): unknown[]

declare namespace wx {
  interface SafeArea {
    bottom: number
  }

  interface SystemInfo {
    windowHeight?: number
    statusBarHeight?: number
    safeArea?: SafeArea
  }

  function getSystemInfoSync(): SystemInfo
  function getStorageSync<T = unknown>(key: string): T | ''
  function setStorageSync<T = unknown>(key: string, value: T): void
  function navigateTo(options: { url: string }): void
  function navigateBack(options?: { delta?: number }): void
  function switchTab(options: { url: string }): void
  function showToast(options: { title: string; icon?: 'success' | 'error' | 'loading' | 'none'; duration?: number }): void

  const cloud: {
    callFunction(options: {
      name: string
      data?: Record<string, unknown>
    }): Promise<{ result?: unknown }>
  } | undefined
}
