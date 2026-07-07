export type RecipeDifficulty = 'easy' | 'medium' | 'hard'

export type RecipeHeat = 'none' | 'low' | 'medium' | 'high'

export type RecipeCategory =
  | 'quick'
  | 'home'
  | 'rice_killer'
  | 'soup'
  | 'breakfast'
  | 'staple'
  | 'vegetarian'
  | 'seafood'
  | 'light'
  | 'air_fryer'

export interface RecipeIngredientAmount {
  ingredientId: string
  name: string
  amount: string
 }

export interface RecipeStep {
  order: number
  text: string
  heat: RecipeHeat
  timerSeconds: number
  tips: string
  image: string
}

export interface Recipe {
  id: string
  name: string
  description: string
  image: string
  ingredientIds: string[]
  mainIngredientIds: string[]
  cookTime: number
  rating: number
  category: RecipeCategory
  tags: string[]
  timeMinutes: number
  difficulty: RecipeDifficulty
  servings: number
  score: number
  cookedCount: number
  requiredIngredientIds: string[]
  optionalIngredientIds: string[]
  seasoningIds: string[]
  ingredients: RecipeIngredientAmount[]
  steps: RecipeStep[]
  requiredTools: string[]
  allergenTags: string[]
}
