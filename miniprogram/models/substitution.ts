export type RecipeSubstitutionSource = 'local' | 'ai'
export type RecipeSubstitutionRisk = 'low' | 'medium' | 'high'

export interface RecipeSubstitutionConstraints {
  excludedAllergenTags?: string[]
  excludedPreferenceTags?: string[]
  notes?: string[]
}

export interface RecipeSubstitution {
  missingIngredientId: string
  missingIngredientName: string
  substituteIngredientIds: string[]
  substituteText: string
  explanation: string
  impact: string
  source: RecipeSubstitutionSource
  risk: RecipeSubstitutionRisk
  constraints?: RecipeSubstitutionConstraints

  /** AI 生成菜谱旧协议兼容字段；新推荐链路不再依赖这些字段。 */
  ingredientId?: string
  ingredientName?: string
  substituteIngredientId?: string
  substituteName?: string
  note?: string
  ratioText?: string
}
