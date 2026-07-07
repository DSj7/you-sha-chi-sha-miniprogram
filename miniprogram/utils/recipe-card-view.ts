import type { Recipe, RecipeDifficulty } from '../models/recipe'
import type { RecipeRecommendation } from '../models/recommendation'

export interface RecipeCardView {
  id: string
  name: string
  description: string
  coverImage: string
  rankText: string
  matchRateText: string
  ownedCountText: string
  missingRequiredText: string
  missingSeasoningText: string
  timeText: string
  difficultyText: string
  scoreText: string
  cookedText: string
  reason: string
}

const DEFAULT_RECIPE_COVER = '/assets/images/recipe-placeholder.png'

const DIFFICULTY_TEXT: Record<RecipeDifficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '较难'
}

export function formatCookedCount(count: number): string {
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)} 万人做过`
  }

  return `${count} 人做过`
}

export function toRecipeCardView(
  recipe: Recipe,
  options: Partial<RecipeCardView> = {}
): RecipeCardView {
  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    coverImage: recipe.image || DEFAULT_RECIPE_COVER,
    rankText: '',
    matchRateText: '',
    ownedCountText: '',
    missingRequiredText: '',
    missingSeasoningText: '',
    timeText: `${recipe.timeMinutes} 分钟`,
    difficultyText: DIFFICULTY_TEXT[recipe.difficulty],
    scoreText: recipe.score.toFixed(1),
    cookedText: formatCookedCount(recipe.cookedCount),
    reason: '',
    ...options
  }
}

export function recommendationToRecipeCardView(
  recommendation: RecipeRecommendation,
  options: Partial<RecipeCardView> = {}
): RecipeCardView {
  return toRecipeCardView(recommendation.recipe, {
    matchRateText: `匹配 ${recommendation.matchRate}%`,
    ownedCountText: `已拥有 ${recommendation.matchedIngredientIds.length}`,
    missingRequiredText: `缺主料 ${recommendation.missingRequiredIngredientIds.length}`,
    missingSeasoningText: `缺调味 ${recommendation.missingSeasoningIds.length}`,
    reason: recommendation.reason,
    ...options
  })
}
