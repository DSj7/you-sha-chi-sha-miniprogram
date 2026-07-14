import type { ApiResponse, RecognizedIngredient } from '../../models/ai'
import type { Ingredient } from '../../models/ingredient'
import { recognizeIngredients } from '../../services/ai.service'
import {
  getAllIngredients,
  getIngredientsByIds
} from '../../services/ingredient.service'
import {
  addRecentIngredientId,
  readSelectedIngredientIds,
  writeSelectedIngredientIds
} from '../../stores/ingredient.store'
import { normalizeIngredientName } from '../../utils/normalize-ingredient'
import { resolveFailureFeedback } from '../../utils/status-feedback'

type ScanStep = 'empty' | 'preview' | 'uploading' | 'recognizing' | 'ready' | 'error'
type ImageSource = 'camera' | 'album'

interface RecognizedResultView {
  key: string
  rawName: string
  ingredientId: string
  ingredientName: string
  icon: string
  confidence: number
  confidenceText: string
  lowConfidence: boolean
  selected: boolean
  unknown: boolean
  statusText: string
  pickerIndex: number
}

interface FridgeScanPageData {
  statusBarHeight: number
  step: ScanStep
  busy: boolean
  imagePath: string
  imageSizeText: string
  cloudFileId: string
  progressText: string
  errorMessage: string
  errorTitle: string
  errorReason: string
  emptyMessage: string
  fallbackMessage: string
  results: RecognizedResultView[]
  ingredientPickerNames: string[]
  ingredientPickerIds: string[]
  selectedCount: number
  pendingConfirmCount: number
  unknownCount: number
  canConfirm: boolean
  imageReady: boolean
}

interface FridgeScanPageInstance {
  data: FridgeScanPageData
  allIngredients: Ingredient[]
  ingredientById: Map<string, Ingredient>
  ingredientAliasMap: Map<string, Ingredient>
  preparedImagePath: string
  setData(data: Partial<FridgeScanPageData>): void
  loadIngredients(): Promise<void>
  pickImage(source: ImageSource): Promise<void>
  startRecognition(): Promise<void>
  prepareImage(filePath: string, originalSize?: number): Promise<{ filePath: string; size: number }>
  uploadAndRecognize(filePath: string): Promise<void>
  renderRecognizedResults(items: RecognizedIngredient[]): void
  toResultView(item: RecognizedIngredient, index: number): RecognizedResultView
  resolveIngredient(item: RecognizedIngredient): Ingredient | undefined
  refreshResultSummary(results?: RecognizedResultView[]): void
  confirmSelection(options?: { silent?: boolean }): Promise<boolean>
}

interface DatasetEvent {
  currentTarget?: {
    dataset?: {
      key?: string
    }
  }
}

interface PickerEvent extends DatasetEvent {
  detail?: {
    value?: string | number
  }
}

const MAX_ORIGINAL_IMAGE_BYTES = 20 * 1024 * 1024
const MAX_UPLOAD_IMAGE_BYTES = 4 * 1024 * 1024
const LOW_CONFIDENCE_THRESHOLD = 0.72
const RECOGNIZE_TIMEOUT_MS = 30000
const MANUAL_PICKER_PLACEHOLDER = '选择食材'

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return ''
  }

  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`
  }

  return `${Math.max(1, Math.round(bytes / 1024))}KB`
}

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }

  return Math.max(0, Math.min(1, value))
}

function getDatasetKey(event: DatasetEvent): string {
  return event.currentTarget?.dataset?.key || ''
}

function getPickerValue(event: PickerEvent): number {
  const value = event.detail?.value
  const index = typeof value === 'number' ? value : Number(value)
  return Number.isInteger(index) ? index : -1
}

function getErrorText(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  if (error && typeof error === 'object' && typeof (error as { errMsg?: unknown }).errMsg === 'string') {
    return (error as { errMsg: string }).errMsg
  }

  return String(error || '')
}

function isCancelError(error: unknown): boolean {
  const message = getErrorText(error)
  return /cancel|取消/i.test(message)
}

function isPermissionError(error: unknown): boolean {
  const message = getErrorText(error)
  return /auth|authorize|permission|denied|deny|scope|权限/i.test(message)
}

function sourcePermissionMessage(source: ImageSource): string {
  return source === 'camera'
    ? '你拒绝了摄像头权限，仍可从相册选择图片或手动选择食材。'
    : '你拒绝了相册权限，仍可拍照识别或手动选择食材。'
}

function getCloudStorage(): {
  uploadFile?: (options: { cloudPath: string; filePath: string }) => Promise<{ fileID: string }>
} | undefined {
  return (wx as unknown as {
    cloud?: {
      uploadFile?: (options: { cloudPath: string; filePath: string }) => Promise<{ fileID: string }>
    }
  }).cloud
}

function hasCloudStorageRuntime(): boolean {
  return typeof getCloudStorage()?.uploadFile === 'function'
}

function buildCloudPath(filePath: string): string {
  const extensionMatch = filePath.match(/\.([a-zA-Z0-9]+)(?:\?|$)/)
  const extension = extensionMatch ? extensionMatch[1].toLowerCase() : 'jpg'

  return `fridge-scan/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension}`
}

function normalizeAiError(response: ApiResponse<RecognizedIngredient[]>): string {
  if (response.ok) {
    return ''
  }

  if (response.error === 'AI_TIMEOUT') {
    return 'AI 请求超时，请稍后重试，或先手动选择食材。'
  }

  if (response.error === 'CLOUD_UNAVAILABLE' || response.error === 'AI_UNAVAILABLE' || response.error === 'AUTH_REQUIRED') {
    return '云环境或 AI 服务暂不可用，请检查云环境配置，或先手动选择食材。'
  }

  if (response.error === 'NETWORK_ERROR') {
    return '网络连接异常，请检查网络后重试，或先手动选择食材。'
  }

  if (response.error === 'AI_KEY_MISSING') {
    return '服务端还没有配置 AI Key，暂时无法识别图片。'
  }

  if (response.error === 'INVALID_INPUT') {
    return '图片无法识别，请换一张更清晰的冰箱或食材照片。'
  }

  return response.message || 'AI 识别失败，请稍后重试，或先手动选择食材。'
}

function normalizeUploadError(error: unknown): string {
  const message = getErrorText(error)

  if (/cloud|init|env|环境|配置/i.test(message)) {
    return '云环境未配置，暂时无法上传图片。'
  }

  return message || '上传失败，请稍后重试。'
}

Page({
  allIngredients: [] as Ingredient[],
  ingredientById: new Map<string, Ingredient>(),
  ingredientAliasMap: new Map<string, Ingredient>(),
  preparedImagePath: '',

  data: {
    statusBarHeight: 0,
    step: 'empty',
    busy: false,
    imagePath: '',
    imageSizeText: '',
    cloudFileId: '',
    progressText: '',
    errorMessage: '',
    errorTitle: '图片识别失败',
    errorReason: '',
    emptyMessage: '',
    fallbackMessage: '',
    results: [],
    ingredientPickerNames: [MANUAL_PICKER_PLACEHOLDER],
    ingredientPickerIds: [''],
    selectedCount: 0,
    pendingConfirmCount: 0,
    unknownCount: 0,
    canConfirm: false,
    imageReady: false
  },

  onLoad(this: FridgeScanPageInstance) {
    const systemInfo = wx.getSystemInfoSync()
    this.setData({
      statusBarHeight: systemInfo.statusBarHeight || 0
    })
    this.loadIngredients()
  },

  async loadIngredients(this: FridgeScanPageInstance) {
    const allIngredients = await getAllIngredients()

    this.allIngredients = allIngredients
    this.ingredientById = new Map(allIngredients.map((ingredient) => [ingredient.id, ingredient]))
    this.ingredientAliasMap = new Map()

    for (const ingredient of allIngredients) {
      const names = [ingredient.id, ingredient.name, ...ingredient.aliases]
      for (const name of names) {
        const normalizedName = normalizeIngredientName(name)
        if (normalizedName) {
          this.ingredientAliasMap.set(normalizedName, ingredient)
        }
      }
    }

    this.setData({
      ingredientPickerNames: [MANUAL_PICKER_PLACEHOLDER, ...allIngredients.map((ingredient) => ingredient.name)],
      ingredientPickerIds: ['', ...allIngredients.map((ingredient) => ingredient.id)]
    })
  },

  async onTakePhoto(this: FridgeScanPageInstance) {
    await this.pickImage('camera')
  },

  async onChooseAlbum(this: FridgeScanPageInstance) {
    await this.pickImage('album')
  },

  async pickImage(this: FridgeScanPageInstance, source: ImageSource) {
    if (this.data.busy) {
      return
    }

    try {
      if (this.allIngredients.length === 0) {
        await this.loadIngredients()
      }

      const chooseMedia = (wx as unknown as { chooseMedia?: typeof wx.chooseMedia }).chooseMedia
      if (typeof chooseMedia !== 'function') {
        throw new Error('当前微信版本不支持图片选择，请升级微信后重试。')
      }

      const result = await chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: [source],
        sizeType: ['compressed']
      })
      const file = result.tempFiles[0]

      if (!file || !file.tempFilePath) {
        return
      }

      this.preparedImagePath = ''
      this.setData({
        step: 'preview',
        busy: true,
        imagePath: file.tempFilePath,
        imageSizeText: formatBytes(file.size),
        cloudFileId: '',
        progressText: '正在压缩图片',
        errorMessage: '',
        emptyMessage: '',
        fallbackMessage: '',
        results: [],
        selectedCount: 0,
        pendingConfirmCount: 0,
        unknownCount: 0,
        canConfirm: false,
        imageReady: false
      })

      const preparedImage = await this.prepareImage(file.tempFilePath, file.size)
      this.preparedImagePath = preparedImage.filePath
      this.setData({
        step: 'preview',
        busy: false,
        imagePath: preparedImage.filePath,
        imageSizeText: formatBytes(preparedImage.size),
        progressText: '',
        imageReady: true
      })
    } catch (error) {
      if (isCancelError(error)) {
        return
      }

      const message = isPermissionError(error)
        ? sourcePermissionMessage(source)
        : getErrorText(error) || '图片选择失败，请重试。'
      const feedback = resolveFailureFeedback('imageRecognitionFailed', '', message)

      this.setData({
        step: this.data.imagePath ? 'error' : 'empty',
        busy: false,
        progressText: '',
        errorTitle: feedback.title,
        errorMessage: message,
        errorReason: feedback.reason,
        fallbackMessage: '也可以先手动选择食材，不影响获取推荐。',
        imageReady: Boolean(this.preparedImagePath)
      })
    }
  },

  async startRecognition(this: FridgeScanPageInstance) {
    if (this.data.busy) {
      return
    }

    if (!this.preparedImagePath) {
      wx.showToast({
        title: '请先拍照或选择图片',
        icon: 'none'
      })
      return
    }

    await this.uploadAndRecognize(this.preparedImagePath)
  },

  async prepareImage(
    this: FridgeScanPageInstance,
    filePath: string,
    originalSize = 0
  ): Promise<{ filePath: string; size: number }> {
    if (originalSize > MAX_ORIGINAL_IMAGE_BYTES) {
      throw new Error('图片过大，请选择 20MB 以内的图片。')
    }

    const getFileInfo = (wx as unknown as { getFileInfo?: typeof wx.getFileInfo }).getFileInfo
    const compressImage = (wx as unknown as { compressImage?: typeof wx.compressImage }).compressImage
    const sizeOf = async (path: string, fallbackSize = 0) => {
      if (typeof getFileInfo !== 'function') {
        return fallbackSize
      }

      const info = await getFileInfo({ filePath: path })
      return info.size || fallbackSize
    }

    let currentPath = filePath
    let currentSize = originalSize || await sizeOf(filePath)

    if (typeof compressImage !== 'function') {
      if (currentSize > 0 && currentSize <= MAX_UPLOAD_IMAGE_BYTES) {
        return {
          filePath: currentPath,
          size: currentSize
        }
      }

      throw new Error('图片过大且当前微信版本无法压缩，请换一张更小的图片。')
    }

    for (const quality of [72, 56, 40]) {
      const compressed = await compressImage({
        src: currentPath,
        quality
      })
      currentPath = compressed.tempFilePath
      currentSize = await sizeOf(currentPath, currentSize)

      if (currentSize > 0 && currentSize <= MAX_UPLOAD_IMAGE_BYTES) {
        return {
          filePath: currentPath,
          size: currentSize
        }
      }
    }

    throw new Error('图片过大，压缩后仍超过 4MB，请换一张更小或更清晰聚焦的图片。')
  },

  async uploadAndRecognize(this: FridgeScanPageInstance, filePath: string) {
    if (!hasCloudStorageRuntime()) {
      const feedback = resolveFailureFeedback('imageRecognitionFailed', 'CLOUD_UNAVAILABLE')
      this.setData({
        step: 'error',
        busy: false,
        progressText: '',
        errorTitle: feedback.title,
        errorMessage: feedback.description,
        errorReason: feedback.reason,
        fallbackMessage: '可以先手动选择食材，稍后配置云环境后再使用拍照识别。'
      })
      return
    }

    try {
      this.setData({
        step: 'uploading',
        busy: true,
        progressText: '正在上传到微信云存储',
        errorMessage: '',
        fallbackMessage: ''
      })

      const cloud = getCloudStorage()
      const uploadResult = await cloud?.uploadFile?.({
        cloudPath: buildCloudPath(filePath),
        filePath
      })

      if (!uploadResult?.fileID) {
        throw new Error('上传失败，请稍后重试。')
      }

      this.setData({
        step: 'recognizing',
        cloudFileId: uploadResult.fileID,
        progressText: 'AI 正在识别食材'
      })

      const response = await recognizeIngredients({
        imageFileId: uploadResult.fileID,
        timeoutMs: RECOGNIZE_TIMEOUT_MS
      })

      if (!response.ok) {
        const feedback = resolveFailureFeedback('imageRecognitionFailed', response.error, response.message)
        this.setData({
          step: 'error',
          busy: false,
          progressText: '',
          errorTitle: feedback.title,
          errorMessage: normalizeAiError(response),
          errorReason: feedback.reason,
          fallbackMessage: '可以先手动选择食材，不影响继续获取推荐。'
        })
        return
      }

      this.renderRecognizedResults(response.data)
    } catch (error) {
      const message = normalizeUploadError(error)
      const feedback = resolveFailureFeedback('imageRecognitionFailed', '', message)
      this.setData({
        step: 'error',
        busy: false,
        progressText: '',
        errorTitle: feedback.title,
        errorMessage: message,
        errorReason: feedback.reason,
        fallbackMessage: '可以先手动选择食材，不影响继续获取推荐。'
      })
    }
  },

  renderRecognizedResults(this: FridgeScanPageInstance, items: RecognizedIngredient[]) {
    const views = items
      .map((item, index) => this.toResultView(item, index))
      .reduce<RecognizedResultView[]>((acc, item) => {
        const identity = item.ingredientId
          ? `ingredient:${item.ingredientId}`
          : `unknown:${normalizeIngredientName(item.rawName)}`
        const existingIndex = acc.findIndex((result) => {
          const resultIdentity = result.ingredientId
            ? `ingredient:${result.ingredientId}`
            : `unknown:${normalizeIngredientName(result.rawName)}`
          return resultIdentity === identity
        })

        if (existingIndex === -1) {
          acc.push(item)
          return acc
        }

        if (item.confidence > acc[existingIndex].confidence) {
          acc[existingIndex] = item
        }

        return acc
      }, [])
      .sort((left, right) => right.confidence - left.confidence)

    const allUnknown = views.length > 0 && views.every((item) => item.unknown)

    this.setData({
      step: 'ready',
      busy: false,
      progressText: '',
      errorMessage: '',
      emptyMessage: views.length === 0
        ? '没有识别到食材，可以换一张照片或手动补充。'
        : allUnknown
          ? '识别到了物体，但还没有匹配到食材库。可以将结果修改为标准食材。'
          : '',
      fallbackMessage: views.length === 0 || allUnknown
        ? '也可以直接进入手动选择食材。'
        : '',
      results: views
    })
    this.refreshResultSummary(views)
  },

  toResultView(this: FridgeScanPageInstance, item: RecognizedIngredient, index: number): RecognizedResultView {
    const confidence = clampConfidence(item.confidence)
    const lowConfidence = confidence < LOW_CONFIDENCE_THRESHOLD
    const matchedIngredient = this.resolveIngredient(item)
    const pickerIndex = matchedIngredient
      ? this.data.ingredientPickerIds.indexOf(matchedIngredient.id)
      : 0
    const selected = Boolean(matchedIngredient) && !lowConfidence

    return {
      key: `${Date.now()}-${index}-${normalizeIngredientName(item.name)}`,
      rawName: item.name,
      ingredientId: matchedIngredient?.id || '',
      ingredientName: matchedIngredient?.name || item.name,
      icon: matchedIngredient?.icon || '？',
      confidence,
      confidenceText: `${Math.round(confidence * 100)}%`,
      lowConfidence,
      selected,
      unknown: !matchedIngredient,
      statusText: matchedIngredient
        ? lowConfidence ? '需要确认' : '已识别'
        : '未知物体',
      pickerIndex: pickerIndex > 0 ? pickerIndex : 0
    }
  },

  resolveIngredient(this: FridgeScanPageInstance, item: RecognizedIngredient): Ingredient | undefined {
    if (item.ingredientId && this.ingredientById.has(item.ingredientId)) {
      return this.ingredientById.get(item.ingredientId)
    }

    const names = [item.name, ...(item.aliases || [])]

    for (const name of names) {
      const normalizedName = normalizeIngredientName(name)
      const ingredient = this.ingredientAliasMap.get(normalizedName)
      if (ingredient) {
        return ingredient
      }
    }

    return undefined
  },

  refreshResultSummary(this: FridgeScanPageInstance, results = this.data.results) {
    const selectedCount = results.filter((item) => item.selected && item.ingredientId).length
    const pendingConfirmCount = results.filter((item) => (
      item.ingredientId && item.lowConfidence && !item.selected
    )).length
    const unknownCount = results.filter((item) => item.unknown).length

    this.setData({
      selectedCount,
      pendingConfirmCount,
      unknownCount,
      canConfirm: selectedCount > 0
    })
  },

  onToggleResult(this: FridgeScanPageInstance, event: DatasetEvent) {
    const key = getDatasetKey(event)
    if (!key) {
      return
    }

    const results = this.data.results.map((item) => {
      if (item.key !== key) {
        return item
      }

      if (item.unknown || !item.ingredientId) {
        wx.showToast({
          title: '请先修改为食材库中的食材',
          icon: 'none'
        })
        return item
      }

      return {
        ...item,
        selected: !item.selected,
        statusText: !item.selected
          ? item.lowConfidence ? '已确认' : '已选择'
          : item.lowConfidence ? '需要确认' : '已识别'
      }
    })

    this.setData({ results })
    this.refreshResultSummary(results)
  },

  onDeleteResult(this: FridgeScanPageInstance, event: DatasetEvent) {
    const key = getDatasetKey(event)
    if (!key) {
      return
    }

    const results = this.data.results.filter((item) => item.key !== key)
    this.setData({ results })
    this.refreshResultSummary(results)
  },

  onResultPickerChange(this: FridgeScanPageInstance, event: PickerEvent) {
    const key = getDatasetKey(event)
    const pickerIndex = getPickerValue(event)
    const ingredientId = this.data.ingredientPickerIds[pickerIndex]
    const ingredient = ingredientId ? this.ingredientById.get(ingredientId) : undefined

    if (!key || !ingredient) {
      return
    }

    const results = this.data.results.map((item) => {
      if (item.key !== key) {
        return item
      }

      return {
        ...item,
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        icon: ingredient.icon,
        selected: true,
        unknown: false,
        statusText: item.lowConfidence ? '已确认' : '已修改',
        pickerIndex
      }
    })

    this.setData({ results })
    this.refreshResultSummary(results)
  },

  onAddIngredientChange(this: FridgeScanPageInstance, event: PickerEvent) {
    const pickerIndex = getPickerValue(event)
    const ingredientId = this.data.ingredientPickerIds[pickerIndex]
    const ingredient = ingredientId ? this.ingredientById.get(ingredientId) : undefined

    if (!ingredient) {
      return
    }

    const existing = this.data.results.find((item) => item.ingredientId === ingredient.id)
    if (existing) {
      const results = this.data.results.map((item) => (
        item.ingredientId === ingredient.id
          ? {
            ...item,
            selected: true,
            unknown: false,
            statusText: item.lowConfidence ? '已确认' : '已选择'
          }
          : item
      ))
      this.setData({ results })
      this.refreshResultSummary(results)
      return
    }

    const item: RecognizedResultView = {
      key: `${Date.now()}-${ingredient.id}`,
      rawName: ingredient.name,
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      icon: ingredient.icon,
      confidence: 1,
      confidenceText: '手动',
      lowConfidence: false,
      selected: true,
      unknown: false,
      statusText: '手动补充',
      pickerIndex
    }
    const results = [...this.data.results, item]

    this.setData({
      step: this.data.step === 'empty' ? 'ready' : this.data.step,
      emptyMessage: '',
      fallbackMessage: '',
      results
    })
    this.refreshResultSummary(results)
  },

  async confirmSelection(
    this: FridgeScanPageInstance,
    options: { silent?: boolean } = {}
  ): Promise<boolean> {
    const selectedIds = this.data.results
      .filter((item) => item.selected && item.ingredientId)
      .map((item) => item.ingredientId)

    if (selectedIds.length === 0) {
      wx.showToast({
        title: '请先确认至少一种食材',
        icon: 'none'
      })
      return false
    }

    const currentIds = await readSelectedIngredientIds()
    const nextIds = Array.from(new Set([...currentIds, ...selectedIds]))

    await writeSelectedIngredientIds(nextIds)
    for (const id of selectedIds) {
      await addRecentIngredientId(id)
    }

    if (!options.silent) {
      const savedIngredients = await getIngredientsByIds(selectedIds)
      wx.showToast({
        title: `已加入 ${savedIngredients.length} 种食材`,
        icon: 'success'
      })
    }

    return true
  },

  async onConfirmSelection(this: FridgeScanPageInstance) {
    await this.confirmSelection()
  },

  async onSaveAndRecommend(this: FridgeScanPageInstance) {
    const saved = await this.confirmSelection({ silent: true })
    if (!saved) {
      return
    }

    wx.navigateTo({
      url: '/pages/recipe-list/index'
    })
  },

  onRetryRecognize(this: FridgeScanPageInstance) {
    if (!this.preparedImagePath) {
      wx.showToast({
        title: '请先选择图片',
        icon: 'none'
      })
      return
    }

    this.startRecognition()
  },

  onErrorPrimaryTap(this: FridgeScanPageInstance) {
    if (this.data.imageReady) {
      this.startRecognition()
      return
    }

    this.pickImage('album')
  },

  onManualSelect() {
    wx.navigateTo({
      url: '/pages/ingredients/index'
    })
  },

  goBack() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack({ delta: 1 })
      return
    }

    wx.switchTab({
      url: '/pages/index/index'
    })
  }
})
