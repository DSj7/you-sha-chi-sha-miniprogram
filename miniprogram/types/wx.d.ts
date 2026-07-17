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
    windowWidth?: number
    statusBarHeight?: number
    safeArea?: SafeArea
  }

  type ChooseMediaSourceType = 'album' | 'camera'
  type ChooseMediaType = 'image' | 'video' | 'mix'

  interface ChooseMediaTempFile {
    tempFilePath: string
    size: number
    width?: number
    height?: number
    duration?: number
    fileType?: string
    thumbTempFilePath?: string
  }

  function getSystemInfoSync(): SystemInfo
  function getStorageSync<T = unknown>(key: string): T | ''
  function getStorageInfoSync(): { keys: string[]; currentSize?: number; limitSize?: number }
  function setStorageSync<T = unknown>(key: string, value: T): void
  function removeStorageSync(key: string): void
  function navigateTo(options: { url: string }): void
  function navigateBack(options?: { delta?: number }): void
  function switchTab(options: { url: string }): void
  function showToast(options: { title: string; icon?: 'success' | 'error' | 'loading' | 'none'; duration?: number }): void
  function chooseMedia(options: {
    count?: number
    mediaType?: ChooseMediaType[]
    sourceType?: ChooseMediaSourceType[]
    sizeType?: Array<'original' | 'compressed'>
  }): Promise<{ tempFiles: ChooseMediaTempFile[]; type: string }>
  function compressImage(options: {
    src: string
    quality?: number
    compressedWidth?: number
    compressedHeight?: number
  }): Promise<{ tempFilePath: string }>
  function getFileInfo(options: { filePath: string }): Promise<{ size: number; digest?: string; errMsg?: string }>

  const cloud: {
    callFunction(options: {
      name: string
      data?: Record<string, unknown>
    }): Promise<{ result?: unknown }>
    uploadFile(options: {
      cloudPath: string
      filePath: string
    }): Promise<{ fileID: string; statusCode?: number; errMsg?: string }>
  } | undefined
}
