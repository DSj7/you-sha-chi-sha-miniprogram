import type { GeneratedRecipe } from '../models/ai'
import type {
  CookingRecipeSnapshot,
  CookingStepSnapshot
} from '../models/cooking'
import type { Recipe, RecipeDifficulty, RecipeHeat } from '../models/recipe'

const VALID_HEAT = new Set<RecipeHeat>(['none', 'low', 'medium', 'high'])
const VALID_DIFFICULTY = new Set<RecipeDifficulty>(['easy', 'medium', 'hard'])
const MAX_TIMER_SECONDS = 24 * 60 * 60

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function positiveInteger(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : fallback
}

function timerSeconds(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(MAX_TIMER_SECONDS, Math.floor(value))
    : 0
}

function heat(value: unknown): RecipeHeat {
  return typeof value === 'string' && VALID_HEAT.has(value as RecipeHeat)
    ? value as RecipeHeat
    : 'none'
}

function difficulty(value: unknown): RecipeDifficulty {
  return typeof value === 'string' && VALID_DIFFICULTY.has(value as RecipeDifficulty)
    ? value as RecipeDifficulty
    : 'easy'
}

function uniqueIds(values: unknown[]): string[] {
  return Array.from(new Set(values
    .map((value) => text(value))
    .filter(Boolean)))
}

function createStepSnapshot(
  step: {
    text?: unknown
    heat?: unknown
    timerSeconds?: unknown
    tips?: unknown
    image?: unknown
  },
  index: number
): CookingStepSnapshot {
  const image = text(step.image)
  return {
    order: index + 1,
    text: text(step.text),
    heat: heat(step.heat),
    timerSeconds: timerSeconds(step.timerSeconds),
    tips: text(step.tips),
    ...(image ? { image } : {})
  }
}

export function createLocalRecipeSnapshot(recipe: Recipe): CookingRecipeSnapshot {
  return {
    id: text(recipe.id),
    name: text(recipe.name, '未命名菜谱'),
    description: text(recipe.description),
    timeMinutes: positiveInteger(recipe.timeMinutes, positiveInteger(recipe.cookTime, 0)),
    difficulty: difficulty(recipe.difficulty),
    servings: positiveInteger(recipe.servings, 1),
    ingredientIds: uniqueIds(recipe.ingredientIds || []),
    steps: (recipe.steps || []).map((step, index) => createStepSnapshot(step, index))
  }
}

export function createGeneratedRecipeSnapshot(
  id: string,
  recipe: GeneratedRecipe
): CookingRecipeSnapshot {
  return {
    id: text(id),
    name: text(recipe.title, '未命名菜谱'),
    description: text(recipe.description),
    timeMinutes: positiveInteger(recipe.timeMinutes, 0),
    difficulty: difficulty(recipe.difficulty),
    servings: positiveInteger(recipe.servings, 1),
    ingredientIds: uniqueIds([
      ...(recipe.ingredients || []).map((item) => item.ingredientId),
      ...(recipe.seasonings || []).map((item) => item.ingredientId)
    ]),
    steps: (recipe.steps || []).map((step, index) => createStepSnapshot(step, index))
  }
}
