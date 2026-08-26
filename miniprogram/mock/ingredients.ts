import type {
  AllergenTag,
  Ingredient,
  IngredientCategory,
  IngredientCategoryId
} from '../models/ingredient'

type IngredientInput = Omit<Ingredient, 'image' | 'searchableText'> & {
  image?: string
}

function createIngredient(input: IngredientInput): Ingredient {
  return {
    ...input,
    image: input.image || '/assets/images/recipe-placeholder.png',
    searchableText: [input.name, ...input.aliases, input.id].join(' ').toLowerCase()
  }
}

function item(
  id: string,
  name: string,
  categoryId: IngredientCategoryId,
  icon: string,
  options: {
    aliases?: string[]
    isCommon?: boolean
    isSeasoning?: boolean
    allergenTags?: AllergenTag[]
  } = {}
): Ingredient {
  return createIngredient({
    id,
    name,
    aliases: options.aliases || [],
    categoryId,
    icon,
    isCommon: options.isCommon || categoryId === 'common',
    isSeasoning: options.isSeasoning || categoryId === 'seasoning',
    allergenTags: options.allergenTags || []
  })
}

export const ingredientCategories: IngredientCategory[] = [
  { id: 'common', name: '常用食材' },
  { id: 'leafy', name: '叶菜类' },
  { id: 'root', name: '根茎类' },
  { id: 'gourd_fruit_veg', name: '瓜果蔬菜' },
  { id: 'mushroom', name: '菌菇类' },
  { id: 'pork', name: '猪肉类' },
  { id: 'beef_lamb', name: '牛羊肉类' },
  { id: 'poultry', name: '禽肉类' },
  { id: 'seafood', name: '水产海鲜' },
  { id: 'egg_dairy', name: '蛋奶类' },
  { id: 'soy', name: '豆制品' },
  { id: 'grain', name: '主食谷物' },
  { id: 'dry_frozen', name: '干货速冻' },
  { id: 'seasoning', name: '调味料' },
  { id: 'fruit', name: '水果' }
]

export const mockIngredients: Ingredient[] = [
  item('ing_egg', '鸡蛋', 'common', '🥚', {
    aliases: ['土鸡蛋', '鸡蛋液'],
    allergenTags: ['egg']
  }),
  item('ing_tomato', '西红柿', 'common', '🍅', {
    aliases: ['番茄', '洋柿子']
  }),
  item('ing_potato', '马铃薯', 'common', '🥔', {
    aliases: ['土豆', '洋芋']
  }),
  item('ing_carrot', '胡萝卜', 'common', '🥕', {
    aliases: ['红萝卜']
  }),
  item('ing_bok_choy', '青菜', 'common', '🥬', {
    aliases: ['上海青', '小白菜', '油菜']
  }),
  item('ing_pork_belly', '五花肉', 'common', '🥓', {
    aliases: ['三层肉']
  }),
  item('ing_chicken_breast', '鸡胸肉', 'common', '🍗', {
    aliases: ['鸡脯肉']
  }),
  item('ing_rice', '大米', 'common', '🍚', {
    aliases: ['米饭', '白米饭']
  }),
  item('ing_noodle', '面条', 'common', '🍜', {
    aliases: ['挂面', '鲜面条'],
    allergenTags: ['gluten']
  }),
  item('ing_tofu', '豆腐', 'common', '◻️', {
    aliases: ['嫩豆腐', '南豆腐'],
    allergenTags: ['soy']
  }),
  item('ing_green_onion', '香葱', 'common', '🌿', {
    aliases: ['小葱', '葱'],
    isSeasoning: true
  }),
  item('ing_scallion', '大葱', 'common', '🌿', {
    aliases: ['葱白', '京葱'],
    isSeasoning: true
  }),
  item('ing_garlic', '大蒜', 'common', '🧄', {
    aliases: ['蒜', '蒜瓣'],
    isSeasoning: true
  }),

  item('ing_spinach', '菠菜', 'leafy', '🥬', { aliases: ['赤根菜'] }),
  item('ing_lettuce', '生菜', 'leafy', '🥬', { aliases: ['叶用莴苣'] }),
  item('ing_cabbage', '卷心菜', 'leafy', '🥬', { aliases: ['包菜', '圆白菜'] }),
  item('ing_napa_cabbage', '大白菜', 'leafy', '🥬', { aliases: ['白菜'] }),
  item('ing_coriander', '香菜', 'leafy', '🌿', { aliases: ['芫荽'], isSeasoning: true }),
  item('ing_celery', '芹菜', 'leafy', '🌿', { aliases: ['西芹'] }),
  item('ing_water_spinach', '空心菜', 'leafy', '🥬', { aliases: ['蕹菜'] }),
  item('ing_chrysanthemum_greens', '茼蒿', 'leafy', '🥬', { aliases: ['蓬蒿菜'] }),
  item('ing_broccoli', '西兰花', 'leafy', '🥦', { aliases: ['青花菜'] }),

  item('ing_lotus_root', '莲藕', 'root', '🪷', { aliases: ['藕'] }),
  item('ing_white_radish', '白萝卜', 'root', '⚪', { aliases: ['萝卜'] }),
  item('ing_yam', '山药', 'root', '🥔', { aliases: ['淮山'] }),
  item('ing_taro', '芋头', 'root', '🥔', { aliases: ['芋艿'] }),
  item('ing_sweet_potato', '红薯', 'root', '🍠', { aliases: ['地瓜', '番薯'] }),
  item('ing_onion', '洋葱', 'root', '🧅', { aliases: ['圆葱'] }),
  item('ing_bamboo_shoot', '春笋', 'root', '🎍', { aliases: ['竹笋'] }),
  item('ing_beetroot', '甜菜根', 'root', '🟣', { aliases: ['红菜头'] }),
  item('ing_ginger', '生姜', 'root', '🫚', { aliases: ['姜'], isSeasoning: true }),

  item('ing_cucumber', '黄瓜', 'gourd_fruit_veg', '🥒', { aliases: ['青瓜'] }),
  item('ing_eggplant', '茄子', 'gourd_fruit_veg', '🍆', { aliases: ['紫茄'] }),
  item('ing_green_pepper', '青椒', 'gourd_fruit_veg', '🫑', { aliases: ['菜椒'] }),
  item('ing_bell_pepper', '彩椒', 'gourd_fruit_veg', '🫑', { aliases: ['甜椒'] }),
  item('ing_zucchini', '西葫芦', 'gourd_fruit_veg', '🥒', { aliases: ['角瓜'] }),
  item('ing_winter_melon', '冬瓜', 'gourd_fruit_veg', '🍈', { aliases: ['白瓜'] }),
  item('ing_pumpkin', '南瓜', 'gourd_fruit_veg', '🎃', { aliases: ['倭瓜'] }),
  item('ing_bitter_melon', '苦瓜', 'gourd_fruit_veg', '🥒', { aliases: ['凉瓜'] }),
  item('ing_sweet_corn', '玉米', 'gourd_fruit_veg', '🌽', { aliases: ['甜玉米'] }),

  item('ing_shiitake', '香菇', 'mushroom', '🍄', { aliases: ['冬菇'], allergenTags: ['mushroom'] }),
  item('ing_enoki', '金针菇', 'mushroom', '🍄', { aliases: ['金菇'], allergenTags: ['mushroom'] }),
  item('ing_oyster_mushroom', '平菇', 'mushroom', '🍄', { aliases: ['侧耳'], allergenTags: ['mushroom'] }),
  item('ing_king_oyster_mushroom', '杏鲍菇', 'mushroom', '🍄', { aliases: ['鸡腿菇'], allergenTags: ['mushroom'] }),
  item('ing_white_mushroom', '口蘑', 'mushroom', '🍄', { aliases: ['白蘑菇'], allergenTags: ['mushroom'] }),
  item('ing_wood_ear', '木耳', 'mushroom', '🍄', { aliases: ['黑木耳'], allergenTags: ['mushroom'] }),
  item('ing_tremella', '银耳', 'mushroom', '🍄', { aliases: ['白木耳'], allergenTags: ['mushroom'] }),

  item('ing_pork_tenderloin', '猪里脊', 'pork', '🥩', { aliases: ['里脊肉'] }),
  item('ing_minced_pork', '猪肉末', 'pork', '🥩', { aliases: ['肉末', '猪肉馅'] }),
  item('ing_pork_ribs', '排骨', 'pork', '🍖', { aliases: ['猪排骨'] }),
  item('ing_pork_shoulder', '梅花肉', 'pork', '🥩', { aliases: ['猪肩肉'] }),
  item('ing_pork_hock', '猪蹄', 'pork', '🍖', { aliases: ['猪脚'] }),
  item('ing_ham', '火腿', 'pork', '🥓', { aliases: ['火腿片'] }),
  item('ing_bacon', '培根', 'pork', '🥓', { aliases: ['烟肉'] }),

  item('ing_beef', '牛肉', 'beef_lamb', '🥩', { aliases: ['牛腿肉'] }),
  item('ing_beef_brisket', '牛腩', 'beef_lamb', '🥩', { aliases: ['牛肋条'] }),
  item('ing_beef_roll', '牛肉卷', 'beef_lamb', '🥩', { aliases: ['肥牛卷'] }),
  item('ing_beef_tenderloin', '牛里脊', 'beef_lamb', '🥩', { aliases: ['牛柳'] }),
  item('ing_lamb_roll', '羊肉卷', 'beef_lamb', '🥩', { aliases: ['肥羊卷'] }),
  item('ing_lamb_chop', '羊排', 'beef_lamb', '🍖', { aliases: ['羊肋排'] }),
  item('ing_lamb_leg', '羊腿肉', 'beef_lamb', '🥩', { aliases: ['羊腿'] }),
  item('ing_beef_meatball', '牛肉丸', 'beef_lamb', '🥩', { aliases: ['牛丸'] }),

  item('ing_chicken_thigh', '鸡腿肉', 'poultry', '🍗', { aliases: ['去骨鸡腿'] }),
  item('ing_chicken_wing', '鸡翅', 'poultry', '🍗', { aliases: ['鸡中翅'] }),
  item('ing_chicken_drumstick', '鸡腿', 'poultry', '🍗', { aliases: ['琵琶腿'] }),
  item('ing_whole_chicken', '整鸡', 'poultry', '🐔', { aliases: ['土鸡'] }),
  item('ing_duck', '鸭肉', 'poultry', '🦆', { aliases: ['鸭块'] }),
  item('ing_duck_breast', '鸭胸肉', 'poultry', '🦆', { aliases: ['鸭胸'] }),
  item('ing_chicken_gizzard', '鸡胗', 'poultry', '🍗', { aliases: ['鸡肫'] }),

  item('ing_shrimp', '虾仁', 'seafood', '🍤', {
    aliases: ['去壳虾', '虾肉'],
    allergenTags: ['seafood', 'shellfish']
  }),
  item('ing_prawn', '大虾', 'seafood', '🦐', {
    aliases: ['明虾', '基围虾'],
    allergenTags: ['seafood', 'shellfish']
  }),
  item('ing_fish_fillet', '鱼片', 'seafood', '🐟', {
    aliases: ['鱼肉片'],
    allergenTags: ['seafood']
  }),
  item('ing_salmon', '三文鱼', 'seafood', '🐟', {
    aliases: ['鲑鱼'],
    allergenTags: ['seafood']
  }),
  item('ing_cod', '鳕鱼', 'seafood', '🐟', {
    aliases: ['银鳕鱼'],
    allergenTags: ['seafood']
  }),
  item('ing_squid', '鱿鱼', 'seafood', '🦑', {
    aliases: ['鲜鱿'],
    allergenTags: ['seafood', 'shellfish']
  }),
  item('ing_clam', '蛤蜊', 'seafood', '🐚', {
    aliases: ['花蛤'],
    allergenTags: ['seafood', 'shellfish']
  }),
  item('ing_crab', '螃蟹', 'seafood', '🦀', {
    aliases: ['蟹'],
    allergenTags: ['seafood', 'shellfish']
  }),
  item('ing_scallop', '扇贝', 'seafood', '🐚', {
    aliases: ['干贝鲜贝'],
    allergenTags: ['seafood', 'shellfish']
  }),
  item('ing_oyster', '生蚝', 'seafood', '🦪', {
    aliases: ['牡蛎'],
    allergenTags: ['seafood', 'shellfish']
  }),

  item('ing_duck_egg', '鸭蛋', 'egg_dairy', '🥚', { aliases: ['咸鸭蛋'], allergenTags: ['egg'] }),
  item('ing_quail_egg', '鹌鹑蛋', 'egg_dairy', '🥚', { aliases: ['鹑蛋'], allergenTags: ['egg'] }),
  item('ing_milk', '牛奶', 'egg_dairy', '🥛', { aliases: ['鲜奶'], allergenTags: ['dairy'] }),
  item('ing_cheese', '芝士', 'egg_dairy', '🧀', { aliases: ['奶酪'], allergenTags: ['dairy'] }),
  item('ing_yogurt', '酸奶', 'egg_dairy', '🥛', { aliases: ['优格'], allergenTags: ['dairy'] }),
  item('ing_butter', '黄油', 'egg_dairy', '🧈', { aliases: ['牛油'], allergenTags: ['dairy'] }),

  item('ing_dried_tofu', '香干', 'soy', '◻️', { aliases: ['豆干'], allergenTags: ['soy'] }),
  item('ing_tofu_skin', '豆皮', 'soy', '◻️', { aliases: ['千张', '干豆腐'], allergenTags: ['soy'] }),
  item('ing_firm_tofu', '老豆腐', 'soy', '◻️', { aliases: ['北豆腐'], allergenTags: ['soy'] }),
  item('ing_soy_sprout', '黄豆芽', 'soy', '🌱', { aliases: ['豆芽'], allergenTags: ['soy'] }),
  item('ing_soybean', '黄豆', 'soy', '🫘', { aliases: ['大豆'], allergenTags: ['soy'] }),
  item('ing_unsweetened_soy_milk', '无糖豆浆', 'soy', '🥛', { aliases: ['豆浆', '无糖豆奶'], allergenTags: ['soy'] }),
  item('ing_qianye_tofu', '千页豆腐', 'soy', '◻️', { aliases: ['千叶豆腐'], allergenTags: ['soy'] }),

  item('ing_flour', '面粉', 'grain', '🌾', { aliases: ['小麦粉'], allergenTags: ['gluten'] }),
  item('ing_rice_noodle', '米粉', 'grain', '🍜', { aliases: ['米线'] }),
  item('ing_vermicelli', '粉丝', 'grain', '🍜', { aliases: ['龙口粉丝'] }),
  item('ing_oats', '燕麦', 'grain', '🌾', { aliases: ['燕麦片'], allergenTags: ['gluten'] }),
  item('ing_bread', '面包', 'grain', '🍞', { aliases: ['吐司'], allergenTags: ['gluten'] }),
  item('ing_bun', '馒头', 'grain', '🍞', { aliases: ['白馒头'], allergenTags: ['gluten'] }),
  item('ing_dumpling_wrapper', '饺子皮', 'grain', '🥟', { aliases: ['水饺皮'], allergenTags: ['gluten'] }),
  item('ing_glutinous_rice', '糯米', 'grain', '🍚', { aliases: ['江米'] }),
  item('ing_millet', '小米', 'grain', '🌾', { aliases: ['粟米'] }),

  item('ing_frozen_dumpling', '速冻水饺', 'dry_frozen', '🥟', { aliases: ['冻饺子'], allergenTags: ['gluten'] }),
  item('ing_frozen_wonton', '速冻馄饨', 'dry_frozen', '🥟', { aliases: ['冻馄饨'], allergenTags: ['gluten'] }),
  item('ing_lap_cheong', '腊肠', 'dry_frozen', '🌭', { aliases: ['广式腊肠'] }),
  item('ing_dried_shrimp', '虾皮', 'dry_frozen', '🦐', {
    aliases: ['海米'],
    allergenTags: ['seafood', 'shellfish']
  }),
  item('ing_dried_chili', '干辣椒', 'dry_frozen', '🌶️', { aliases: ['辣椒干'], isSeasoning: true }),
  item('ing_peanut', '花生', 'dry_frozen', '🥜', { aliases: ['花生米'], allergenTags: ['peanut'] }),
  item('ing_fermented_black_bean', '豆豉', 'dry_frozen', '🫘', {
    aliases: ['豉汁'],
    isSeasoning: true,
    allergenTags: ['soy']
  }),
  item('ing_pickled_mustard', '榨菜', 'dry_frozen', '🥬', { aliases: ['榨菜丝'] }),
  item('ing_seaweed', '紫菜', 'dry_frozen', '🌊', { aliases: ['海苔'], allergenTags: ['seafood'] }),

  item('ing_cooking_oil', '食用油', 'seasoning', '🫙', { aliases: ['植物油', '色拉油'] }),
  item('ing_olive_oil', '橄榄油', 'seasoning', '🫒', { aliases: ['初榨橄榄油'] }),
  item('ing_salt', '盐', 'seasoning', '🧂', { aliases: ['食盐'] }),
  item('ing_sugar', '白糖', 'seasoning', '🍬', { aliases: ['糖'] }),
  item('ing_soy_sauce', '生抽', 'seasoning', '🫙', { aliases: ['酱油'], allergenTags: ['soy', 'gluten'] }),
  item('ing_dark_soy_sauce', '老抽', 'seasoning', '🫙', { aliases: ['红烧酱油'], allergenTags: ['soy', 'gluten'] }),
  item('ing_oyster_sauce', '蚝油', 'seasoning', '🫙', { aliases: ['蚝汁'], allergenTags: ['seafood', 'shellfish'] }),
  item('ing_vinegar', '香醋', 'seasoning', '🫙', { aliases: ['醋', '陈醋'] }),
  item('ing_cooking_wine', '料酒', 'seasoning', '🫙', { aliases: ['黄酒'] }),
  item('ing_sesame_oil', '香油', 'seasoning', '🫙', {
    aliases: ['芝麻油'],
    allergenTags: ['sesame']
  }),
  item('ing_chili_oil', '辣椒油', 'seasoning', '🌶️', { aliases: ['红油'] }),
  item('ing_cornstarch', '淀粉', 'seasoning', '🥣', { aliases: ['生粉', '玉米淀粉'] }),
  item('ing_honey', '蜂蜜', 'seasoning', '🍯', { aliases: ['蜜糖'] }),
  item('ing_sweetener', '代糖', 'seasoning', '◇', { aliases: ['甜味剂', '赤藓糖醇'] }),
  item('ing_black_pepper', '黑胡椒', 'seasoning', '⚫', { aliases: ['黑椒'] }),
  item('ing_five_spice', '五香粉', 'seasoning', '🥣', { aliases: ['五香料'] }),
  item('ing_cumin', '孜然', 'seasoning', '🥣', { aliases: ['孜然粉'] }),
  item('ing_doubanjiang', '豆瓣酱', 'seasoning', '🌶️', { aliases: ['郫县豆瓣'], allergenTags: ['soy'] }),
  item('ing_peppercorn', '花椒', 'seasoning', '🔴', { aliases: ['青花椒'] }),
  item('ing_hotpot_base', '火锅底料', 'seasoning', '🌶️', { aliases: ['麻辣底料'], allergenTags: ['soy'] }),

  item('ing_apple', '苹果', 'fruit', '🍎', { aliases: ['红富士'] }),
  item('ing_banana', '香蕉', 'fruit', '🍌', { aliases: ['蕉'] }),
  item('ing_orange', '橙子', 'fruit', '🍊', { aliases: ['甜橙'] }),
  item('ing_strawberry', '草莓', 'fruit', '🍓', { aliases: ['士多啤梨'] }),
  item('ing_blueberry', '蓝莓', 'fruit', '🫐', { aliases: ['蓝梅'] }),
  item('ing_lemon', '柠檬', 'fruit', '🍋', { aliases: ['黄柠檬'] }),
  item('ing_avocado', '牛油果', 'fruit', '🥑', { aliases: ['鳄梨'] }),
  item('ing_pear', '梨', 'fruit', '🍐', { aliases: ['雪梨'] })
]
