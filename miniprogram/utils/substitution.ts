import { mockIngredients } from '../mock/ingredients'
import { localSubstitutionRules, type LocalSubstitutionOption } from '../mock/substitutions'
import type { RecipeSubstitution } from '../models/substitution'
import type { UserPreference } from '../models/user'

const ingredientById = new Map(mockIngredients.map((ingredient) => [ingredient.id, ingredient]))

function normalizeText(value: string): string {
  return value.trim().toLowerCase()
}

function isBlockedIngredient(
  ingredientId: string,
  allergenTags: Set<string>,
  dislikedIds: Set<string>,
  dislikedNames: Set<string>
): boolean {
  const ingredient = ingredientById.get(ingredientId)

  if (
    !ingredient
    || dislikedIds.has(ingredientId)
    || dislikedNames.has(normalizeText(ingredient.name))
    || ingredient.aliases.some((alias) => dislikedNames.has(normalizeText(alias)))
  ) {
    return true
  }

  return ingredient.allergenTags.some((tag) => allergenTags.has(normalizeText(tag)))
}

function optionIsSafe(
  option: LocalSubstitutionOption,
  allergenTags: Set<string>,
  dislikedIds: Set<string>,
  dislikedNames: Set<string>
): boolean {
  return option.ingredientIds.every((id) => !isBlockedIngredient(id, allergenTags, dislikedIds, dislikedNames))
}

export function getSubstituteSuggestions(
  missingIngredientIds: string[],
  preference: UserPreference = {}
): RecipeSubstitution[] {
  const missingSet = new Set(missingIngredientIds)
  const allergenTags = new Set((preference.allergenTags || []).map(normalizeText))
  const dislikedIds = new Set(preference.dislikedIngredientIds || [])
  const dislikedNames = new Set((preference.dislikedIngredients || []).map(normalizeText))

  return localSubstitutionRules
    .filter((rule) => missingSet.has(rule.missingIngredientId))
    .map((rule): RecipeSubstitution | null => {
      const safeOptions = rule.options.filter((option) => optionIsSafe(
        option,
        allergenTags,
        dislikedIds,
        dislikedNames
      ))

      if (safeOptions.length === 0 || (rule.mode === 'all' && safeOptions.length !== rule.options.length)) {
        return null
      }

      return {
        missingIngredientId: rule.missingIngredientId,
        missingIngredientName: rule.missingIngredientName,
        substituteIngredientIds: Array.from(new Set(safeOptions.flatMap((option) => option.ingredientIds))),
        substituteText: safeOptions.map((option) => option.text).join(rule.mode === 'all' ? ' + ' : ' / '),
        explanation: rule.explanation,
        impact: rule.impact,
        source: 'local',
        risk: rule.risk
      }
    })
    .filter((item): item is RecipeSubstitution => Boolean(item))
}

export function hasOwnedSubstitute(
  suggestion: RecipeSubstitution,
  ownedIngredientIds: string[]
): boolean {
  const ownedSet = new Set(ownedIngredientIds)
  return suggestion.substituteIngredientIds.length > 0
    && suggestion.substituteIngredientIds.some((id) => ownedSet.has(id))
}

export function substitutionChefSummary(suggestion: RecipeSubstitution): string {
  return `缺少${suggestion.missingIngredientName}时，可用${suggestion.substituteText}；${suggestion.impact}`
}

export function filterSafeSubstituteSuggestions(
  suggestions: RecipeSubstitution[],
  missingIngredientIds: string[],
  preference: UserPreference = {}
): RecipeSubstitution[] {
  const missingSet = new Set(missingIngredientIds)
  const allergenTags = new Set((preference.allergenTags || []).map(normalizeText))
  const dislikedIds = new Set(preference.dislikedIngredientIds || [])
  const dislikedNames = new Set((preference.dislikedIngredients || []).map(normalizeText))

  return suggestions.filter((suggestion) => {
    if (!missingSet.has(suggestion.missingIngredientId) || !suggestion.substituteText.trim()) {
      return false
    }

    if (suggestion.substituteIngredientIds.length === 0) {
      return suggestion.substituteText.includes('不使用')
    }

    const allIdsAreSafe = suggestion.substituteIngredientIds.every((id) => !isBlockedIngredient(
      id,
      allergenTags,
      dislikedIds,
      dislikedNames
    ))

    if (!allIdsAreSafe) {
      return false
    }

    const substituteText = normalizeText(suggestion.substituteText)
    const allIdsAreNamed = suggestion.substituteIngredientIds.every((id) => {
      const ingredient = ingredientById.get(id)
      if (!ingredient) {
        return false
      }

      return [ingredient.name, ...ingredient.aliases]
        .some((name) => substituteText.includes(normalizeText(name)))
    })

    if (!allIdsAreNamed) {
      return false
    }

    return !mockIngredients.some((ingredient) => (
      [ingredient.name, ...ingredient.aliases]
        .some((name) => normalizeText(name).length > 1 && substituteText.includes(normalizeText(name)))
      && isBlockedIngredient(ingredient.id, allergenTags, dislikedIds, dislikedNames)
    ))
  }).map((suggestion) => ({
    ...suggestion,
    missingIngredientName: ingredientById.get(suggestion.missingIngredientId)?.name
      || suggestion.missingIngredientName,
    source: 'ai'
  }))
}
