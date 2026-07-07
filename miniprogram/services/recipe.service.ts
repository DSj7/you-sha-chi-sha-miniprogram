import { mockRecipes } from '../mock/recipes'
import { mockIngredients } from '../mock/ingredients'
import type { Recipe } from '../models/recipe'
import type { RecipeRecommendation } from '../models/recommendation'
import {
  calculateRecommendation,
  recommendRecipes,
  sortRecommendations,
  type RecommendationScoreOptions
} from '../utils/recommend'

export async function getAllRecipes(): Promise<Recipe[]> {
  return mockRecipes
}

export async function getRecipeById(id: string): Promise<Recipe | null> {
  return mockRecipes.find((recipe) => recipe.id === id) || null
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
  return recommendRecipes(mockRecipes, {
    ingredientIds: selectedIngredientIds,
    ...options
  })
}

export async function getPopularRecipes(
  limit = 12
): Promise<RecipeRecommendation[]> {
  const recommendations = mockRecipes.map((recipe) => calculateRecommendation(recipe, []))

  return recommendations
    .sort((a, b) => {
      const hotGap = (b.recipe.score * 100 + b.recipe.cookedCount / 10) - (a.recipe.score * 100 + a.recipe.cookedCount / 10)
      if (hotGap !== 0) {
        return hotGap
      }

      return a.recipe.timeMinutes - b.recipe.timeMinutes
    })
    .slice(0, limit)
}

export async function searchRecipes(
  query: string,
  selectedIngredientIds: string[] = [],
  limit = 20
): Promise<RecipeRecommendation[]> {
  const normalizedQuery = query.trim().toLowerCase()

  if (!normalizedQuery) {
    return selectedIngredientIds.length > 0
      ? getRecommendedRecipes(selectedIngredientIds).then((items) => items.slice(0, limit))
      : getPopularRecipes(limit)
  }

  const ingredientIdsByQuery = mockIngredients
    .filter((ingredient) => ingredient.searchableText.includes(normalizedQuery))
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
      ingredientIds: selectedIngredientIds
    }).slice(0, limit)
  }

  return sortRecommendations(
    matchedRecipes.map((recipe) => calculateRecommendation(recipe, []))
  ).slice(0, limit)
}
