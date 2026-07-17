import type { CookingFeedbackRating, CookingFeedbackTag } from '../../models/cooking'

interface FeedbackOption {
  label: CookingFeedbackTag
  selected: boolean
}

const FEEDBACK_TAGS: CookingFeedbackTag[] = [
  '好吃',
  '一般',
  '太咸',
  '太辣',
  '太淡',
  '步骤太难',
  '时间太长',
  '下次还会做',
  '不符合我的口味'
]
const SENTIMENT_TAGS: CookingFeedbackTag[] = ['好吃', '一般', '不符合我的口味']

function toRating(tags: CookingFeedbackTag[]): CookingFeedbackRating {
  if (tags.includes('好吃')) return 5
  if (tags.includes('不符合我的口味')) return 1
  return 3
}

Component({
  properties: {
    visible: { type: Boolean, value: false },
    recipeName: { type: String, value: '' },
    submitting: { type: Boolean, value: false }
  },

  observers: {
    visible(visible: boolean) {
      if (!visible) return
      this.setData({
        options: FEEDBACK_TAGS.map((label): FeedbackOption => ({ label, selected: false })),
        selectedTags: [],
        note: '',
        canSubmit: false
      })
    }
  },

  data: {
    options: FEEDBACK_TAGS.map((label): FeedbackOption => ({ label, selected: false })),
    selectedTags: [] as CookingFeedbackTag[],
    note: '',
    canSubmit: false
  },

  methods: {
    onTagTap(event: { currentTarget?: { dataset?: { tag?: string } } }) {
      const tag = event.currentTarget?.dataset?.tag as CookingFeedbackTag | undefined
      if (!tag || !FEEDBACK_TAGS.includes(tag)) return
      const selected = new Set(this.data.selectedTags as CookingFeedbackTag[])
      if (selected.has(tag)) {
        selected.delete(tag)
      } else {
        if (SENTIMENT_TAGS.includes(tag)) {
          SENTIMENT_TAGS.forEach((item) => selected.delete(item))
        }
        selected.add(tag)
      }
      const selectedTags = FEEDBACK_TAGS.filter((item) => selected.has(item))
      this.setData({
        selectedTags,
        options: FEEDBACK_TAGS.map((label) => ({ label, selected: selected.has(label) })),
        canSubmit: selectedTags.length > 0 || Boolean((this.data.note as string).trim())
      })
    },

    onNoteInput(event: { detail?: { value?: string } }) {
      const note = event.detail?.value || ''
      this.setData({
        note,
        canSubmit: (this.data.selectedTags as CookingFeedbackTag[]).length > 0 || Boolean(note.trim())
      })
    },

    onSubmit() {
      if (!this.data.canSubmit || this.data.submitting) return
      const tags = this.data.selectedTags as CookingFeedbackTag[]
      this.triggerEvent('submit', {
        rating: toRating(tags),
        tags,
        note: (this.data.note as string).trim()
      })
    },

    onSkip() {
      if (this.data.submitting) return
      this.triggerEvent('skip')
    },

    noop() {
      // Keep taps inside the card from reaching the page below.
    }
  }
})
