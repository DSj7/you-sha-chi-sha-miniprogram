import type { Recipe, RecipeIngredientAmount, RecipeStep } from '../models/recipe'

type RecipeInput = Omit<Recipe, 'image' | 'ingredientIds' | 'mainIngredientIds' | 'cookTime' | 'rating'> & {
  image?: string
  ingredientIds?: string[]
  mainIngredientIds?: string[]
  cookTime?: number
  rating?: number
}

function amount(ingredientId: string, name: string, amountText: string): RecipeIngredientAmount {
  return {
    ingredientId,
    name,
    amount: amountText
  }
}

function step(
  order: number,
  text: string,
  heat: RecipeStep['heat'],
  timerSeconds: number,
  tips: string
): RecipeStep {
  return {
    order,
    text,
    heat,
    timerSeconds,
    tips,
    image: `/assets/steps/step-${order}.jpg`
  }
}

function createRecipe(input: RecipeInput): Recipe {
  const ingredientIds = input.ingredientIds || Array.from(new Set([
    ...input.requiredIngredientIds,
    ...input.optionalIngredientIds,
    ...input.seasoningIds
  ]))

  return {
    ...input,
    image: input.image || '/assets/images/recipe-placeholder.png',
    ingredientIds,
    mainIngredientIds: input.mainIngredientIds || input.requiredIngredientIds,
    cookTime: input.cookTime || input.timeMinutes,
    rating: input.rating || input.score
  }
}

export const mockRecipes: Recipe[] = [
  createRecipe({
    id: 'recipe_tomato_egg',
    name: '番茄炒蛋',
    description: '酸甜开胃的国民快手菜，适合拌饭也适合新手练手。',
    category: 'quick',
    tags: ['快手菜', '家常菜', '下饭菜'],
    timeMinutes: 12,
    difficulty: 'easy',
    servings: 2,
    score: 4.8,
    cookedCount: 382,
    requiredIngredientIds: ['ing_tomato', 'ing_egg'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_cooking_oil', 'ing_salt', 'ing_sugar'],
    ingredients: [
      amount('ing_tomato', '西红柿', '2个'),
      amount('ing_egg', '鸡蛋', '3个'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_sugar', '白糖', '3克')
    ],
    steps: [
      step(1, '鸡蛋打散，西红柿切块，香葱切末。', 'none', 180, '鸡蛋里可加一小勺清水，更嫩。'),
      step(2, '热锅加油，倒入蛋液炒至凝固后盛出。', 'medium', 90, '鸡蛋不要炒老，刚凝固即可。'),
      step(3, '锅中留油炒西红柿出汁，加入鸡蛋、盐和糖翻匀。', 'medium', 180, '喜欢汤汁多可加少量热水。')
    ],
    requiredTools: ['炒锅', '锅铲'],
    allergenTags: ['egg']
  }),
  createRecipe({
    id: 'recipe_sour_spicy_potato',
    name: '酸辣土豆丝',
    description: '清脆爽口的下饭菜，酸辣开胃，十分钟上桌。',
    category: 'quick',
    tags: ['快手菜', '素菜', '下饭菜'],
    timeMinutes: 10,
    difficulty: 'easy',
    servings: 2,
    score: 4.7,
    cookedCount: 418,
    requiredIngredientIds: ['ing_potato'],
    optionalIngredientIds: ['ing_green_pepper'],
    seasoningIds: ['ing_cooking_oil', 'ing_salt', 'ing_vinegar', 'ing_dried_chili'],
    ingredients: [
      amount('ing_potato', '马铃薯', '2个'),
      amount('ing_green_pepper', '青椒', '半个'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_vinegar', '香醋', '1勺'),
      amount('ing_dried_chili', '干辣椒', '2个')
    ],
    steps: [
      step(1, '土豆切细丝，用清水冲去淀粉后沥干。', 'none', 240, '冲洗后口感更脆。'),
      step(2, '热锅加油，放入干辣椒和青椒丝炒香。', 'medium', 60, '干辣椒不要炒糊。'),
      step(3, '加入土豆丝大火快炒，调入盐和香醋。', 'high', 150, '保持大火，出锅前再放醋。')
    ],
    requiredTools: ['炒锅', '刨丝器'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_garlic_bok_choy',
    name: '蒜蓉青菜',
    description: '清爽不油腻的家常素菜，保留青菜脆嫩口感。',
    category: 'vegetarian',
    tags: ['素菜', '快手菜', '家常菜'],
    timeMinutes: 8,
    difficulty: 'easy',
    servings: 2,
    score: 4.6,
    cookedCount: 296,
    requiredIngredientIds: ['ing_bok_choy'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_garlic', 'ing_cooking_oil', 'ing_salt'],
    ingredients: [
      amount('ing_bok_choy', '青菜', '300克'),
      amount('ing_garlic', '大蒜', '3瓣'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克')
    ],
    steps: [
      step(1, '青菜洗净沥干，大蒜切末。', 'none', 180, '菜叶和菜梗可分开下锅。'),
      step(2, '热锅加油爆香蒜末，先下菜梗再下菜叶。', 'high', 90, '大火快炒能保持颜色。'),
      step(3, '加盐调味，翻匀后立刻出锅。', 'high', 40, '不要久炒，避免出水。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_shrimp_scrambled_egg',
    name: '虾仁滑蛋',
    description: '蛋香细嫩，虾仁弹牙，是高蛋白的快手家常菜。',
    category: 'quick',
    tags: ['快手菜', '海鲜', '减脂餐'],
    timeMinutes: 12,
    difficulty: 'easy',
    servings: 2,
    score: 4.8,
    cookedCount: 256,
    requiredIngredientIds: ['ing_shrimp', 'ing_egg'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_cooking_oil', 'ing_salt', 'ing_cornstarch', 'ing_cooking_wine'],
    ingredients: [
      amount('ing_shrimp', '虾仁', '180克'),
      amount('ing_egg', '鸡蛋', '3个'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_cornstarch', '淀粉', '半勺'),
      amount('ing_cooking_wine', '料酒', '半勺')
    ],
    steps: [
      step(1, '虾仁用盐、料酒和淀粉抓匀，鸡蛋打散。', 'none', 240, '虾仁提前腌一下更弹。'),
      step(2, '锅中加油，虾仁炒至变色后倒入蛋液。', 'medium', 90, '蛋液下锅后先不要急着翻。'),
      step(3, '蛋液半凝固时轻推成块，撒葱花出锅。', 'low', 80, '余温会让蛋继续成熟。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['egg', 'seafood', 'shellfish']
  }),
  createRecipe({
    id: 'recipe_cucumber_salad',
    name: '凉拌黄瓜',
    description: '爽脆解腻的小凉菜，适合搭配重口味主菜。',
    category: 'quick',
    tags: ['快手菜', '素菜', '减脂餐'],
    timeMinutes: 8,
    difficulty: 'easy',
    servings: 2,
    score: 4.5,
    cookedCount: 224,
    requiredIngredientIds: ['ing_cucumber'],
    optionalIngredientIds: ['ing_coriander', 'ing_peanut'],
    seasoningIds: ['ing_garlic', 'ing_salt', 'ing_vinegar', 'ing_sesame_oil', 'ing_chili_oil'],
    ingredients: [
      amount('ing_cucumber', '黄瓜', '2根'),
      amount('ing_coriander', '香菜', '少许'),
      amount('ing_peanut', '花生', '1把'),
      amount('ing_garlic', '大蒜', '2瓣'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_vinegar', '香醋', '1勺'),
      amount('ing_sesame_oil', '香油', '半勺'),
      amount('ing_chili_oil', '辣椒油', '按喜好')
    ],
    steps: [
      step(1, '黄瓜拍裂切段，蒜切末，香菜切段。', 'none', 180, '拍黄瓜比切片更入味。'),
      step(2, '加入盐、香醋、香油和辣椒油拌匀。', 'none', 120, '先少放盐，尝味后调整。'),
      step(3, '撒上花生和香菜，冷藏片刻后食用。', 'none', 300, '冷藏 5 分钟更爽口。')
    ],
    requiredTools: ['拌菜盆'],
    allergenTags: ['peanut', 'sesame']
  }),
  createRecipe({
    id: 'recipe_mapo_tofu',
    name: '麻婆豆腐',
    description: '麻辣鲜香的经典下饭菜，豆腐嫩滑、汤汁浓郁。',
    category: 'rice_killer',
    tags: ['下饭菜', '家常菜', '豆制品'],
    timeMinutes: 18,
    difficulty: 'medium',
    servings: 2,
    score: 4.9,
    cookedCount: 512,
    requiredIngredientIds: ['ing_tofu', 'ing_minced_pork'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_doubanjiang', 'ing_peppercorn', 'ing_cooking_oil', 'ing_soy_sauce', 'ing_cornstarch'],
    ingredients: [
      amount('ing_tofu', '豆腐', '1盒'),
      amount('ing_minced_pork', '猪肉末', '100克'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_doubanjiang', '豆瓣酱', '1勺'),
      amount('ing_peppercorn', '花椒', '少许'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_cornstarch', '淀粉', '1勺')
    ],
    steps: [
      step(1, '豆腐切块，淀粉加水调成水淀粉。', 'none', 180, '豆腐可先用淡盐水泡一下。'),
      step(2, '热锅加油炒香肉末和豆瓣酱，加入清水煮开。', 'medium', 180, '豆瓣酱炒出红油更香。'),
      step(3, '下豆腐小火煮入味，淋水淀粉收汁。', 'low', 300, '轻推豆腐，避免碎掉。'),
      step(4, '撒花椒碎和葱花出锅。', 'none', 30, '花椒最后放香气更明显。')
    ],
    requiredTools: ['炒锅', '汤勺'],
    allergenTags: ['soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_dry_fried_king_oyster',
    name: '干煸杏鲍菇',
    description: '杏鲍菇干香有嚼劲，微辣鲜香，适合配米饭。',
    category: 'rice_killer',
    tags: ['下饭菜', '素菜', '家常菜'],
    timeMinutes: 18,
    difficulty: 'medium',
    servings: 2,
    score: 4.8,
    cookedCount: 382,
    requiredIngredientIds: ['ing_king_oyster_mushroom'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_cooking_oil', 'ing_salt', 'ing_dried_chili', 'ing_peppercorn', 'ing_cumin'],
    ingredients: [
      amount('ing_king_oyster_mushroom', '杏鲍菇', '3根'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_dried_chili', '干辣椒', '3个'),
      amount('ing_peppercorn', '花椒', '少许'),
      amount('ing_cumin', '孜然', '半勺')
    ],
    steps: [
      step(1, '杏鲍菇撕成条，干辣椒剪段。', 'none', 180, '手撕比刀切更容易挂味。'),
      step(2, '锅中少油煸杏鲍菇，炒至水汽减少表面微黄。', 'medium', 420, '耐心煸干是关键。'),
      step(3, '加入辣椒、花椒、盐和孜然翻香。', 'medium', 120, '调料最后放避免发苦。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['mushroom']
  }),
  createRecipe({
    id: 'recipe_braised_pork_belly',
    name: '红烧五花肉',
    description: '肥而不腻的家常硬菜，酱香浓郁，适合周末慢炖。',
    category: 'home',
    tags: ['家常菜', '下饭菜', '硬菜'],
    timeMinutes: 55,
    difficulty: 'medium',
    servings: 3,
    score: 4.9,
    cookedCount: 476,
    requiredIngredientIds: ['ing_pork_belly'],
    optionalIngredientIds: ['ing_egg'],
    seasoningIds: ['ing_ginger', 'ing_cooking_wine', 'ing_soy_sauce', 'ing_dark_soy_sauce', 'ing_sugar', 'ing_salt'],
    ingredients: [
      amount('ing_pork_belly', '五花肉', '500克'),
      amount('ing_egg', '鸡蛋', '2个'),
      amount('ing_ginger', '生姜', '4片'),
      amount('ing_cooking_wine', '料酒', '1勺'),
      amount('ing_soy_sauce', '生抽', '2勺'),
      amount('ing_dark_soy_sauce', '老抽', '半勺'),
      amount('ing_sugar', '白糖', '10克'),
      amount('ing_salt', '盐', '少许')
    ],
    steps: [
      step(1, '五花肉切块焯水，鸡蛋煮熟剥壳备用。', 'medium', 600, '焯水后冲净浮沫。'),
      step(2, '锅中炒糖色，下五花肉翻炒上色。', 'low', 240, '糖色用小火，避免发苦。'),
      step(3, '加入姜、料酒、生抽、老抽和热水炖煮。', 'low', 2400, '水量没过肉块。'),
      step(4, '放入鸡蛋，收汁至浓稠后调盐。', 'medium', 480, '收汁时注意翻动。')
    ],
    requiredTools: ['炖锅', '炒锅'],
    allergenTags: ['egg', 'soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_cola_chicken_wings',
    name: '酱香鸡翅',
    description: '甜咸适口、色泽漂亮的小朋友友好家常菜。',
    category: 'home',
    tags: ['家常菜', '下饭菜', '儿童友好'],
    timeMinutes: 30,
    difficulty: 'easy',
    servings: 2,
    score: 4.8,
    cookedCount: 438,
    requiredIngredientIds: ['ing_chicken_wing'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_ginger', 'ing_cooking_oil', 'ing_cooking_wine', 'ing_soy_sauce', 'ing_dark_soy_sauce'],
    ingredients: [
      amount('ing_chicken_wing', '鸡翅', '8只'),
      amount('ing_ginger', '生姜', '3片'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_cooking_wine', '料酒', '1勺'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_dark_soy_sauce', '老抽', '半勺')
    ],
    steps: [
      step(1, '鸡翅两面划刀，用料酒和姜片腌制。', 'none', 600, '划刀更入味。'),
      step(2, '鸡翅煎至两面金黄，加入生抽和老抽。', 'medium', 300, '先煎出油脂更香。'),
      step(3, '倒入可乐没过鸡翅，小火收至浓稠。', 'low', 1200, '收汁后颜色会更亮。')
    ],
    requiredTools: ['平底锅'],
    allergenTags: ['soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_cumin_lamb_roll',
    name: '孜然羊肉卷',
    description: '香气浓郁的快手肉菜，适合搭配米饭或卷饼。',
    category: 'rice_killer',
    tags: ['下饭菜', '快手菜', '牛羊肉'],
    timeMinutes: 15,
    difficulty: 'easy',
    servings: 2,
    score: 4.7,
    cookedCount: 231,
    requiredIngredientIds: ['ing_lamb_roll', 'ing_onion'],
    optionalIngredientIds: ['ing_coriander'],
    seasoningIds: ['ing_cooking_oil', 'ing_salt', 'ing_cumin', 'ing_dried_chili'],
    ingredients: [
      amount('ing_lamb_roll', '羊肉卷', '250克'),
      amount('ing_onion', '洋葱', '半个'),
      amount('ing_coriander', '香菜', '少许'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_cumin', '孜然', '1勺'),
      amount('ing_dried_chili', '干辣椒', '2个')
    ],
    steps: [
      step(1, '洋葱切丝，羊肉卷自然解冻。', 'none', 240, '羊肉卷不要泡水解冻。'),
      step(2, '热锅少油炒洋葱，再下羊肉卷快速翻炒。', 'high', 180, '大火能减少出水。'),
      step(3, '加盐、孜然和辣椒炒香，撒香菜出锅。', 'high', 80, '孜然最后放香味更足。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_beef_brisket_potato',
    name: '土豆炖牛腩',
    description: '软烂入味的一锅炖，土豆吸满肉汁，适合家庭晚餐。',
    category: 'home',
    tags: ['家常菜', '炖菜', '下饭菜'],
    timeMinutes: 75,
    difficulty: 'medium',
    servings: 3,
    score: 4.8,
    cookedCount: 338,
    requiredIngredientIds: ['ing_beef_brisket', 'ing_potato'],
    optionalIngredientIds: ['ing_carrot'],
    seasoningIds: ['ing_ginger', 'ing_cooking_wine', 'ing_soy_sauce', 'ing_dark_soy_sauce', 'ing_salt'],
    ingredients: [
      amount('ing_beef_brisket', '牛腩', '500克'),
      amount('ing_potato', '马铃薯', '2个'),
      amount('ing_carrot', '胡萝卜', '1根'),
      amount('ing_ginger', '生姜', '4片'),
      amount('ing_cooking_wine', '料酒', '1勺'),
      amount('ing_soy_sauce', '生抽', '2勺'),
      amount('ing_dark_soy_sauce', '老抽', '半勺'),
      amount('ing_salt', '盐', '适量')
    ],
    steps: [
      step(1, '牛腩切块焯水，土豆和胡萝卜切滚刀块。', 'medium', 600, '焯水后用温水洗净。'),
      step(2, '牛腩加姜、料酒、生抽和热水炖煮至软。', 'low', 3000, '也可用压力锅缩短时间。'),
      step(3, '加入土豆和胡萝卜继续炖，最后调盐收汁。', 'medium', 1200, '土豆后放避免煮碎。')
    ],
    requiredTools: ['炖锅'],
    allergenTags: ['soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_seaweed_egg_soup',
    name: '紫菜蛋花汤',
    description: '几分钟完成的清爽汤羹，适合搭配主食。',
    category: 'soup',
    tags: ['汤羹', '快手菜', '早餐'],
    timeMinutes: 8,
    difficulty: 'easy',
    servings: 2,
    score: 4.6,
    cookedCount: 289,
    requiredIngredientIds: ['ing_seaweed', 'ing_egg'],
    optionalIngredientIds: ['ing_dried_shrimp', 'ing_green_onion'],
    seasoningIds: ['ing_salt', 'ing_sesame_oil'],
    ingredients: [
      amount('ing_seaweed', '紫菜', '1小把'),
      amount('ing_egg', '鸡蛋', '1个'),
      amount('ing_dried_shrimp', '虾皮', '少许'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_sesame_oil', '香油', '几滴')
    ],
    steps: [
      step(1, '鸡蛋打散，紫菜撕小块。', 'none', 90, '紫菜无需久煮。'),
      step(2, '锅中水开后加入紫菜和虾皮。', 'medium', 120, '虾皮有咸味，盐少放。'),
      step(3, '淋入蛋液形成蛋花，调盐和香油。', 'low', 40, '关火前淋蛋液更嫩。')
    ],
    requiredTools: ['汤锅'],
    allergenTags: ['egg', 'seafood', 'shellfish', 'sesame']
  }),
  createRecipe({
    id: 'recipe_tomato_beef_soup',
    name: '番茄牛肉汤',
    description: '酸甜鲜美的暖胃汤，牛肉和番茄很搭。',
    category: 'soup',
    tags: ['汤羹', '家常菜', '牛羊肉'],
    timeMinutes: 45,
    difficulty: 'medium',
    servings: 3,
    score: 4.7,
    cookedCount: 198,
    requiredIngredientIds: ['ing_tomato', 'ing_beef'],
    optionalIngredientIds: ['ing_onion'],
    seasoningIds: ['ing_ginger', 'ing_salt', 'ing_cooking_wine'],
    ingredients: [
      amount('ing_tomato', '西红柿', '3个'),
      amount('ing_beef', '牛肉', '250克'),
      amount('ing_onion', '洋葱', '半个'),
      amount('ing_ginger', '生姜', '3片'),
      amount('ing_salt', '盐', '适量'),
      amount('ing_cooking_wine', '料酒', '1勺')
    ],
    steps: [
      step(1, '牛肉切薄片或小块，番茄切块。', 'none', 240, '牛肉切薄片会更快熟。'),
      step(2, '番茄炒出汁，加热水和姜片煮开。', 'medium', 360, '番茄炒软汤色更红。'),
      step(3, '放入牛肉煮熟，调盐出锅。', 'low', 300, '牛肉薄片不要久煮。')
    ],
    requiredTools: ['汤锅'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_winter_melon_ribs_soup',
    name: '冬瓜排骨汤',
    description: '清甜不腻的家常汤，适合夏天和清淡晚餐。',
    category: 'soup',
    tags: ['汤羹', '家常菜', '清淡'],
    timeMinutes: 65,
    difficulty: 'medium',
    servings: 3,
    score: 4.7,
    cookedCount: 264,
    requiredIngredientIds: ['ing_winter_melon', 'ing_pork_ribs'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_ginger', 'ing_cooking_wine', 'ing_salt'],
    ingredients: [
      amount('ing_winter_melon', '冬瓜', '500克'),
      amount('ing_pork_ribs', '排骨', '500克'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_ginger', '生姜', '4片'),
      amount('ing_cooking_wine', '料酒', '1勺'),
      amount('ing_salt', '盐', '适量')
    ],
    steps: [
      step(1, '排骨焯水洗净，冬瓜去皮切块。', 'medium', 600, '焯水能让汤更清。'),
      step(2, '排骨加姜片和热水炖至肉软。', 'low', 3000, '小火慢炖汤更清甜。'),
      step(3, '加入冬瓜煮至透明，调盐撒葱。', 'medium', 900, '冬瓜后放避免过烂。')
    ],
    requiredTools: ['汤锅'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_mushroom_chicken_soup',
    name: '菌菇鸡汤',
    description: '菌香浓郁、鸡肉鲜甜，是清淡但有满足感的一锅汤。',
    category: 'soup',
    tags: ['汤羹', '家常菜', '菌菇'],
    timeMinutes: 70,
    difficulty: 'medium',
    servings: 3,
    score: 4.8,
    cookedCount: 187,
    requiredIngredientIds: ['ing_whole_chicken', 'ing_shiitake'],
    optionalIngredientIds: ['ing_white_mushroom'],
    seasoningIds: ['ing_ginger', 'ing_cooking_wine', 'ing_salt'],
    ingredients: [
      amount('ing_whole_chicken', '整鸡', '半只'),
      amount('ing_shiitake', '香菇', '6朵'),
      amount('ing_white_mushroom', '口蘑', '6个'),
      amount('ing_ginger', '生姜', '4片'),
      amount('ing_cooking_wine', '料酒', '1勺'),
      amount('ing_salt', '盐', '适量')
    ],
    steps: [
      step(1, '鸡肉切块焯水，菌菇洗净切厚片。', 'medium', 600, '香菇可切花刀更好看。'),
      step(2, '鸡肉加姜片和热水炖煮。', 'low', 3000, '保持小火，汤更清。'),
      step(3, '加入菌菇继续煮，出锅前调盐。', 'medium', 900, '盐最后放，汤味更鲜。')
    ],
    requiredTools: ['汤锅'],
    allergenTags: ['mushroom']
  }),
  createRecipe({
    id: 'recipe_clam_tofu_soup',
    name: '蛤蜊豆腐汤',
    description: '鲜味很足的快手汤，豆腐吸收海鲜清甜。',
    category: 'soup',
    tags: ['汤羹', '海鲜', '快手菜'],
    timeMinutes: 18,
    difficulty: 'easy',
    servings: 2,
    score: 4.7,
    cookedCount: 176,
    requiredIngredientIds: ['ing_clam', 'ing_tofu'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_ginger', 'ing_salt'],
    ingredients: [
      amount('ing_clam', '蛤蜊', '300克'),
      amount('ing_tofu', '豆腐', '1盒'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_ginger', '生姜', '2片'),
      amount('ing_salt', '盐', '适量')
    ],
    steps: [
      step(1, '蛤蜊吐沙洗净，豆腐切块。', 'none', 600, '蛤蜊提前用盐水吐沙。'),
      step(2, '锅中加水和姜片煮开，放入蛤蜊。', 'medium', 180, '蛤蜊开口即可。'),
      step(3, '加入豆腐煮热，调盐撒葱。', 'low', 180, '海鲜本身有咸鲜味，盐少放。')
    ],
    requiredTools: ['汤锅'],
    allergenTags: ['seafood', 'shellfish', 'soy']
  }),
  createRecipe({
    id: 'recipe_milk_oats',
    name: '牛奶燕麦粥',
    description: '温和饱腹的早餐，几分钟就能做好。',
    category: 'breakfast',
    tags: ['早餐', '减脂餐', '主食'],
    timeMinutes: 8,
    difficulty: 'easy',
    servings: 1,
    score: 4.5,
    cookedCount: 168,
    requiredIngredientIds: ['ing_milk', 'ing_oats'],
    optionalIngredientIds: ['ing_banana', 'ing_blueberry'],
    seasoningIds: [],
    ingredients: [
      amount('ing_milk', '牛奶', '250毫升'),
      amount('ing_oats', '燕麦', '40克'),
      amount('ing_banana', '香蕉', '半根'),
      amount('ing_blueberry', '蓝莓', '少许')
    ],
    steps: [
      step(1, '牛奶和燕麦倒入小锅。', 'none', 60, '即食燕麦更省时。'),
      step(2, '小火煮至燕麦变软浓稠。', 'low', 360, '边煮边搅拌防粘底。'),
      step(3, '装碗后放香蕉片和蓝莓。', 'none', 60, '水果最后放口感更好。')
    ],
    requiredTools: ['小奶锅'],
    allergenTags: ['dairy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_avocado_egg_toast',
    name: '牛油果鸡蛋吐司',
    description: '高蛋白早餐，口感绵密清爽，适合早晨快速补能量。',
    category: 'breakfast',
    tags: ['早餐', '减脂餐', '快手菜'],
    timeMinutes: 12,
    difficulty: 'easy',
    servings: 1,
    score: 4.6,
    cookedCount: 146,
    requiredIngredientIds: ['ing_avocado', 'ing_egg', 'ing_bread'],
    optionalIngredientIds: ['ing_black_pepper'],
    seasoningIds: ['ing_salt', 'ing_black_pepper'],
    ingredients: [
      amount('ing_avocado', '牛油果', '半个'),
      amount('ing_egg', '鸡蛋', '1个'),
      amount('ing_bread', '面包', '1片'),
      amount('ing_salt', '盐', '少许'),
      amount('ing_black_pepper', '黑胡椒', '少许')
    ],
    steps: [
      step(1, '鸡蛋煮熟或煎熟，吐司烤热。', 'medium', 360, '喜欢流心蛋可缩短时间。'),
      step(2, '牛油果压成泥，加入盐和黑胡椒。', 'none', 120, '牛油果成熟后更容易压泥。'),
      step(3, '将牛油果泥和鸡蛋铺在吐司上。', 'none', 90, '可撒一点黑胡椒提香。')
    ],
    requiredTools: ['平底锅', '烤面包机'],
    allergenTags: ['egg', 'gluten']
  }),
  createRecipe({
    id: 'recipe_steamed_egg_custard',
    name: '嫩滑蒸蛋',
    description: '细腻嫩滑的早餐或儿童餐，调味简单但很舒服。',
    category: 'breakfast',
    tags: ['早餐', '家常菜', '儿童友好'],
    timeMinutes: 15,
    difficulty: 'easy',
    servings: 2,
    score: 4.7,
    cookedCount: 312,
    requiredIngredientIds: ['ing_egg'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_salt', 'ing_soy_sauce', 'ing_sesame_oil'],
    ingredients: [
      amount('ing_egg', '鸡蛋', '2个'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_salt', '盐', '1克'),
      amount('ing_soy_sauce', '生抽', '半勺'),
      amount('ing_sesame_oil', '香油', '几滴')
    ],
    steps: [
      step(1, '鸡蛋打散，加入约 1.5 倍温水和少许盐。', 'none', 120, '过筛后更细腻。'),
      step(2, '盖上保鲜膜或盘子，上锅蒸。', 'medium', 600, '避免水汽滴入蛋液。'),
      step(3, '淋生抽和香油，撒葱花。', 'none', 40, '蒸好后焖 2 分钟更稳定。')
    ],
    requiredTools: ['蒸锅', '碗'],
    allergenTags: ['egg', 'soy', 'gluten', 'sesame']
  }),
  createRecipe({
    id: 'recipe_pumpkin_congee',
    name: '南瓜小米粥',
    description: '香甜软糯的暖胃早餐，适合清淡饮食。',
    category: 'breakfast',
    tags: ['早餐', '汤羹', '主食'],
    timeMinutes: 35,
    difficulty: 'easy',
    servings: 2,
    score: 4.6,
    cookedCount: 139,
    requiredIngredientIds: ['ing_pumpkin', 'ing_millet'],
    optionalIngredientIds: ['ing_rice'],
    seasoningIds: [],
    ingredients: [
      amount('ing_pumpkin', '南瓜', '200克'),
      amount('ing_millet', '小米', '60克'),
      amount('ing_rice', '大米', '20克')
    ],
    steps: [
      step(1, '小米淘洗，南瓜去皮切块。', 'none', 180, '大米少量加入会更稠。'),
      step(2, '锅中加水，放入小米和南瓜煮开。', 'medium', 600, '水开后转小火。'),
      step(3, '小火熬至南瓜软烂、米粒开花。', 'low', 1500, '中途搅拌防粘底。')
    ],
    requiredTools: ['汤锅'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_cheese_corn_toast',
    name: '芝士玉米吐司',
    description: '奶香浓郁的快手早餐，甜玉米和芝士很搭。',
    category: 'breakfast',
    tags: ['早餐', '空气炸锅菜', '主食'],
    timeMinutes: 10,
    difficulty: 'easy',
    servings: 1,
    score: 4.6,
    cookedCount: 121,
    requiredIngredientIds: ['ing_bread', 'ing_cheese', 'ing_sweet_corn'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_black_pepper'],
    ingredients: [
      amount('ing_bread', '面包', '1片'),
      amount('ing_cheese', '芝士', '1片'),
      amount('ing_sweet_corn', '玉米', '50克'),
      amount('ing_black_pepper', '黑胡椒', '少许')
    ],
    steps: [
      step(1, '吐司上铺芝士和玉米粒。', 'none', 90, '玉米粒沥干水分。'),
      step(2, '放入空气炸锅或烤箱加热至芝士融化。', 'medium', 420, '表面微焦更香。'),
      step(3, '撒少许黑胡椒，趁热食用。', 'none', 30, '也可切成小块。')
    ],
    requiredTools: ['空气炸锅'],
    allergenTags: ['dairy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_scallion_oil_noodles',
    name: '葱油拌面',
    description: '葱香浓郁的经典主食，简单但非常满足。',
    category: 'staple',
    tags: ['主食', '快手菜', '家常菜'],
    timeMinutes: 15,
    difficulty: 'easy',
    servings: 1,
    score: 4.8,
    cookedCount: 367,
    requiredIngredientIds: ['ing_noodle', 'ing_green_onion'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_cooking_oil', 'ing_soy_sauce', 'ing_dark_soy_sauce', 'ing_sugar'],
    ingredients: [
      amount('ing_noodle', '面条', '120克'),
      amount('ing_green_onion', '香葱', '1把'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_dark_soy_sauce', '老抽', '半勺'),
      amount('ing_sugar', '白糖', '3克')
    ],
    steps: [
      step(1, '香葱切段，面条煮熟过温水。', 'medium', 420, '面条不要煮太软。'),
      step(2, '锅中加油，小火把葱段炸至焦黄。', 'low', 420, '小火慢炸才香。'),
      step(3, '加入酱油和糖调成葱油汁，拌入面条。', 'low', 90, '酱汁略微加热即可。')
    ],
    requiredTools: ['煮锅', '炒锅'],
    allergenTags: ['gluten', 'soy']
  }),
  createRecipe({
    id: 'recipe_egg_fried_rice',
    name: '蛋炒饭',
    description: '剩米饭的最佳归宿，颗粒分明、蛋香十足。',
    category: 'staple',
    tags: ['主食', '快手菜', '早餐'],
    timeMinutes: 12,
    difficulty: 'easy',
    servings: 1,
    score: 4.7,
    cookedCount: 401,
    requiredIngredientIds: ['ing_rice', 'ing_egg'],
    optionalIngredientIds: ['ing_carrot', 'ing_green_onion'],
    seasoningIds: ['ing_cooking_oil', 'ing_salt', 'ing_soy_sauce'],
    ingredients: [
      amount('ing_rice', '大米', '1碗熟米饭'),
      amount('ing_egg', '鸡蛋', '2个'),
      amount('ing_carrot', '胡萝卜', '半根'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_soy_sauce', '生抽', '半勺')
    ],
    steps: [
      step(1, '鸡蛋打散，胡萝卜切丁，米饭抓散。', 'none', 180, '隔夜饭更容易炒散。'),
      step(2, '炒熟鸡蛋后加入胡萝卜和米饭。', 'medium', 180, '用锅铲压散饭团。'),
      step(3, '加盐和生抽调味，撒葱花出锅。', 'high', 90, '最后大火翻炒出锅气。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['egg', 'soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_beef_rice_noodle',
    name: '牛肉炒米粉',
    description: '米粉爽滑、牛肉嫩香，是饱腹感很强的主食。',
    category: 'staple',
    tags: ['主食', '牛羊肉', '下饭菜'],
    timeMinutes: 20,
    difficulty: 'medium',
    servings: 2,
    score: 4.7,
    cookedCount: 174,
    requiredIngredientIds: ['ing_rice_noodle', 'ing_beef'],
    optionalIngredientIds: ['ing_bok_choy', 'ing_egg'],
    seasoningIds: ['ing_cooking_oil', 'ing_soy_sauce', 'ing_oyster_sauce', 'ing_cornstarch'],
    ingredients: [
      amount('ing_rice_noodle', '米粉', '200克'),
      amount('ing_beef', '牛肉', '150克'),
      amount('ing_bok_choy', '青菜', '100克'),
      amount('ing_egg', '鸡蛋', '1个'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_oyster_sauce', '蚝油', '1勺'),
      amount('ing_cornstarch', '淀粉', '半勺')
    ],
    steps: [
      step(1, '牛肉切片用生抽和淀粉腌制，米粉泡软。', 'none', 600, '米粉泡软后沥干。'),
      step(2, '炒熟鸡蛋和牛肉，加入青菜翻炒。', 'high', 180, '牛肉变色即可盛出或推边。'),
      step(3, '加入米粉和调料大火炒匀。', 'high', 180, '用筷子辅助翻拌不易断。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['egg', 'soy', 'gluten', 'seafood', 'shellfish']
  }),
  createRecipe({
    id: 'recipe_lap_cheong_rice',
    name: '腊肠焖饭',
    description: '电饭煲就能完成的懒人主食，米饭吸满腊肠香气。',
    category: 'staple',
    tags: ['主食', '家常菜', '懒人饭'],
    timeMinutes: 40,
    difficulty: 'easy',
    servings: 2,
    score: 4.8,
    cookedCount: 244,
    requiredIngredientIds: ['ing_rice', 'ing_lap_cheong'],
    optionalIngredientIds: ['ing_carrot', 'ing_shiitake'],
    seasoningIds: ['ing_soy_sauce', 'ing_oyster_sauce'],
    ingredients: [
      amount('ing_rice', '大米', '1.5杯'),
      amount('ing_lap_cheong', '腊肠', '2根'),
      amount('ing_carrot', '胡萝卜', '半根'),
      amount('ing_shiitake', '香菇', '4朵'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_oyster_sauce', '蚝油', '半勺')
    ],
    steps: [
      step(1, '大米淘洗，腊肠、胡萝卜和香菇切丁。', 'none', 240, '水量比平时略少。'),
      step(2, '食材铺在米上，加入生抽和蚝油。', 'none', 120, '不要搅拌，铺在表面即可。'),
      step(3, '电饭煲煮熟后焖 5 分钟，拌匀食用。', 'medium', 2100, '焖一下香味更均匀。')
    ],
    requiredTools: ['电饭煲'],
    allergenTags: ['soy', 'gluten', 'seafood', 'shellfish', 'mushroom']
  }),
  createRecipe({
    id: 'recipe_tomato_noodle_soup',
    name: '番茄鸡蛋汤面',
    description: '酸甜暖胃的一碗面，适合早餐和夜宵。',
    category: 'staple',
    tags: ['主食', '早餐', '快手菜'],
    timeMinutes: 15,
    difficulty: 'easy',
    servings: 1,
    score: 4.7,
    cookedCount: 276,
    requiredIngredientIds: ['ing_tomato', 'ing_noodle', 'ing_egg'],
    optionalIngredientIds: ['ing_bok_choy'],
    seasoningIds: ['ing_cooking_oil', 'ing_salt', 'ing_soy_sauce'],
    ingredients: [
      amount('ing_tomato', '西红柿', '1个'),
      amount('ing_noodle', '面条', '120克'),
      amount('ing_egg', '鸡蛋', '1个'),
      amount('ing_bok_choy', '青菜', '几棵'),
      amount('ing_cooking_oil', '食用油', '少许'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_soy_sauce', '生抽', '半勺')
    ],
    steps: [
      step(1, '番茄切块，鸡蛋打散。', 'none', 120, '番茄去皮口感更细。'),
      step(2, '锅中少油炒番茄出汁，加水煮开。', 'medium', 240, '炒出红汤更好吃。'),
      step(3, '下入面条和青菜，淋蛋液后调味。', 'medium', 420, '面条熟后立即食用。')
    ],
    requiredTools: ['汤锅'],
    allergenTags: ['egg', 'gluten', 'soy']
  }),
  createRecipe({
    id: 'recipe_pan_fried_dumpling',
    name: '香煎速冻水饺',
    description: '速冻水饺也能煎出脆底，适合懒人早餐。',
    category: 'staple',
    tags: ['主食', '早餐', '快手菜'],
    timeMinutes: 15,
    difficulty: 'easy',
    servings: 1,
    score: 4.6,
    cookedCount: 198,
    requiredIngredientIds: ['ing_frozen_dumpling'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_cooking_oil', 'ing_vinegar'],
    ingredients: [
      amount('ing_frozen_dumpling', '速冻水饺', '10只'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_vinegar', '香醋', '蘸食')
    ],
    steps: [
      step(1, '平底锅刷油，放入速冻水饺。', 'none', 60, '无需提前解冻。'),
      step(2, '煎至底部微黄，加入小半碗水盖盖焖。', 'medium', 480, '水量不要没过饺子。'),
      step(3, '水分收干后开盖煎脆，撒葱花。', 'medium', 180, '最后可淋一点油更脆。')
    ],
    requiredTools: ['平底锅'],
    allergenTags: ['gluten']
  }),
  createRecipe({
    id: 'recipe_wonton_soup',
    name: '鲜汤馄饨',
    description: '用速冻馄饨快速做一碗热汤，早餐很舒服。',
    category: 'staple',
    tags: ['主食', '早餐', '汤羹'],
    timeMinutes: 12,
    difficulty: 'easy',
    servings: 1,
    score: 4.5,
    cookedCount: 156,
    requiredIngredientIds: ['ing_frozen_wonton'],
    optionalIngredientIds: ['ing_seaweed', 'ing_dried_shrimp', 'ing_green_onion'],
    seasoningIds: ['ing_salt', 'ing_sesame_oil'],
    ingredients: [
      amount('ing_frozen_wonton', '速冻馄饨', '12只'),
      amount('ing_seaweed', '紫菜', '少许'),
      amount('ing_dried_shrimp', '虾皮', '少许'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_salt', '盐', '适量'),
      amount('ing_sesame_oil', '香油', '几滴')
    ],
    steps: [
      step(1, '锅中水开后下入馄饨。', 'medium', 420, '轻推防粘底。'),
      step(2, '碗中放紫菜、虾皮、盐和香油。', 'none', 60, '也可加少许生抽。'),
      step(3, '馄饨煮熟后连汤倒入碗中，撒葱。', 'none', 60, '馄饨浮起后再煮 1 分钟。')
    ],
    requiredTools: ['汤锅'],
    allergenTags: ['gluten', 'seafood', 'shellfish', 'sesame']
  }),
  createRecipe({
    id: 'recipe_green_pepper_pork',
    name: '青椒肉丝',
    description: '经典家常下饭菜，肉丝嫩、青椒脆。',
    category: 'home',
    tags: ['家常菜', '下饭菜', '快手菜'],
    timeMinutes: 18,
    difficulty: 'medium',
    servings: 2,
    score: 4.7,
    cookedCount: 312,
    requiredIngredientIds: ['ing_pork_tenderloin', 'ing_green_pepper'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_cooking_oil', 'ing_salt', 'ing_soy_sauce', 'ing_cornstarch', 'ing_cooking_wine'],
    ingredients: [
      amount('ing_pork_tenderloin', '猪里脊', '200克'),
      amount('ing_green_pepper', '青椒', '2个'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_cornstarch', '淀粉', '半勺'),
      amount('ing_cooking_wine', '料酒', '半勺')
    ],
    steps: [
      step(1, '肉切丝，用生抽、料酒和淀粉腌制。', 'none', 600, '肉丝逆纹切更嫩。'),
      step(2, '热锅炒肉丝至变色，加入青椒丝。', 'high', 150, '肉丝不要久炒。'),
      step(3, '加盐调味，大火翻匀出锅。', 'high', 60, '青椒保持微脆口感最好。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_yuxiang_eggplant',
    name: '鱼香茄子',
    description: '酸甜咸辣俱全的下饭菜，不用鱼也有鱼香味。',
    category: 'rice_killer',
    tags: ['下饭菜', '家常菜', '素菜'],
    timeMinutes: 25,
    difficulty: 'medium',
    servings: 2,
    score: 4.8,
    cookedCount: 346,
    requiredIngredientIds: ['ing_eggplant'],
    optionalIngredientIds: ['ing_minced_pork'],
    seasoningIds: ['ing_garlic', 'ing_ginger', 'ing_doubanjiang', 'ing_soy_sauce', 'ing_vinegar', 'ing_sugar', 'ing_cornstarch'],
    ingredients: [
      amount('ing_eggplant', '茄子', '2根'),
      amount('ing_minced_pork', '猪肉末', '80克'),
      amount('ing_garlic', '大蒜', '2瓣'),
      amount('ing_ginger', '生姜', '少许'),
      amount('ing_doubanjiang', '豆瓣酱', '1勺'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_vinegar', '香醋', '1勺'),
      amount('ing_sugar', '白糖', '1勺'),
      amount('ing_cornstarch', '淀粉', '1勺')
    ],
    steps: [
      step(1, '茄子切条，蒜姜切末，调好鱼香汁。', 'none', 240, '茄子可撒盐杀水减少吸油。'),
      step(2, '茄子煎软，另炒肉末和豆瓣酱。', 'medium', 360, '豆瓣酱炒出红油。'),
      step(3, '倒入茄子和鱼香汁，收至浓稠。', 'medium', 180, '最后翻匀即可。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_twice_cooked_pork_cabbage',
    name: '包菜回锅肉',
    description: '五花肉煸香后和包菜同炒，香辣下饭。',
    category: 'rice_killer',
    tags: ['下饭菜', '家常菜', '猪肉'],
    timeMinutes: 25,
    difficulty: 'medium',
    servings: 2,
    score: 4.8,
    cookedCount: 268,
    requiredIngredientIds: ['ing_pork_belly', 'ing_cabbage'],
    optionalIngredientIds: ['ing_green_pepper'],
    seasoningIds: ['ing_doubanjiang', 'ing_soy_sauce', 'ing_cooking_oil', 'ing_sugar'],
    ingredients: [
      amount('ing_pork_belly', '五花肉', '250克'),
      amount('ing_cabbage', '卷心菜', '半颗'),
      amount('ing_green_pepper', '青椒', '1个'),
      amount('ing_doubanjiang', '豆瓣酱', '1勺'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_cooking_oil', '食用油', '少许'),
      amount('ing_sugar', '白糖', '少许')
    ],
    steps: [
      step(1, '五花肉煮至断生切片，包菜手撕。', 'medium', 600, '手撕包菜边缘更易入味。'),
      step(2, '锅中少油煸五花肉至微卷出油。', 'medium', 300, '煸出油脂会更香。'),
      step(3, '加入豆瓣酱、包菜和青椒翻炒调味。', 'high', 180, '包菜保持脆感。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_black_pepper_beef',
    name: '黑椒牛柳',
    description: '黑椒香气突出，牛肉嫩滑，是很受欢迎的家常肉菜。',
    category: 'home',
    tags: ['家常菜', '牛羊肉', '下饭菜'],
    timeMinutes: 20,
    difficulty: 'medium',
    servings: 2,
    score: 4.8,
    cookedCount: 221,
    requiredIngredientIds: ['ing_beef_tenderloin', 'ing_onion'],
    optionalIngredientIds: ['ing_bell_pepper'],
    seasoningIds: ['ing_cooking_oil', 'ing_black_pepper', 'ing_oyster_sauce', 'ing_soy_sauce', 'ing_cornstarch'],
    ingredients: [
      amount('ing_beef_tenderloin', '牛里脊', '220克'),
      amount('ing_onion', '洋葱', '半个'),
      amount('ing_bell_pepper', '彩椒', '半个'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_black_pepper', '黑胡椒', '1勺'),
      amount('ing_oyster_sauce', '蚝油', '1勺'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_cornstarch', '淀粉', '半勺')
    ],
    steps: [
      step(1, '牛肉切条，用生抽、淀粉和少油腌制。', 'none', 600, '加油封住水分。'),
      step(2, '大火滑炒牛肉至变色盛出。', 'high', 90, '不要炒老。'),
      step(3, '炒洋葱和彩椒，倒回牛肉加黑胡椒和蚝油。', 'high', 120, '快速翻匀即可。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['soy', 'gluten', 'seafood', 'shellfish']
  }),
  createRecipe({
    id: 'recipe_lotus_root_ribs',
    name: '莲藕排骨汤',
    description: '莲藕粉糯、排骨鲜香，是很经典的家常汤。',
    category: 'soup',
    tags: ['汤羹', '家常菜', '猪肉'],
    timeMinutes: 75,
    difficulty: 'medium',
    servings: 3,
    score: 4.8,
    cookedCount: 233,
    requiredIngredientIds: ['ing_lotus_root', 'ing_pork_ribs'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_ginger', 'ing_cooking_wine', 'ing_salt'],
    ingredients: [
      amount('ing_lotus_root', '莲藕', '400克'),
      amount('ing_pork_ribs', '排骨', '500克'),
      amount('ing_ginger', '生姜', '4片'),
      amount('ing_cooking_wine', '料酒', '1勺'),
      amount('ing_salt', '盐', '适量')
    ],
    steps: [
      step(1, '排骨焯水，莲藕去皮切块。', 'medium', 600, '莲藕切大块更耐煮。'),
      step(2, '排骨加姜片和热水炖煮。', 'low', 3000, '小火慢炖。'),
      step(3, '加入莲藕继续炖至粉糯，调盐。', 'low', 1500, '喜欢脆藕可缩短时间。')
    ],
    requiredTools: ['汤锅'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_tofu_mushroom_stir_fry',
    name: '菌菇烧豆腐',
    description: '豆腐和菌菇一起烧，鲜味足又很下饭。',
    category: 'vegetarian',
    tags: ['素菜', '家常菜', '豆制品'],
    timeMinutes: 18,
    difficulty: 'easy',
    servings: 2,
    score: 4.6,
    cookedCount: 188,
    requiredIngredientIds: ['ing_firm_tofu', 'ing_shiitake'],
    optionalIngredientIds: ['ing_white_mushroom'],
    seasoningIds: ['ing_cooking_oil', 'ing_soy_sauce', 'ing_oyster_sauce', 'ing_cornstarch'],
    ingredients: [
      amount('ing_firm_tofu', '老豆腐', '1块'),
      amount('ing_shiitake', '香菇', '5朵'),
      amount('ing_white_mushroom', '口蘑', '5个'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_oyster_sauce', '蚝油', '1勺'),
      amount('ing_cornstarch', '淀粉', '半勺')
    ],
    steps: [
      step(1, '豆腐切块煎至两面金黄，菌菇切片。', 'medium', 360, '豆腐煎过更不易碎。'),
      step(2, '锅中炒香菌菇，加入豆腐和调料。', 'medium', 180, '菌菇炒软后会出鲜味。'),
      step(3, '加少量水焖煮，淋水淀粉收汁。', 'low', 240, '收汁后更挂味。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['soy', 'gluten', 'seafood', 'shellfish', 'mushroom']
  }),
  createRecipe({
    id: 'recipe_oyster_lettuce',
    name: '蚝油生菜',
    description: '清爽又有鲜味的素菜，适合搭配主食。',
    category: 'vegetarian',
    tags: ['素菜', '快手菜', '家常菜'],
    timeMinutes: 8,
    difficulty: 'easy',
    servings: 2,
    score: 4.6,
    cookedCount: 207,
    requiredIngredientIds: ['ing_lettuce'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_garlic', 'ing_oyster_sauce', 'ing_cooking_oil', 'ing_cornstarch'],
    ingredients: [
      amount('ing_lettuce', '生菜', '300克'),
      amount('ing_garlic', '大蒜', '2瓣'),
      amount('ing_oyster_sauce', '蚝油', '1勺'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_cornstarch', '淀粉', '半勺')
    ],
    steps: [
      step(1, '生菜洗净，蒜切末。', 'none', 180, '生菜沥干水分。'),
      step(2, '生菜快速焯水或炒软后装盘。', 'high', 60, '时间要短，保持脆嫩。'),
      step(3, '蒜末和蚝油加水煮成薄芡，淋在生菜上。', 'medium', 120, '芡汁不要太稠。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['seafood', 'shellfish']
  }),
  createRecipe({
    id: 'recipe_hand_torn_cabbage',
    name: '手撕包菜',
    description: '锅气十足的快手素菜，微辣酸香。',
    category: 'vegetarian',
    tags: ['素菜', '快手菜', '下饭菜'],
    timeMinutes: 12,
    difficulty: 'easy',
    servings: 2,
    score: 4.7,
    cookedCount: 331,
    requiredIngredientIds: ['ing_cabbage'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_garlic', 'ing_dried_chili', 'ing_cooking_oil', 'ing_salt', 'ing_vinegar', 'ing_soy_sauce'],
    ingredients: [
      amount('ing_cabbage', '卷心菜', '半颗'),
      amount('ing_garlic', '大蒜', '2瓣'),
      amount('ing_dried_chili', '干辣椒', '2个'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_vinegar', '香醋', '半勺'),
      amount('ing_soy_sauce', '生抽', '半勺')
    ],
    steps: [
      step(1, '包菜手撕成片，蒜和干辣椒切好。', 'none', 180, '去掉较硬的菜梗。'),
      step(2, '热锅爆香蒜和辣椒，加入包菜大火炒。', 'high', 120, '锅要热，动作要快。'),
      step(3, '加盐、生抽和醋调味出锅。', 'high', 50, '醋最后放更香。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_celery_dried_tofu',
    name: '芹菜香干',
    description: '清香耐嚼的家常素菜，适合便当。',
    category: 'vegetarian',
    tags: ['素菜', '豆制品', '家常菜'],
    timeMinutes: 15,
    difficulty: 'easy',
    servings: 2,
    score: 4.5,
    cookedCount: 149,
    requiredIngredientIds: ['ing_celery', 'ing_dried_tofu'],
    optionalIngredientIds: ['ing_carrot'],
    seasoningIds: ['ing_cooking_oil', 'ing_salt', 'ing_soy_sauce'],
    ingredients: [
      amount('ing_celery', '芹菜', '200克'),
      amount('ing_dried_tofu', '香干', '150克'),
      amount('ing_carrot', '胡萝卜', '半根'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_soy_sauce', '生抽', '半勺')
    ],
    steps: [
      step(1, '芹菜切段，香干和胡萝卜切条。', 'none', 180, '芹菜老筋可撕掉。'),
      step(2, '热锅加油，先炒香干和胡萝卜。', 'medium', 120, '香干炒至边缘微黄。'),
      step(3, '加入芹菜，调盐和生抽快炒出锅。', 'high', 90, '芹菜保持清脆。')
    ],
    requiredTools: ['炒锅'],
    allergenTags: ['soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_tofu_skin_cucumber',
    name: '豆皮拌黄瓜',
    description: '高蛋白清爽凉拌菜，适合夏天和减脂餐。',
    category: 'vegetarian',
    tags: ['素菜', '减脂餐', '豆制品'],
    timeMinutes: 12,
    difficulty: 'easy',
    servings: 2,
    score: 4.6,
    cookedCount: 142,
    requiredIngredientIds: ['ing_tofu_skin', 'ing_cucumber'],
    optionalIngredientIds: ['ing_coriander'],
    seasoningIds: ['ing_garlic', 'ing_salt', 'ing_vinegar', 'ing_sesame_oil', 'ing_chili_oil'],
    ingredients: [
      amount('ing_tofu_skin', '豆皮', '150克'),
      amount('ing_cucumber', '黄瓜', '1根'),
      amount('ing_coriander', '香菜', '少许'),
      amount('ing_garlic', '大蒜', '2瓣'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_vinegar', '香醋', '1勺'),
      amount('ing_sesame_oil', '香油', '半勺'),
      amount('ing_chili_oil', '辣椒油', '按喜好')
    ],
    steps: [
      step(1, '豆皮焯水切丝，黄瓜切丝。', 'medium', 180, '豆皮焯水能去豆腥。'),
      step(2, '加入蒜末、盐、醋、香油和辣椒油。', 'none', 120, '调料先拌匀再倒入。'),
      step(3, '撒香菜拌匀，静置几分钟入味。', 'none', 180, '冷藏后更爽口。')
    ],
    requiredTools: ['汤锅', '拌菜盆'],
    allergenTags: ['soy', 'sesame']
  }),
  createRecipe({
    id: 'recipe_steamed_cod',
    name: '清蒸鳕鱼',
    description: '鱼肉细嫩，调味清淡，是适合减脂和儿童的海鲜菜。',
    category: 'seafood',
    tags: ['海鲜', '减脂餐', '家常菜'],
    timeMinutes: 15,
    difficulty: 'easy',
    servings: 2,
    score: 4.8,
    cookedCount: 201,
    requiredIngredientIds: ['ing_cod'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_ginger', 'ing_cooking_wine', 'ing_soy_sauce', 'ing_cooking_oil'],
    ingredients: [
      amount('ing_cod', '鳕鱼', '2块'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_ginger', '生姜', '3片'),
      amount('ing_cooking_wine', '料酒', '半勺'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_cooking_oil', '食用油', '少许')
    ],
    steps: [
      step(1, '鳕鱼用姜片和料酒腌 5 分钟。', 'none', 300, '鱼块擦干水分。'),
      step(2, '上锅蒸至鱼肉刚熟。', 'medium', 480, '时间视鱼块厚度调整。'),
      step(3, '倒掉蒸汁，淋生抽和热油，撒葱。', 'none', 60, '蒸汁有腥味，建议倒掉。')
    ],
    requiredTools: ['蒸锅'],
    allergenTags: ['seafood', 'soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_garlic_prawn',
    name: '蒜蓉大虾',
    description: '蒜香浓郁，虾肉鲜甜弹牙，宴客也很方便。',
    category: 'seafood',
    tags: ['海鲜', '家常菜', '快手菜'],
    timeMinutes: 18,
    difficulty: 'easy',
    servings: 2,
    score: 4.8,
    cookedCount: 229,
    requiredIngredientIds: ['ing_prawn'],
    optionalIngredientIds: ['ing_vermicelli'],
    seasoningIds: ['ing_garlic', 'ing_cooking_oil', 'ing_soy_sauce', 'ing_sugar'],
    ingredients: [
      amount('ing_prawn', '大虾', '300克'),
      amount('ing_vermicelli', '粉丝', '1小把'),
      amount('ing_garlic', '大蒜', '5瓣'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_sugar', '白糖', '少许')
    ],
    steps: [
      step(1, '大虾开背去虾线，粉丝泡软。', 'none', 300, '开背更入味。'),
      step(2, '蒜末用油炒香，加入生抽和糖。', 'low', 120, '蒜末炒到微黄即可。'),
      step(3, '粉丝垫底铺虾，淋蒜蓉蒸熟。', 'medium', 480, '虾变红即可。')
    ],
    requiredTools: ['蒸锅'],
    allergenTags: ['seafood', 'shellfish', 'soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_scallop_vermicelli',
    name: '蒜蓉粉丝蒸扇贝',
    description: '经典海鲜做法，粉丝吸满扇贝鲜味。',
    category: 'seafood',
    tags: ['海鲜', '宴客菜', '家常菜'],
    timeMinutes: 22,
    difficulty: 'medium',
    servings: 2,
    score: 4.8,
    cookedCount: 183,
    requiredIngredientIds: ['ing_scallop', 'ing_vermicelli'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_garlic', 'ing_cooking_oil', 'ing_soy_sauce', 'ing_sugar'],
    ingredients: [
      amount('ing_scallop', '扇贝', '6只'),
      amount('ing_vermicelli', '粉丝', '1把'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_garlic', '大蒜', '6瓣'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_sugar', '白糖', '少许')
    ],
    steps: [
      step(1, '粉丝泡软，扇贝清洗干净。', 'none', 600, '扇贝肉周围黑边要处理干净。'),
      step(2, '蒜末炒香后加生抽和糖调味。', 'low', 120, '蒜蓉不要炒糊。'),
      step(3, '粉丝和蒜蓉铺在扇贝上，蒸熟后撒葱。', 'medium', 420, '蒸太久口感会老。')
    ],
    requiredTools: ['蒸锅'],
    allergenTags: ['seafood', 'shellfish', 'soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_squid_celery',
    name: '芹菜炒鱿鱼',
    description: '鱿鱼弹嫩、芹菜清香，是很清爽的海鲜小炒。',
    category: 'seafood',
    tags: ['海鲜', '快手菜', '家常菜'],
    timeMinutes: 18,
    difficulty: 'medium',
    servings: 2,
    score: 4.6,
    cookedCount: 129,
    requiredIngredientIds: ['ing_squid', 'ing_celery'],
    optionalIngredientIds: ['ing_bell_pepper'],
    seasoningIds: ['ing_ginger', 'ing_cooking_oil', 'ing_salt', 'ing_cooking_wine'],
    ingredients: [
      amount('ing_squid', '鱿鱼', '250克'),
      amount('ing_celery', '芹菜', '200克'),
      amount('ing_bell_pepper', '彩椒', '半个'),
      amount('ing_ginger', '生姜', '少许'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_cooking_wine', '料酒', '半勺')
    ],
    steps: [
      step(1, '鱿鱼切花刀，芹菜和彩椒切段。', 'none', 240, '鱿鱼切花更容易卷曲。'),
      step(2, '鱿鱼快速焯水至卷起。', 'medium', 45, '焯水时间很短。'),
      step(3, '热锅炒芹菜和彩椒，加入鱿鱼调味。', 'high', 120, '全程大火快炒。')
    ],
    requiredTools: ['炒锅', '汤锅'],
    allergenTags: ['seafood', 'shellfish']
  }),
  createRecipe({
    id: 'recipe_air_fryer_chicken_wings',
    name: '空气炸锅鸡翅',
    description: '外皮微焦、内里多汁，少油也能做出香口鸡翅。',
    category: 'air_fryer',
    tags: ['空气炸锅菜', '家常菜', '快手菜'],
    timeMinutes: 28,
    difficulty: 'easy',
    servings: 2,
    score: 4.8,
    cookedCount: 356,
    requiredIngredientIds: ['ing_chicken_wing'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_soy_sauce', 'ing_cooking_wine', 'ing_black_pepper', 'ing_salt'],
    ingredients: [
      amount('ing_chicken_wing', '鸡翅', '8只'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_cooking_wine', '料酒', '1勺'),
      amount('ing_black_pepper', '黑胡椒', '少许'),
      amount('ing_salt', '盐', '少许')
    ],
    steps: [
      step(1, '鸡翅划刀，用调料腌制。', 'none', 900, '腌制越久越入味。'),
      step(2, '放入空气炸锅，先烤一面。', 'medium', 720, '中途可刷少许腌料。'),
      step(3, '翻面继续烤至表面微焦。', 'medium', 480, '根据鸡翅大小调整时间。')
    ],
    requiredTools: ['空气炸锅'],
    allergenTags: ['soy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_air_fryer_sweet_potato',
    name: '空气炸锅烤红薯',
    description: '软糯香甜，不需要复杂调味的健康小食。',
    category: 'air_fryer',
    tags: ['空气炸锅菜', '素菜', '减脂餐'],
    timeMinutes: 35,
    difficulty: 'easy',
    servings: 2,
    score: 4.7,
    cookedCount: 278,
    requiredIngredientIds: ['ing_sweet_potato'],
    optionalIngredientIds: [],
    seasoningIds: [],
    ingredients: [
      amount('ing_sweet_potato', '红薯', '2个')
    ],
    steps: [
      step(1, '红薯洗净擦干。', 'none', 120, '表面水分擦干更容易烤出香气。'),
      step(2, '放入空气炸锅烤至变软。', 'medium', 1800, '中途翻面一次。'),
      step(3, '用筷子能轻松扎透即可。', 'none', 30, '小红薯更容易熟。')
    ],
    requiredTools: ['空气炸锅'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_air_fryer_salmon',
    name: '空气炸锅三文鱼',
    description: '鱼肉外焦里嫩，做法简单，适合高蛋白减脂餐。',
    category: 'air_fryer',
    tags: ['空气炸锅菜', '海鲜', '减脂餐'],
    timeMinutes: 18,
    difficulty: 'easy',
    servings: 1,
    score: 4.7,
    cookedCount: 134,
    requiredIngredientIds: ['ing_salmon'],
    optionalIngredientIds: ['ing_lemon'],
    seasoningIds: ['ing_salt', 'ing_black_pepper', 'ing_cooking_oil'],
    ingredients: [
      amount('ing_salmon', '三文鱼', '1块'),
      amount('ing_lemon', '柠檬', '2片'),
      amount('ing_salt', '盐', '少许'),
      amount('ing_black_pepper', '黑胡椒', '少许'),
      amount('ing_cooking_oil', '食用油', '少许')
    ],
    steps: [
      step(1, '三文鱼擦干，抹盐、黑胡椒和少许油。', 'none', 300, '擦干表面更容易上色。'),
      step(2, '放入空气炸锅烤至表面微焦。', 'medium', 600, '厚切鱼块需延长时间。'),
      step(3, '出锅挤柠檬汁。', 'none', 30, '柠檬能减腻提鲜。')
    ],
    requiredTools: ['空气炸锅'],
    allergenTags: ['seafood']
  }),
  createRecipe({
    id: 'recipe_air_fryer_lamb_chop',
    name: '空气炸锅孜然羊排',
    description: '孜然香气浓，羊排外焦里嫩，适合周末加餐。',
    category: 'air_fryer',
    tags: ['空气炸锅菜', '牛羊肉', '家常菜'],
    timeMinutes: 30,
    difficulty: 'medium',
    servings: 2,
    score: 4.8,
    cookedCount: 119,
    requiredIngredientIds: ['ing_lamb_chop'],
    optionalIngredientIds: [],
    seasoningIds: ['ing_salt', 'ing_cumin', 'ing_black_pepper', 'ing_cooking_oil'],
    ingredients: [
      amount('ing_lamb_chop', '羊排', '4块'),
      amount('ing_salt', '盐', '适量'),
      amount('ing_cumin', '孜然', '1勺'),
      amount('ing_black_pepper', '黑胡椒', '少许'),
      amount('ing_cooking_oil', '食用油', '少许')
    ],
    steps: [
      step(1, '羊排抹盐、孜然、黑胡椒和少许油腌制。', 'none', 900, '提前腌制更入味。'),
      step(2, '空气炸锅先烤一面。', 'medium', 720, '底部可垫烘焙纸。'),
      step(3, '翻面再烤，出锅前补撒孜然。', 'medium', 480, '喜欢焦香可加 2 分钟。')
    ],
    requiredTools: ['空气炸锅'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_chicken_breast_salad',
    name: '鸡胸肉沙拉',
    description: '清爽高蛋白，适合轻食午餐。',
    category: 'light',
    tags: ['减脂餐', '快手菜', '禽肉'],
    timeMinutes: 18,
    difficulty: 'easy',
    servings: 1,
    score: 4.6,
    cookedCount: 172,
    requiredIngredientIds: ['ing_chicken_breast', 'ing_lettuce'],
    optionalIngredientIds: ['ing_cucumber', 'ing_tomato', 'ing_egg'],
    seasoningIds: ['ing_salt', 'ing_black_pepper', 'ing_cooking_oil'],
    ingredients: [
      amount('ing_chicken_breast', '鸡胸肉', '1块'),
      amount('ing_lettuce', '生菜', '100克'),
      amount('ing_cucumber', '黄瓜', '半根'),
      amount('ing_tomato', '西红柿', '1个'),
      amount('ing_egg', '鸡蛋', '1个'),
      amount('ing_salt', '盐', '少许'),
      amount('ing_black_pepper', '黑胡椒', '少许'),
      amount('ing_cooking_oil', '食用油', '少许')
    ],
    steps: [
      step(1, '鸡胸肉用盐和黑胡椒腌制，蔬菜洗净。', 'none', 300, '鸡胸肉可切薄片更快熟。'),
      step(2, '鸡胸肉煎熟后切片，鸡蛋煮熟。', 'medium', 600, '煎后静置 2 分钟再切。'),
      step(3, '蔬菜铺底，放上鸡胸和鸡蛋。', 'none', 120, '可按喜好加低脂酱汁。')
    ],
    requiredTools: ['平底锅', '沙拉碗'],
    allergenTags: ['egg']
  }),
  createRecipe({
    id: 'recipe_broccoli_chicken',
    name: '西兰花鸡胸肉',
    description: '高蛋白低脂的简单小炒，适合工作日减脂餐。',
    category: 'light',
    tags: ['减脂餐', '快手菜', '家常菜'],
    timeMinutes: 18,
    difficulty: 'easy',
    servings: 2,
    score: 4.6,
    cookedCount: 204,
    requiredIngredientIds: ['ing_broccoli', 'ing_chicken_breast'],
    optionalIngredientIds: ['ing_carrot'],
    seasoningIds: ['ing_garlic', 'ing_cooking_oil', 'ing_salt', 'ing_black_pepper', 'ing_cornstarch'],
    ingredients: [
      amount('ing_broccoli', '西兰花', '250克'),
      amount('ing_chicken_breast', '鸡胸肉', '1块'),
      amount('ing_carrot', '胡萝卜', '半根'),
      amount('ing_garlic', '大蒜', '2瓣'),
      amount('ing_cooking_oil', '食用油', '少许'),
      amount('ing_salt', '盐', '2克'),
      amount('ing_black_pepper', '黑胡椒', '少许'),
      amount('ing_cornstarch', '淀粉', '半勺')
    ],
    steps: [
      step(1, '鸡胸切片用盐、黑胡椒和淀粉腌制。', 'none', 600, '淀粉能让鸡胸更嫩。'),
      step(2, '西兰花焯水，胡萝卜切片。', 'medium', 120, '焯水后过凉更翠绿。'),
      step(3, '炒香蒜末和鸡胸，加入蔬菜调味。', 'medium', 180, '少油快炒即可。')
    ],
    requiredTools: ['炒锅', '汤锅'],
    allergenTags: []
  }),
  createRecipe({
    id: 'recipe_yogurt_fruit_bowl',
    name: '酸奶水果碗',
    description: '清甜轻负担，适合早餐或下午加餐。',
    category: 'light',
    tags: ['减脂餐', '早餐', '水果'],
    timeMinutes: 6,
    difficulty: 'easy',
    servings: 1,
    score: 4.5,
    cookedCount: 113,
    requiredIngredientIds: ['ing_yogurt', 'ing_banana'],
    optionalIngredientIds: ['ing_strawberry', 'ing_blueberry', 'ing_oats'],
    seasoningIds: [],
    ingredients: [
      amount('ing_yogurt', '酸奶', '200克'),
      amount('ing_banana', '香蕉', '半根'),
      amount('ing_strawberry', '草莓', '4颗'),
      amount('ing_blueberry', '蓝莓', '少许'),
      amount('ing_oats', '燕麦', '20克')
    ],
    steps: [
      step(1, '水果洗净切块。', 'none', 180, '草莓去蒂后再切。'),
      step(2, '碗中倒入酸奶，铺上水果。', 'none', 60, '酸奶选择无糖更清爽。'),
      step(3, '撒上燕麦即可。', 'none', 30, '燕麦最后撒保持口感。')
    ],
    requiredTools: ['碗'],
    allergenTags: ['dairy', 'gluten']
  }),
  createRecipe({
    id: 'recipe_shrimp_vermicelli_pot',
    name: '虾仁粉丝煲',
    description: '粉丝吸满虾仁和蒜香汤汁，鲜香下饭。',
    category: 'seafood',
    tags: ['海鲜', '下饭菜', '家常菜'],
    timeMinutes: 22,
    difficulty: 'medium',
    servings: 2,
    score: 4.7,
    cookedCount: 158,
    requiredIngredientIds: ['ing_shrimp', 'ing_vermicelli'],
    optionalIngredientIds: ['ing_green_onion'],
    seasoningIds: ['ing_garlic', 'ing_cooking_oil', 'ing_soy_sauce', 'ing_oyster_sauce'],
    ingredients: [
      amount('ing_shrimp', '虾仁', '200克'),
      amount('ing_vermicelli', '粉丝', '1把'),
      amount('ing_green_onion', '香葱', '少许'),
      amount('ing_garlic', '大蒜', '4瓣'),
      amount('ing_cooking_oil', '食用油', '适量'),
      amount('ing_soy_sauce', '生抽', '1勺'),
      amount('ing_oyster_sauce', '蚝油', '1勺')
    ],
    steps: [
      step(1, '粉丝泡软，虾仁洗净，蒜切末。', 'none', 600, '粉丝不要泡太烂。'),
      step(2, '砂锅或深锅炒香蒜末，加入虾仁。', 'medium', 120, '虾仁变色即可。'),
      step(3, '加入粉丝、调料和少量水焖入味。', 'low', 360, '粉丝吸水，注意别糊底。')
    ],
    requiredTools: ['砂锅'],
    allergenTags: ['seafood', 'shellfish', 'soy', 'gluten']
  })
]
