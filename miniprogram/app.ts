interface AppGlobalData {
  statusBarHeight: number
  safeAreaBottom: number
}

function initCloudRuntime(): void {
  const cloud = (wx as unknown as {
    cloud?: {
      init?: (options?: { traceUser?: boolean }) => void
    }
  }).cloud

  if (typeof cloud?.init !== 'function') {
    return
  }

  try {
    cloud.init({ traceUser: true })
  } catch (_error) {
    // Feature pages surface cloud configuration errors with a manual fallback.
  }
}

App<AppGlobalData>({
  globalData: {
    statusBarHeight: 0,
    safeAreaBottom: 0
  },

  onLaunch() {
    initCloudRuntime()

    const windowInfo = (wx as unknown as {
      getWindowInfo(): {
        windowHeight?: number
        statusBarHeight?: number
        safeArea?: { bottom: number }
      }
    }).getWindowInfo()
    const windowHeight = windowInfo.windowHeight || 0
    const safeAreaBottom = windowInfo.safeArea
      ? Math.max(windowHeight - windowInfo.safeArea.bottom, 0)
      : 0

    this.globalData.statusBarHeight = windowInfo.statusBarHeight || 0
    this.globalData.safeAreaBottom = safeAreaBottom
  }
})
