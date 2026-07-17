import type { CookingFeedback } from '../models/cooking'
import type { LocalUserProfile, PreferenceWeightMap } from '../models/user'

const MIN_WEIGHT = -5
const MAX_WEIGHT = 5

function clampWeight(value: number): number {
  return Math.max(MIN_WEIGHT, Math.min(MAX_WEIGHT, Math.round(value * 100) / 100))
}

function addWeight(map: PreferenceWeightMap, key: string, delta: number): void {
  const normalizedKey = key.trim().toLowerCase()
  if (!normalizedKey) return
  map[normalizedKey] = clampWeight((map[normalizedKey] || 0) + delta)
}

export function applyCookingFeedbackToProfile(
  profile: LocalUserProfile,
  feedback: CookingFeedback
): LocalUserProfile {
  const ingredientWeights = { ...profile.ingredientWeights }
  const recipeTagWeights = { ...profile.recipeTagWeights }
  const tasteSignalWeights = { ...profile.tasteSignalWeights }
  const hasTag = (tag: CookingFeedback['tags'][number]) => feedback.tags.includes(tag)
  const recipeKey = `recipe:${feedback.recipeId}`

  if (hasTag('太辣')) addWeight(tasteSignalWeights, 'spicy', -0.75)
  if (hasTag('太咸')) addWeight(tasteSignalWeights, 'rich', -0.65)
  if (hasTag('太淡')) addWeight(tasteSignalWeights, 'light', -0.35)
  if (hasTag('步骤太难')) {
    addWeight(tasteSignalWeights, 'difficulty:hard', -0.7)
    addWeight(tasteSignalWeights, 'difficulty:medium', -0.25)
  }
  if (hasTag('时间太长')) {
    addWeight(tasteSignalWeights, 'duration:long', -0.7)
    addWeight(tasteSignalWeights, 'duration:short', 0.45)
  }

  if (hasTag('好吃') || feedback.rating >= 4) {
    addWeight(recipeTagWeights, recipeKey, 0.6)
    feedback.recipeTags.forEach((tag) => addWeight(recipeTagWeights, tag, 0.25))
  }

  if (hasTag('下次还会做')) {
    addWeight(recipeTagWeights, recipeKey, 1)
    feedback.recipeTags.forEach((tag) => addWeight(recipeTagWeights, tag, 0.45))
    feedback.ingredientIds.forEach((id) => addWeight(ingredientWeights, id, 0.15))
  }

  if (hasTag('不符合我的口味') || feedback.rating === 1) {
    addWeight(recipeTagWeights, recipeKey, -1.2)
    feedback.recipeTags.forEach((tag) => addWeight(recipeTagWeights, tag, -0.45))
    feedback.ingredientIds.forEach((id) => addWeight(ingredientWeights, id, -0.15))
  } else if (hasTag('一般') || feedback.rating === 3) {
    addWeight(recipeTagWeights, recipeKey, -0.1)
  }

  return {
    ...profile,
    ingredientWeights,
    recipeTagWeights,
    tasteSignalWeights
  }
}
