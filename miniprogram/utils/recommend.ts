import { mockIngredients } from '../mock/ingredients'
import type { PantryItem } from '../models/pantry'
import type { Recipe, RecipeDifficulty } from '../models/recipe'
import type { RecipeRecommendation } from '../models/recommendation'
import { getExpiryRecommendationBonus } from './expiry'
import { getSubstituteSuggestions, hasOwnedSubstitute } from './substitution'

export interface RecommendInput {
  ingredientIds: string[]
  maxTimeMinutes?: number
  maxDifficulty?: RecipeDifficulty
  dislikedIngredientIds?: string[]
  dislikedIngredients?: string[]
  allergenTags?: string[]
  availableTools?: string[]
  tasteTags?: string[]
  dietTypes?: string[]
  commonIngredientIds?: string[]
  familySize?: number
  recentRecipeIds?: string[]
  pantryItems?: PantryItem[]
  ingredientWeights?: Record<string, number>
  recipeTagWeights?: Record<string, number>
  tasteSignalWeights?: Record<string, number>
}

export type RecommendationScoreOptions = Omit<RecommendInput, 'ingredientIds'>

interface NormalizedRecommendInput {
  ingredientIds: string[]
  mainIngredientIds: string[]
  ingredientSet: Set<string>
  mainIngredientSet: Set<string>
  maxTimeMinutes?: number
  maxDifficulty?: RecipeDifficulty
  dislikedIngredientSet: Set<string>
  dislikedIngredientNameSet: Set<string>
  allergenTagSet: Set<string>
  availableToolSet?: Set<string>
  tasteTagSet: Set<string>
  dietTypeSet: Set<string>
  commonIngredientSet: Set<string>
  familySize?: number
  recentRecipeSet: Set<string>
  pantryItems: PantryItem[]
  ingredientWeights: Record<string, number>
  recipeTagWeights: Record<string, number>
  tasteSignalWeights: Record<string, number>
}

const DIFFICULTY_SCORE: Record<RecipeDifficulty, number> = {
  easy: 1,
  medium: 2,
  hard: 3
}

const ingredientById = new Map(mockIngredients.map((ingredient) => [ingredient.id, ingredient]))
const ingredientLookup = new Map<string, string>()

for (const ingredient of mockIngredients) {
  ingredientLookup.set(ingredient.id.toLowerCase(), ingredient.id)
  ingredientLookup.set(ingredient.name.trim().toLowerCase(), ingredient.id)

  for (const alias of ingredient.aliases) {
    ingredientLookup.set(alias.trim().toLowerCase(), ingredient.id)
  }
}

export function normalizeIngredientId(idOrName: string): string {
  const normalized = idOrName.trim().toLowerCase()
  return ingredientLookup.get(normalized) || normalized
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase()
}

function normalizeIds(ids: string[] = []): string[] {
  return Array.from(
    new Set(
      ids
        .map(normalizeIngredientId)
        .filter(Boolean)
    )
  )
}

function normalizeWeightMap(value: Record<string, number> | undefined): Record<string, number> {
  if (!value) return {}
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, weight]) => key.trim() && Number.isFinite(weight))
      .map(([key, weight]) => [key.trim().toLowerCase(), Math.max(-5, Math.min(5, weight))])
  )
}

function isSeasoningId(id: string): boolean {
  return ingredientById.get(id)?.isSeasoning === true
}

function normalizeInput(input: RecommendInput): NormalizedRecommendInput {
  const ingredientIds = normalizeIds(input.ingredientIds)
  const mainIngredientIds = ingredientIds.filter((id) => !isSeasoningId(id))
  const availableTools = input.availableTools
    ? input.availableTools.map(normalizeText).filter(Boolean)
    : undefined

  return {
    ingredientIds,
    mainIngredientIds,
    ingredientSet: new Set(ingredientIds),
    mainIngredientSet: new Set(mainIngredientIds),
    maxTimeMinutes: input.maxTimeMinutes,
    maxDifficulty: input.maxDifficulty,
    dislikedIngredientSet: new Set(normalizeIds(input.dislikedIngredientIds || [])),
    dislikedIngredientNameSet: new Set((input.dislikedIngredients || []).map(normalizeText).filter(Boolean)),
    allergenTagSet: new Set((input.allergenTags || []).map(normalizeText).filter(Boolean)),
    availableToolSet: availableTools && availableTools.length > 0
      ? new Set(availableTools)
      : undefined,
    tasteTagSet: new Set((input.tasteTags || []).map(normalizeText).filter(Boolean)),
    dietTypeSet: new Set((input.dietTypes || []).map(normalizeText).filter(Boolean)),
    commonIngredientSet: new Set(normalizeIds(input.commonIngredientIds || [])),
    familySize: input.familySize,
    recentRecipeSet: new Set(input.recentRecipeIds || []),
    pantryItems: Array.isArray(input.pantryItems) ? input.pantryItems : [],
    ingredientWeights: normalizeWeightMap(input.ingredientWeights),
    recipeTagWeights: normalizeWeightMap(input.recipeTagWeights),
    tasteSignalWeights: normalizeWeightMap(input.tasteSignalWeights)
  }
}

function hasIntersection(items: string[], values: Set<string>): boolean {
  return items.some((item) => values.has(normalizeText(item)))
}

function recipeIngredientIds(recipe: Recipe): string[] {
  return normalizeIds(recipe.ingredientIds && recipe.ingredientIds.length > 0
    ? recipe.ingredientIds
    : [
      ...recipe.requiredIngredientIds,
      ...recipe.optionalIngredientIds,
      ...recipe.seasoningIds
    ])
}

function recipeMainIngredientIds(recipe: Recipe): string[] {
  return normalizeIds(recipe.mainIngredientIds && recipe.mainIngredientIds.length > 0
    ? recipe.mainIngredientIds
    : recipe.requiredIngredientIds)
}

function recipeOptionalIngredientIds(recipe: Recipe): string[] {
  return normalizeIds(recipe.optionalIngredientIds)
}

function recipeSeasoningIds(recipe: Recipe): string[] {
  return normalizeIds(recipe.seasoningIds)
}

function includesAnyIngredient(recipe: Recipe, ingredientIds: Set<string>): boolean {
  if (ingredientIds.size === 0) {
    return false
  }

  return recipeIngredientIds(recipe).some((id) => ingredientIds.has(id))
}

function includesAnyIngredientName(recipe: Recipe, ingredientNames: Set<string>): boolean {
  if (ingredientNames.size === 0) {
    return false
  }

  return recipe.ingredients.some((ingredient) => ingredientNames.has(normalizeText(ingredient.name)))
}

function hasRequiredTools(recipe: Recipe, availableToolSet?: Set<string>): boolean {
  if (!availableToolSet || availableToolSet.size === 0) {
    return true
  }

  return recipe.requiredTools.every((tool) => availableToolSet.has(normalizeText(tool)))
}

function matchesDietType(recipe: Recipe, dietType: string): boolean {
  const recipeText = [
    recipe.category,
    recipe.name,
    recipe.description,
    ...recipe.tags
  ].join(' ').toLowerCase()
  const ingredientIds = recipeIngredientIds(recipe)

  if (dietType === 'vegetarian' || dietType === '素食') {
    return recipe.category === 'vegetarian'
      || !ingredientIds.some((id) => /^ing_(pork|beef|lamb|chicken|duck|fish|shrimp|clam|scallop|squid|cod|salmon)/.test(id))
  }

  if (dietType === 'light' || dietType === '清淡') {
    return recipe.category === 'light' || recipeText.includes('清淡') || recipeText.includes('少油')
  }

  if (dietType === 'high_protein' || dietType === '高蛋白') {
    return recipeText.includes('蛋白') || ingredientIds.some((id) => /egg|beef|chicken|fish|shrimp|tofu|salmon|cod/.test(id))
  }

  return true
}

function isRecipeEligible(recipe: Recipe, input: NormalizedRecommendInput): boolean {
  if (input.allergenTagSet.size > 0 && hasIntersection(recipe.allergenTags, input.allergenTagSet)) {
    return false
  }

  if (
    includesAnyIngredient(recipe, input.dislikedIngredientSet)
    || includesAnyIngredientName(recipe, input.dislikedIngredientNameSet)
  ) {
    return false
  }

  if (input.maxTimeMinutes && recipe.timeMinutes > input.maxTimeMinutes) {
    return false
  }

  if (
    input.maxDifficulty
    && DIFFICULTY_SCORE[recipe.difficulty] > DIFFICULTY_SCORE[input.maxDifficulty]
  ) {
    return false
  }

  if (input.dietTypeSet.size > 0 && !Array.from(input.dietTypeSet).every((dietType) => matchesDietType(recipe, dietType))) {
    return false
  }

  return hasRequiredTools(recipe, input.availableToolSet)
}

function getMatchedIds(ids: string[], selectedSet: Set<string>): string[] {
  return normalizeIds(ids).filter((id) => selectedSet.has(id))
}

function getMissingIds(ids: string[], selectedSet: Set<string>): string[] {
  return normalizeIds(ids).filter((id) => !selectedSet.has(id))
}

function ratio(matchedCount: number, totalCount: number): number {
  if (totalCount === 0) {
    return 0
  }

  return matchedCount / totalCount
}

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)))
}

function hotScore(recipe: Recipe): number {
  const score = typeof recipe.rating === 'number' ? recipe.rating : recipe.score
  const time = typeof recipe.cookTime === 'number' ? recipe.cookTime : recipe.timeMinutes

  return clampScore(
    (score / 5) * 72
    + Math.min(1, recipe.cookedCount / 500) * 18
    + (time <= 15 ? 10 : time <= 30 ? 6 : 3)
  )
}

function textMatchesAny(recipe: Recipe, values: Set<string>): number {
  if (values.size === 0) {
    return 0
  }

  const recipeText = [
    recipe.name,
    recipe.description,
    recipe.category,
    ...recipe.tags,
    ...recipe.ingredients.map((ingredient) => ingredient.name)
  ].join(' ').toLowerCase()

  return Array.from(values).filter((value) => recipeText.includes(value)).length
}

function preferenceScore(recipe: Recipe, options: RecommendationScoreOptions): number {
  let score = 0
  const tasteSet = new Set((options.tasteTags || []).map(normalizeText).filter(Boolean))
  const dietSet = new Set((options.dietTypes || []).map(normalizeText).filter(Boolean))
  const commonIngredientSet = new Set(normalizeIds(options.commonIngredientIds || []))

  score += Math.min(textMatchesAny(recipe, tasteSet), 3) * 4
  score += Math.min(textMatchesAny(recipe, dietSet), 2) * 3
  score += recipeIngredientIds(recipe).filter((id) => commonIngredientSet.has(id)).length * 2

  if (options.familySize && options.familySize > 0) {
    const servingGap = Math.abs(recipe.servings - options.familySize)
    score += Math.max(0, 4 - servingGap)
  }

  if ((options.recentRecipeIds || []).includes(recipe.id)) {
    const index = (options.recentRecipeIds || []).indexOf(recipe.id)
    score -= Math.max(4, 12 - index * 2)
  }

  const ingredientWeights = normalizeWeightMap(options.ingredientWeights)
  const tagWeights = normalizeWeightMap(options.recipeTagWeights)
  const signalWeights = normalizeWeightMap(options.tasteSignalWeights)
  const recipeText = [
    recipe.name,
    recipe.description,
    recipe.category,
    ...recipe.tags
  ].join(' ').toLowerCase()
  const ingredientIds = recipeIngredientIds(recipe)

  score += (tagWeights[`recipe:${recipe.id}`] || 0) * 4
  score += recipe.tags.reduce((sum, tag) => sum + (tagWeights[normalizeText(tag)] || 0) * 2, 0)
  score += ingredientIds.reduce((sum, id) => sum + (ingredientWeights[id] || 0) * 1.5, 0)

  const isSpicy = /辣|麻婆|川味|香辣|spicy/.test(recipeText)
    || ingredientIds.some((id) => /chili|peppercorn|doubanjiang|hotpot_base/.test(id))
  const isRich = /重口|浓香|红烧|酱香|rich/.test(recipeText)
    || ingredientIds.some((id) => /dark_soy_sauce|soy_sauce|oyster_sauce|doubanjiang|hotpot_base|fermented_black_bean/.test(id))
  const isLight = recipe.category === 'light' || /清淡|少油|light/.test(recipeText)

  if (isSpicy) score += (signalWeights.spicy || 0) * 3
  if (isRich) score += (signalWeights.rich || 0) * 3
  if (isLight) score += (signalWeights.light || 0) * 3
  score += (signalWeights[`difficulty:${recipe.difficulty}`] || 0) * 3
  if (recipe.timeMinutes <= 20) score += (signalWeights['duration:short'] || 0) * 3
  if (recipe.timeMinutes >= 40) score += (signalWeights['duration:long'] || 0) * 3

  return Math.max(-24, Math.min(24, score))
}

function expiryScore(
  recipe: Recipe,
  options: RecommendationScoreOptions
): { score: number; ingredientIds: string[]; reason: string } {
  const recipeIds = new Set(recipeIngredientIds(recipe))
  const dislikedIds = new Set(normalizeIds(options.dislikedIngredientIds || []))
  const matched = (options.pantryItems || [])
    .filter((item) => item.status === 'active')
    .filter((item) => recipeIds.has(item.ingredientId) && !dislikedIds.has(item.ingredientId))
    .map((item) => ({ item, bonus: getExpiryRecommendationBonus(item) }))
    .filter(({ bonus }) => bonus > 0)
    .sort((a, b) => b.bonus - a.bonus || a.item.updatedAt - b.item.updatedAt)

  const score = Math.min(12, matched.reduce((sum, entry) => sum + Math.min(4, entry.bonus), 0))
  const ingredientIds = matched.map((entry) => entry.item.ingredientId)
  const names = matched.map((entry) => entry.item.name).filter(Boolean)

  return {
    score,
    ingredientIds,
    reason: names.length > 0 ? `优先使用即将过期的${names.slice(0, 2).join('、')}` : ''
  }
}

function calculateMatchRate(params: {
  mainMatchedCount: number
  mainCount: number
  optionalMatchedCount: number
  optionalCount: number
  usedUserMainCount: number
  selectedMainCount: number
}): number {
  if (params.selectedMainCount === 0) {
    return 0
  }

  const mainCoverage = ratio(params.mainMatchedCount, params.mainCount)
  const userUsageRate = ratio(params.usedUserMainCount, params.selectedMainCount)
  const optionalCoverage = ratio(params.optionalMatchedCount, params.optionalCount)

  return clampScore(mainCoverage * 80 + userUsageRate * 15 + optionalCoverage * 5)
}

function calculateMatchScore(params: {
  recipe: Recipe
  selectedMainCount: number
  mainCount: number
  optionalCount: number
  seasoningCount: number
  mainMatchedCount: number
  optionalMatchedCount: number
  seasoningMatchedCount: number
  usedUserMainCount: number
  missingMainCount: number
  maxTimeMinutes?: number
  maxDifficulty?: RecipeDifficulty
  preferenceBonus?: number
}): number {
  if (params.selectedMainCount === 0) {
    return hotScore(params.recipe)
  }

  const mainCoverage = ratio(params.mainMatchedCount, params.mainCount)
  const userUsageRate = ratio(params.usedUserMainCount, params.selectedMainCount)
  const optionalCoverage = ratio(params.optionalMatchedCount, params.optionalCount)
  const seasoningCoverage = ratio(params.seasoningMatchedCount, params.seasoningCount)
  const allMainBonus = params.mainCount > 0 && params.missingMainCount === 0 ? 8 : 0
  const time = params.recipe.timeMinutes
  const timeScore = time <= 15 ? 5 : time <= 30 ? 3 : 1
  const difficultyScore = params.recipe.difficulty === 'easy' ? 4 : params.recipe.difficulty === 'medium' ? 2 : 1
  const recipeScore = (params.recipe.score / 5) * 5

  return clampScore(
    mainCoverage * 58
    + userUsageRate * 16
    + optionalCoverage * 5
    + seasoningCoverage * 2
    + allMainBonus
    + timeScore
    + difficultyScore
    + recipeScore
    + (params.preferenceBonus || 0)
  )
}

function buildReason(params: {
  selectedMainCount: number
  mainMatchedCount: number
  mainCount: number
  optionalMatchedCount: number
  missingMainIngredientIds: string[]
  matchRate: number
}): string {
  if (params.selectedMainCount === 0) {
    return '主厨推荐，可作为今日菜单的灵感。'
  }

  if (params.missingMainIngredientIds.length === 0) {
    return params.optionalMatchedCount > 0
      ? `主要食材全部匹配，还命中 ${params.optionalMatchedCount} 种加分食材。`
      : '主要食材全部匹配，可以直接安排。'
  }

  return `已匹配 ${params.mainMatchedCount}/${params.mainCount} 种主要食材，匹配度 ${params.matchRate}%。`
}

export function calculateRecommendation(
  recipe: Recipe,
  selectedIngredientIds: string[],
  options: RecommendationScoreOptions = {}
): RecipeRecommendation {
  const selectedIds = normalizeIds(selectedIngredientIds)
  const selectedSet = new Set(selectedIds)
  const selectedMainIds = selectedIds.filter((id) => !isSeasoningId(id))
  const mainIds = recipeMainIngredientIds(recipe)
  const optionalIds = recipeOptionalIngredientIds(recipe)
  const seasoningIds = recipeSeasoningIds(recipe)
  const allNonSeasoningIds = normalizeIds([...mainIds, ...optionalIds])
  const matchedMainIngredientIds = getMatchedIds(mainIds, selectedSet)
  const matchedOptionalIngredientIds = getMatchedIds(optionalIds, selectedSet)
  const matchedSeasoningIds = getMatchedIds(seasoningIds, selectedSet)
  const usedUserMainIds = selectedMainIds.filter((id) => allNonSeasoningIds.includes(id))
  const matchedIngredientIds = normalizeIds([
    ...matchedMainIngredientIds,
    ...matchedOptionalIngredientIds,
    ...matchedSeasoningIds
  ])
  const missingRequiredIngredientIds = getMissingIds(mainIds, selectedSet)
  const missingSeasoningIds = getMissingIds(seasoningIds, selectedSet)
  const substituteSuggestions = getSubstituteSuggestions(
    [...missingRequiredIngredientIds, ...missingSeasoningIds],
    options
  )
  const ownedSubstituteCount = substituteSuggestions.filter((suggestion) => (
    missingRequiredIngredientIds.includes(suggestion.missingIngredientId)
    && hasOwnedSubstitute(suggestion, selectedIds)
  )).length
  const matchRate = calculateMatchRate({
    mainMatchedCount: matchedMainIngredientIds.length,
    mainCount: mainIds.length,
    optionalMatchedCount: matchedOptionalIngredientIds.length,
    optionalCount: optionalIds.length,
    usedUserMainCount: usedUserMainIds.length,
    selectedMainCount: selectedMainIds.length
  })
  const baseMatchScore = calculateMatchScore({
    recipe,
    selectedMainCount: selectedMainIds.length,
    mainCount: mainIds.length,
    optionalCount: optionalIds.length,
    seasoningCount: seasoningIds.length,
    mainMatchedCount: matchedMainIngredientIds.length,
    optionalMatchedCount: matchedOptionalIngredientIds.length,
    seasoningMatchedCount: matchedSeasoningIds.length,
    usedUserMainCount: usedUserMainIds.length,
    missingMainCount: missingRequiredIngredientIds.length,
    maxTimeMinutes: options.maxTimeMinutes,
    maxDifficulty: options.maxDifficulty,
    preferenceBonus: preferenceScore(recipe, options)
  })
  const expiring = expiryScore(recipe, options)
  const matchScore = clampScore(baseMatchScore + expiring.score + Math.min(8, ownedSubstituteCount * 4))
  const baseReason = buildReason({
    selectedMainCount: selectedMainIds.length,
    mainMatchedCount: matchedMainIngredientIds.length,
    mainCount: mainIds.length,
    optionalMatchedCount: matchedOptionalIngredientIds.length,
    missingMainIngredientIds: missingRequiredIngredientIds,
    matchRate
  })

  return {
    recipe,
    matchScore,
    matchRate,
    matchedIngredientIds,
    missingRequiredIngredientIds,
    missingSeasoningIds,
    substituteSuggestions,
    reason: expiring.reason || baseReason,
    signals: expiring.score > 0
      ? [{
        type: 'expiring-pantry',
        score: expiring.score,
        reason: expiring.reason
      }]
      : undefined,
    source: 'rule'
  }
}

function mainMatchedCount(item: RecipeRecommendation): number {
  return recipeMainIngredientIds(item.recipe).length - item.missingRequiredIngredientIds.length
}

function coverageRate(item: RecipeRecommendation): number {
  return ratio(mainMatchedCount(item), recipeMainIngredientIds(item.recipe).length)
}

function substitutableMissingCount(item: RecipeRecommendation): number {
  return item.substituteSuggestions.filter((suggestion) => (
    item.missingRequiredIngredientIds.includes(suggestion.missingIngredientId)
  )).length
}

function compareRecommendation(a: RecipeRecommendation, b: RecipeRecommendation): number {
  const aFull = a.missingRequiredIngredientIds.length === 0
  const bFull = b.missingRequiredIngredientIds.length === 0

  if (aFull !== bFull) {
    return aFull ? -1 : 1
  }

  const substitutionGap = substitutableMissingCount(b) - substitutableMissingCount(a)
  if (substitutionGap !== 0) {
    return substitutionGap
  }

  const mainMatchedGap = mainMatchedCount(b) - mainMatchedCount(a)
  if (mainMatchedGap !== 0) {
    return mainMatchedGap
  }

  const coverageGap = coverageRate(b) - coverageRate(a)
  if (coverageGap !== 0) {
    return coverageGap
  }

  const scoreGap = b.matchScore - a.matchScore
  if (scoreGap !== 0) {
    return scoreGap
  }

  const rateGap = b.matchRate - a.matchRate
  if (rateGap !== 0) {
    return rateGap
  }

  const recipeScoreGap = b.recipe.score - a.recipe.score
  if (recipeScoreGap !== 0) {
    return recipeScoreGap
  }

  const timeGap = a.recipe.timeMinutes - b.recipe.timeMinutes
  if (timeGap !== 0) {
    return timeGap
  }

  return a.recipe.id.localeCompare(b.recipe.id)
}

export function sortRecommendations(items: RecipeRecommendation[]): RecipeRecommendation[] {
  return [...items].sort(compareRecommendation)
}

export function recommendRecipes(recipes: Recipe[], input: RecommendInput): RecipeRecommendation[] {
  const normalizedInput = normalizeInput(input)
  const recommendations = recipes
    .filter((recipe) => isRecipeEligible(recipe, normalizedInput))
    .map((recipe) => calculateRecommendation(recipe, normalizedInput.ingredientIds, {
      maxTimeMinutes: normalizedInput.maxTimeMinutes,
      maxDifficulty: normalizedInput.maxDifficulty,
      dislikedIngredientIds: Array.from(normalizedInput.dislikedIngredientSet),
      dislikedIngredients: Array.from(normalizedInput.dislikedIngredientNameSet),
      allergenTags: Array.from(normalizedInput.allergenTagSet),
      availableTools: normalizedInput.availableToolSet
        ? Array.from(normalizedInput.availableToolSet)
        : undefined,
      tasteTags: Array.from(normalizedInput.tasteTagSet),
      dietTypes: Array.from(normalizedInput.dietTypeSet),
      commonIngredientIds: Array.from(normalizedInput.commonIngredientSet),
      familySize: normalizedInput.familySize,
      recentRecipeIds: Array.from(normalizedInput.recentRecipeSet),
      pantryItems: normalizedInput.pantryItems,
      ingredientWeights: normalizedInput.ingredientWeights,
      recipeTagWeights: normalizedInput.recipeTagWeights,
      tasteSignalWeights: normalizedInput.tasteSignalWeights
    }))

  if (normalizedInput.mainIngredientIds.length === 0 && normalizedInput.ingredientIds.length > 0) {
    return []
  }

  if (normalizedInput.mainIngredientIds.length === 0) {
    return [...recommendations].sort((a, b) => {
      const expiryGap = (b.signals?.find((signal) => signal.type === 'expiring-pantry')?.score || 0)
        - (a.signals?.find((signal) => signal.type === 'expiring-pantry')?.score || 0)
      const hotGap = hotScore(b.recipe) - hotScore(a.recipe)
      const preferenceGap = preferenceScore(b.recipe, input) - preferenceScore(a.recipe, input)
      if (expiryGap !== 0) {
        return expiryGap
      }

      if (preferenceGap !== 0) {
        return preferenceGap
      }

      if (hotGap !== 0) {
        return hotGap
      }

      return a.recipe.id.localeCompare(b.recipe.id)
    })
  }

  return sortRecommendations(
    recommendations.filter((item) => (
      mainMatchedCount(item) > 0
      || item.substituteSuggestions.some((suggestion) => (
        item.missingRequiredIngredientIds.includes(suggestion.missingIngredientId)
        && hasOwnedSubstitute(suggestion, normalizedInput.ingredientIds)
      ))
    ))
  )
}
