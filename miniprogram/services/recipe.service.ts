import { mockRecipes } from '../mock/recipes'
import type { Recipe } from '../models/recipe'
import type { RecipeRecommendation } from '../models/recommendation'
import { getAiRecommendations, mergeAiRecommendations, toAiRecommendationCandidates } from './ai.service'
import { getIngredientsByIds, searchIngredients } from './ingredient.service'
import { getRecommendationPantryItems } from './pantry.service'
import {
  calculateRecommendation,
  recommendRecipes,
  type RecommendationScoreOptions
} from '../utils/recommend'

const AI_RECOMMEND_CANDIDATE_LIMIT = 20

export async function getAllRecipes(): Promise<Recipe[]> {
  return mockRecipes
}

export async function getRecipeById(id: string): Promise<Recipe | null> {
  return mockRecipes.find((recipe) => recipe.id === id) || null
}

export async function getRecipeAvailability(
  id: string,
  selectedIngredientIds: string[],
  options: RecommendationScoreOptions = {}
): Promise<RecipeRecommendation | null> {
  const recipe = await getRecipeById(id)
  return recipe ? calculateRecommendation(recipe, selectedIngredientIds, options) : null
}

export async function getRecipesByIds(ids: string[]): Promise<Recipe[]> {
  const recipeMap = new Map(mockRecipes.map((recipe) => [recipe.id, recipe]))

  return ids
    .map((id) => recipeMap.get(id))
    .filter((recipe): recipe is Recipe => Boolean(recipe))
}

export async function getRankingRecipes(
  sortMode: 'hot' | 'score' | 'cooked' = 'hot',
  limit = 30
): Promise<Recipe[]> {
  return [...mockRecipes]
    .sort((a, b) => {
      if (sortMode === 'score') {
        const scoreGap = b.score - a.score
        return scoreGap !== 0 ? scoreGap : b.cookedCount - a.cookedCount
      }

      if (sortMode === 'cooked') {
        const cookedGap = b.cookedCount - a.cookedCount
        return cookedGap !== 0 ? cookedGap : b.score - a.score
      }

      const hotGap = (b.score * 100 + b.cookedCount / 10) - (a.score * 100 + a.cookedCount / 10)
      return hotGap !== 0 ? hotGap : b.score - a.score
    })
    .slice(0, limit)
}

export async function getRecommendedRecipes(
  selectedIngredientIds: string[],
  options: RecommendationScoreOptions = {}
): Promise<RecipeRecommendation[]> {
  const pantryItems = options.pantryItems || await getRecommendationPantryItems()
  const localRecommendations = recommendRecipes(mockRecipes, {
    ingredientIds: selectedIngredientIds,
    ...options,
    pantryItems
  }).slice(0, AI_RECOMMEND_CANDIDATE_LIMIT)

  if (localRecommendations.length === 0) {
    return localRecommendations
  }

  const selectedIngredients = await getIngredientsByIds(selectedIngredientIds)
  const aiResponse = await getAiRecommendations({
    selectedIngredientIds,
    selectedIngredients,
    candidates: toAiRecommendationCandidates(localRecommendations),
    preference: options
  })

  return mergeAiRecommendations(localRecommendations, aiResponse, options)
}

export async function getPopularRecipes(
  limit = 12,
  options: RecommendationScoreOptions = {}
): Promise<RecipeRecommendation[]> {
  const pantryItems = options.pantryItems || await getRecommendationPantryItems()
  const recommendations = recommendRecipes(mockRecipes, {
    ingredientIds: [],
    ...options,
    pantryItems
  })

  return recommendations.slice(0, limit)
}

export async function searchRecipes(
  query: string,
  selectedIngredientIds: string[] = [],
  limit = 20,
  options: RecommendationScoreOptions = {}
): Promise<RecipeRecommendation[]> {
  const normalizedQuery = query.trim().toLowerCase()

  if (!normalizedQuery) {
    return selectedIngredientIds.length > 0
      ? getRecommendedRecipes(selectedIngredientIds, options).then((items) => items.slice(0, limit))
      : getPopularRecipes(limit, options)
  }

  const pantryItems = options.pantryItems || await getRecommendationPantryItems()

  const ingredientIdsByQuery = (await searchIngredients(normalizedQuery))
    .map((ingredient) => ingredient.id)

  const matchedIngredientSet = new Set(ingredientIdsByQuery)

  const matchedRecipes = mockRecipes.filter((recipe) => {
    const recipeText = [
      recipe.name,
      recipe.description,
      recipe.category,
      ...recipe.tags,
      ...recipe.ingredients.map((ingredient) => ingredient.name)
    ].join(' ').toLowerCase()

    const recipeIngredientIds = [
      ...recipe.requiredIngredientIds,
      ...recipe.optionalIngredientIds,
      ...recipe.seasoningIds
    ]

    return recipeText.includes(normalizedQuery)
      || recipeIngredientIds.some((id) => matchedIngredientSet.has(id))
  })

  if (selectedIngredientIds.length > 0) {
    return recommendRecipes(matchedRecipes, {
      ingredientIds: selectedIngredientIds,
      ...options,
      pantryItems
    }).slice(0, limit)
  }

  return recommendRecipes(matchedRecipes, {
    ingredientIds: [],
    ...options,
    pantryItems
  }).slice(0, limit)
}
