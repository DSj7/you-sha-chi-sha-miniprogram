export type IngredientCategoryId =
  | 'common'
  | 'leafy'
  | 'root'
  | 'gourd_fruit_veg'
  | 'mushroom'
  | 'pork'
  | 'beef_lamb'
  | 'poultry'
  | 'seafood'
  | 'egg_dairy'
  | 'soy'
  | 'grain'
  | 'dry_frozen'
  | 'seasoning'
  | 'fruit'

export type AllergenTag =
  | 'egg'
  | 'dairy'
  | 'soy'
  | 'seafood'
  | 'shellfish'
  | 'gluten'
  | 'peanut'
  | 'sesame'
  | 'mushroom'

export interface IngredientCategory {
  id: IngredientCategoryId
  name: string
}

export interface Ingredient {
  id: string
  name: string
  aliases: string[]
  categoryId: IngredientCategoryId
  icon: string
  image: string
  isCommon: boolean
  isSeasoning: boolean
  allergenTags: AllergenTag[]
  searchableText: string
}
