const DIFFICULTY_RANK = {
  easy: 1,
  medium: 2,
  hard: 3
}

const DANGEROUS_OPERATION_PATTERNS = [
  /(?:热油|油锅|起火).{0,12}(?:加水|倒水|浇水)/,
  /(?:徒手|直接用手).{0,12}(?:翻动|触碰|拿取).{0,8}(?:热锅|沸水|刀刃|烤盘)/,
  /(?:鸡肉|猪肉|肉馅|鸡蛋).{0,16}(?:生吃|半生|无需熟透)/,
  /(?:高压锅|压力锅).{0,16}(?:立即开盖|强行开盖|带压开盖)/,
  /(?:密闭|密封).{0,10}(?:微波|加热|煮沸)/,
  /(?:金属|锡纸|铁碗).{0,10}(?:放入|使用).{0,6}微波炉/,
  /(?:酒精|高度白酒).{0,12}(?:靠近|接触).{0,6}(?:明火|火焰)/,
  /(?:舔|用嘴).{0,10}(?:刀|搅拌器|打蛋器)/
]

function normalizeText(value) {
  return typeof value === 'string'
    ? value.trim().toLowerCase().replace(/\s+/g, '')
    : ''
}

function buildCatalogMap(catalog) {
  return new Map((catalog || []).map((item) => [item.id, item]))
}

function createIssue(code, message, path) {
  return {
    code,
    message,
    ...(path ? { path } : {})
  }
}

function pushIssue(issues, seen, code, message, path) {
  const key = `${code}:${path || ''}:${message}`
  if (seen.has(key)) {
    return
  }

  seen.add(key)
  issues.push(createIssue(code, message, path))
}

function validateEmptyContent(recipe, issues, seen) {
  const stringFields = [
    ['title', recipe.title],
    ['description', recipe.description]
  ]

  for (const [path, value] of stringFields) {
    if (!normalizeText(value)) {
      pushIssue(issues, seen, 'EMPTY_CONTENT', `${path} 不能为空`, path)
    }
  }

  const listFields = [
    ['ingredients', recipe.ingredients],
    ['seasonings', recipe.seasonings],
    ['steps', recipe.steps],
    ['requiredTools', recipe.requiredTools],
    ['substitutions', recipe.substitutions],
    ['cookingTips', recipe.cookingTips]
  ]

  for (const [path, value] of listFields) {
    if (!Array.isArray(value) || value.length === 0) {
      pushIssue(issues, seen, 'EMPTY_CONTENT', `${path} 不能为空`, path)
    }
  }

  for (const [index, item] of [...(recipe.ingredients || []), ...(recipe.seasonings || [])].entries()) {
    if (!normalizeText(item.name) || !normalizeText(item.amount)) {
      pushIssue(issues, seen, 'EMPTY_CONTENT', '食材名称和用量不能为空', `ingredients[${index}]`)
    }
  }

  for (const [index, step] of (recipe.steps || []).entries()) {
    if (!normalizeText(step.text) || !normalizeText(step.tips)) {
      pushIssue(issues, seen, 'EMPTY_CONTENT', '步骤内容和提示不能为空', `steps[${index}]`)
    }
  }

  for (const [index, item] of (recipe.substitutions || []).entries()) {
    if (!normalizeText(item.note)) {
      pushIssue(issues, seen, 'EMPTY_CONTENT', '替代食材说明不能为空', `substitutions[${index}]`)
    }
  }
}

function validateGeneratedRecipeBusiness(recipe, request) {
  const issues = []
  const seen = new Set()
  const catalogMap = buildCatalogMap(request.ingredientCatalog)
  const availableIdSet = new Set(request.availableIngredientIds || [])
  const dislikedIdSet = new Set(request.dislikedIngredientIds || [])
  const allergenSet = new Set((request.allergenTags || []).map(normalizeText))
  const availableToolSet = new Set((request.availableTools || []).map(normalizeText))
  const declaredIds = new Set()

  validateEmptyContent(recipe, issues, seen)

  for (const [index, id] of (request.availableIngredientIds || []).entries()) {
    if (!catalogMap.has(id)) {
      pushIssue(issues, seen, 'INGREDIENT_ID_NOT_FOUND', `已有食材 ID ${id} 不存在`, `availableIngredientIds[${index}]`)
    }
  }

  for (const [index, id] of (request.dislikedIngredientIds || []).entries()) {
    if (!catalogMap.has(id)) {
      pushIssue(issues, seen, 'INGREDIENT_ID_NOT_FOUND', `忌口食材 ID ${id} 不存在`, `dislikedIngredientIds[${index}]`)
    }
  }

  const recipeItems = [
    ...(recipe.ingredients || []).map((item, index) => ({ item, path: `ingredients[${index}]`, isMain: true })),
    ...(recipe.seasonings || []).map((item, index) => ({ item, path: `seasonings[${index}]`, isMain: false }))
  ]

  for (const { item, path, isMain } of recipeItems) {
    const catalogItem = catalogMap.get(item.ingredientId)
    if (!catalogItem) {
      pushIssue(issues, seen, 'INGREDIENT_ID_NOT_FOUND', `食材 ID ${item.ingredientId} 不存在`, `${path}.ingredientId`)
      continue
    }

    if (declaredIds.has(item.ingredientId)) {
      pushIssue(issues, seen, 'DUPLICATE_INGREDIENT', `${catalogItem.name} 在清单中重复出现`, `${path}.ingredientId`)
    }
    declaredIds.add(item.ingredientId)

    if (normalizeText(item.name) !== normalizeText(catalogItem.name)) {
      pushIssue(issues, seen, 'INGREDIENT_NAME_MISMATCH', `${item.ingredientId} 的名称与食材库不一致`, `${path}.name`)
    }

    if (isMain && !availableIdSet.has(item.ingredientId)) {
      pushIssue(issues, seen, 'UNAVAILABLE_INGREDIENT', `关键食材 ${catalogItem.name} 不在用户已有食材中`, path)
    }

    if (dislikedIdSet.has(item.ingredientId)) {
      pushIssue(issues, seen, 'DISLIKED_INGREDIENT', `使用了用户不喜欢的食材 ${catalogItem.name}`, path)
    }

    for (const allergen of catalogItem.allergenTags || []) {
      if (allergenSet.has(normalizeText(allergen))) {
        pushIssue(issues, seen, 'ALLERGEN_VIOLATION', `${catalogItem.name} 违反过敏限制 ${allergen}`, path)
      }
    }
  }

  const dislikedNames = (request.dislikedIngredients || []).map(normalizeText).filter(Boolean)
  for (const { item, path } of recipeItems) {
    const catalogItem = catalogMap.get(item.ingredientId)
    const candidateNames = [
      normalizeText(item.name),
      ...((catalogItem && catalogItem.aliases) || []).map(normalizeText)
    ]

    if (dislikedNames.some((name) => candidateNames.some((candidate) => candidate && (candidate.includes(name) || name.includes(candidate))))) {
      pushIssue(issues, seen, 'DISLIKED_INGREDIENT', `使用了用户填写的不喜欢食材 ${item.name}`, path)
    }
  }

  const declaredAllergens = new Set((recipe.allergenTags || []).map(normalizeText))
  const computedAllergens = new Set()
  for (const { item } of recipeItems) {
    const catalogItem = catalogMap.get(item.ingredientId)
    for (const allergen of (catalogItem && catalogItem.allergenTags) || []) {
      computedAllergens.add(normalizeText(allergen))
    }
  }
  for (const allergen of computedAllergens) {
    if (!declaredAllergens.has(allergen)) {
      pushIssue(issues, seen, 'ALLERGEN_METADATA_MISMATCH', `过敏原标记缺少 ${allergen}`, 'allergenTags')
    }
  }
  for (const allergen of declaredAllergens) {
    if (allergenSet.has(allergen)) {
      pushIssue(issues, seen, 'ALLERGEN_VIOLATION', `菜谱包含用户过敏项 ${allergen}`, 'allergenTags')
    }
  }

  for (const [index, step] of (recipe.steps || []).entries()) {
    if (step.order !== index + 1) {
      pushIssue(issues, seen, 'STEP_ORDER_INVALID', `步骤序号应连续为 ${index + 1}`, `steps[${index}].order`)
    }

    for (const ingredientId of step.ingredientIds || []) {
      if (!catalogMap.has(ingredientId)) {
        pushIssue(issues, seen, 'INGREDIENT_ID_NOT_FOUND', `步骤使用的食材 ID ${ingredientId} 不存在`, `steps[${index}].ingredientIds`)
      } else if (!declaredIds.has(ingredientId)) {
        pushIssue(issues, seen, 'STEP_UNDECLARED_INGREDIENT', `步骤使用了清单外食材 ${catalogMap.get(ingredientId).name}`, `steps[${index}]`)
      }
    }

    const normalizedStepText = normalizeText(step.text)
    for (const catalogItem of request.ingredientCatalog || []) {
      const names = [catalogItem.name, ...(catalogItem.aliases || [])]
        .map(normalizeText)
        .filter((name) => name.length >= 2)
      if (!declaredIds.has(catalogItem.id) && names.some((name) => normalizedStepText.includes(name))) {
        pushIssue(issues, seen, 'STEP_UNDECLARED_INGREDIENT', `步骤文字出现清单外食材 ${catalogItem.name}`, `steps[${index}].text`)
      }
    }

    if (DANGEROUS_OPERATION_PATTERNS.some((pattern) => pattern.test(step.text))) {
      pushIssue(issues, seen, 'DANGEROUS_OPERATION', `步骤 ${step.order} 包含明显危险操作`, `steps[${index}].text`)
    }
  }

  if (!Number.isInteger(recipe.timeMinutes) || recipe.timeMinutes < 1 || recipe.timeMinutes > request.maxTimeMinutes) {
    pushIssue(issues, seen, 'TIME_INVALID', `所需时间必须在 1 到 ${request.maxTimeMinutes} 分钟内`, 'timeMinutes')
  }

  if (!DIFFICULTY_RANK[recipe.difficulty]
    || DIFFICULTY_RANK[recipe.difficulty] > DIFFICULTY_RANK[request.maxDifficulty]) {
    pushIssue(issues, seen, 'DIFFICULTY_INVALID', `难度不能超过 ${request.maxDifficulty}`, 'difficulty')
  }

  if (!Number.isInteger(recipe.servings) || recipe.servings !== request.servings) {
    pushIssue(issues, seen, 'SERVINGS_INVALID', `份量必须为 ${request.servings} 人份`, 'servings')
  }

  for (const [index, tool] of (recipe.requiredTools || []).entries()) {
    if (!availableToolSet.has(normalizeText(tool))) {
      pushIssue(issues, seen, 'TOOL_UNAVAILABLE', `使用了用户没有的关键厨具 ${tool}`, `requiredTools[${index}]`)
    }
  }

  for (const [index, item] of (recipe.substitutions || []).entries()) {
    for (const [field, id] of [
      ['ingredientId', item.ingredientId],
      ['substituteIngredientId', item.substituteIngredientId]
    ]) {
      const catalogItem = catalogMap.get(id)
      if (!catalogItem) {
        pushIssue(issues, seen, 'INGREDIENT_ID_NOT_FOUND', `替代食材 ID ${id} 不存在`, `substitutions[${index}].${field}`)
        continue
      }

      const nameField = field === 'ingredientId' ? 'ingredientName' : 'substituteName'
      if (normalizeText(item[nameField]) !== normalizeText(catalogItem.name)) {
        pushIssue(issues, seen, 'INGREDIENT_NAME_MISMATCH', `${id} 的替代食材名称与食材库不一致`, `substitutions[${index}].${nameField}`)
      }

      if ((catalogItem.allergenTags || []).some((tag) => allergenSet.has(normalizeText(tag)))) {
        pushIssue(issues, seen, 'ALLERGEN_VIOLATION', `替代食材 ${catalogItem.name} 违反过敏限制`, `substitutions[${index}].${field}`)
      }

      if (dislikedIdSet.has(id)) {
        pushIssue(issues, seen, 'DISLIKED_INGREDIENT', `替代方案使用了用户不喜欢的食材 ${catalogItem.name}`, `substitutions[${index}].${field}`)
      }

      const catalogNames = [catalogItem.name, ...(catalogItem.aliases || [])].map(normalizeText)
      if (dislikedNames.some((name) => catalogNames.some((candidate) => candidate && (candidate.includes(name) || name.includes(candidate))))) {
        pushIssue(issues, seen, 'DISLIKED_INGREDIENT', `替代方案使用了用户填写的不喜欢食材 ${catalogItem.name}`, `substitutions[${index}].${field}`)
      }
    }

    if (!declaredIds.has(item.ingredientId)) {
      pushIssue(issues, seen, 'SUBSTITUTION_SOURCE_INVALID', '被替代食材不在菜谱清单中', `substitutions[${index}].ingredientId`)
    }
  }

  return issues
}

module.exports = {
  DANGEROUS_OPERATION_PATTERNS,
  validateGeneratedRecipeBusiness
}
