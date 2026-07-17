import type { RecipeSubstitutionRisk } from '../models/substitution'

export interface LocalSubstitutionOption {
  ingredientIds: string[]
  text: string
}

export interface LocalSubstitutionRule {
  missingIngredientId: string
  missingIngredientName: string
  mode: 'all' | 'any'
  options: LocalSubstitutionOption[]
  explanation: string
  impact: string
  risk: RecipeSubstitutionRisk
}

/**
 * 离线替代表是推荐、详情和 AI 降级共用的唯一事实来源。
 * `all` 表示组合替代必须同时可用，`any` 表示可从安全选项中任选其一。
 */
export const localSubstitutionRules: LocalSubstitutionRule[] = [
  {
    missingIngredientId: 'ing_oyster_sauce',
    missingIngredientName: '蚝油',
    mode: 'all',
    options: [{ ingredientIds: ['ing_soy_sauce', 'ing_sugar'], text: '生抽 + 少量白糖' }],
    explanation: '先用生抽建立咸鲜味，再用一点白糖收圆风味。',
    impact: '风味会更清淡，鲜味略弱。',
    risk: 'low'
  },
  {
    missingIngredientId: 'ing_butter',
    missingIngredientName: '黄油',
    mode: 'any',
    options: [
      { ingredientIds: ['ing_olive_oil'], text: '橄榄油' },
      { ingredientIds: ['ing_cooking_oil'], text: '食用油' }
    ],
    explanation: '按原用量的八成起步，避免成品偏油。',
    impact: '奶香会减弱，口感更轻盈。',
    risk: 'low'
  },
  {
    missingIngredientId: 'ing_chicken_breast',
    missingIngredientName: '鸡胸肉',
    mode: 'any',
    options: [{ ingredientIds: ['ing_chicken_thigh'], text: '鸡腿肉' }],
    explanation: '去骨后切成相近大小，适当延长加热时间。',
    impact: '肉质会更嫩、油脂感略高。',
    risk: 'low'
  },
  {
    missingIngredientId: 'ing_milk',
    missingIngredientName: '牛奶',
    mode: 'any',
    options: [{ ingredientIds: ['ing_unsweetened_soy_milk'], text: '无糖豆浆' }],
    explanation: '选择无糖原味豆浆，并按原量替换。',
    impact: '奶香会变成淡淡豆香，浓郁度稍低。',
    risk: 'medium'
  },
  {
    missingIngredientId: 'ing_onion',
    missingIngredientName: '洋葱',
    mode: 'any',
    options: [{ ingredientIds: ['ing_scallion'], text: '大葱' }],
    explanation: '用葱白部分，小火炒香后再加入主料。',
    impact: '甜味减少，葱香会更直接。',
    risk: 'low'
  },
  {
    missingIngredientId: 'ing_green_pepper',
    missingIngredientName: '青椒',
    mode: 'any',
    options: [{ ingredientIds: ['ing_bell_pepper'], text: '彩椒' }],
    explanation: '等量替换即可，保持大火快炒。',
    impact: '辣味更弱，甜味和色彩更突出。',
    risk: 'low'
  },
  {
    missingIngredientId: 'ing_cornstarch',
    missingIngredientName: '淀粉',
    mode: 'any',
    options: [{ ingredientIds: ['ing_flour'], text: '少量面粉' }],
    explanation: '只用原淀粉量的一半，先薄薄裹匀。',
    impact: '挂浆和嫩化效果较弱，放多会有粉感。',
    risk: 'high'
  },
  {
    missingIngredientId: 'ing_rice',
    missingIngredientName: '米饭',
    mode: 'any',
    options: [
      { ingredientIds: ['ing_noodle'], text: '面条' },
      { ingredientIds: ['ing_bun'], text: '馒头' }
    ],
    explanation: '把菜作为浇头或配菜，主食分开准备。',
    impact: '整体口感和饱腹节奏会改变。',
    risk: 'medium'
  },
  {
    missingIngredientId: 'ing_shrimp',
    missingIngredientName: '虾仁',
    mode: 'any',
    options: [
      { ingredientIds: ['ing_chicken_breast'], text: '鸡胸肉' },
      { ingredientIds: ['ing_fish_fillet'], text: '鱼片' }
    ],
    explanation: '切成虾仁大小，并根据肉类熟成时间调整下锅顺序。',
    impact: '海鲜鲜甜会变化，菜品风味不再完全相同。',
    risk: 'medium'
  },
  {
    missingIngredientId: 'ing_coriander',
    missingIngredientName: '香菜',
    mode: 'any',
    options: [
      { ingredientIds: ['ing_green_onion'], text: '小葱' },
      { ingredientIds: [], text: '不使用' }
    ],
    explanation: '出锅前撒小葱，或直接省略，不影响熟成。',
    impact: '清新草本香会减弱。',
    risk: 'low'
  },
  {
    missingIngredientId: 'ing_cooking_wine',
    missingIngredientName: '料酒',
    mode: 'all',
    options: [{ ingredientIds: ['ing_ginger'], text: '姜片 + 少量清水' }],
    explanation: '姜片先与肉类抓匀，再补少量清水帮助受热。',
    impact: '去腥仍然有效，但酒香会缺失。',
    risk: 'low'
  },
  {
    missingIngredientId: 'ing_sugar',
    missingIngredientName: '白糖',
    mode: 'any',
    options: [
      { ingredientIds: ['ing_honey'], text: '蜂蜜' },
      { ingredientIds: ['ing_sweetener'], text: '代糖' }
    ],
    explanation: '先少量加入并试味；蜂蜜不适合长时间高温煎炒。',
    impact: '甜味曲线会变化，上色和焦化效果可能减弱。',
    risk: 'medium'
  }
]
