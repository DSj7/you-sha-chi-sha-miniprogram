interface AppGlobalData {
  statusBarHeight: number
  safeAreaBottom: number
}

App<AppGlobalData>({
  globalData: {
    statusBarHeight: 0,
    safeAreaBottom: 0
  },

  onLaunch() {
    const systemInfo = wx.getSystemInfoSync()
    const windowHeight = systemInfo.windowHeight || 0
    const safeAreaBottom = systemInfo.safeArea
      ? Math.max(windowHeight - systemInfo.safeArea.bottom, 0)
      : 0

    this.globalData.statusBarHeight = systemInfo.statusBarHeight || 0
    this.globalData.safeAreaBottom = safeAreaBottom
  }
})
