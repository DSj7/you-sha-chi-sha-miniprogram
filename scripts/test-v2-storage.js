const assert = require('assert')
const fs = require('fs')
const path = require('path')
const ts = require('typescript')

require.extensions['.ts'] = function loadTs(module, filename) {
  const source = fs.readFileSync(filename, 'utf8')
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    },
    fileName: filename
  }).outputText

  module._compile(output, filename)
}

const { STORAGE_KEYS } = require('../miniprogram/utils/constants.ts')
const {
  migrateV2Storage,
  V2_COLLECTION_VERSION,
  V2_SCHEMA_VERSION
} = require('../miniprogram/utils/storage-migration.ts')
const {
  getStorageValue,
  readStorageValue,
  removeStorageValue,
  writeStorageValue
} = require('../miniprogram/utils/storage.ts')
const { normalizeUserProfile } = require('../miniprogram/stores/user.store.ts')

function clone(value) {
  return value === undefined ? undefined : structuredClone(value)
}

function installStorage(initial = {}, options = {}) {
  const values = new Map(Object.entries(clone(initial)))
  const failedWriteKeys = options.failedWriteKeys || new Set()
  const failedReadKeys = options.failedReadKeys || new Set()
  const failedRemoveKeys = options.failedRemoveKeys || new Set()
  const writes = []

  global.wx = {
    getStorageSync(key) {
      if (failedReadKeys.has(key)) {
        throw new Error('read failed')
      }

      return values.has(key) ? clone(values.get(key)) : ''
    },
    getStorageInfoSync() {
      return { keys: Array.from(values.keys()) }
    },
    setStorageSync(key, value) {
      if (failedWriteKeys.has(key)) {
        throw new Error('write failed')
      }

      writes.push(key)
      values.set(key, clone(value))
    },
    removeStorageSync(key) {
      if (failedRemoveKeys.has(key)) {
        throw new Error('remove failed')
      }

      values.delete(key)
    }
  }

  return { values, writes, failedWriteKeys, failedReadKeys, failedRemoveKeys }
}

function testLegacyMigrationAndIdempotency() {
  const legacyValue = ['ing_tomato', ' ing_egg ', 'ing_tomato', 'ing_unknown', 42, '']
  const storage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: legacyValue
  })

  const first = migrateV2Storage({ now: 1000 })
  assert.deepStrictEqual(first, {
    ok: true,
    status: 'migrated',
    migratedItemCount: 2
  })

  const pantry = storage.values.get(STORAGE_KEYS.pantryItemsV1)
  assert.strictEqual(pantry.version, V2_COLLECTION_VERSION)
  assert.strictEqual(pantry.updatedAt, 1000)
  assert.deepStrictEqual(pantry.items, [
    {
      id: 'pantry_ing_tomato',
      ingredientId: 'ing_tomato',
      name: '西红柿',
      quantity: 1,
      unit: '份',
      status: 'active',
      addedAt: 1000,
      updatedAt: 1000,
      note: ''
    },
    {
      id: 'pantry_ing_egg',
      ingredientId: 'ing_egg',
      name: '鸡蛋',
      quantity: 1,
      unit: '份',
      status: 'active',
      addedAt: 1000,
      updatedAt: 1000,
      note: ''
    }
  ])
  assert.deepStrictEqual(storage.values.get(STORAGE_KEYS.selectedIngredientIds), legacyValue)
  assert.strictEqual(storage.values.get(STORAGE_KEYS.v2SchemaVersion), V2_SCHEMA_VERSION)

  const beforeSecondRun = clone(pantry)
  const pantryWriteCount = storage.writes.filter((key) => key === STORAGE_KEYS.pantryItemsV1).length
  const second = migrateV2Storage({ now: 2000 })

  assert.deepStrictEqual(second, {
    ok: true,
    status: 'already-current',
    migratedItemCount: 0
  })
  assert.deepStrictEqual(storage.values.get(STORAGE_KEYS.pantryItemsV1), beforeSecondRun)
  assert.strictEqual(
    storage.writes.filter((key) => key === STORAGE_KEYS.pantryItemsV1).length,
    pantryWriteCount
  )
}

function testMissingLegacyCreatesEmptyCollection() {
  const storage = installStorage()
  const result = migrateV2Storage({ now: 3000 })

  assert.strictEqual(result.ok, true)
  assert.strictEqual(result.status, 'migrated')
  assert.strictEqual(result.migratedItemCount, 0)
  assert.deepStrictEqual(storage.values.get(STORAGE_KEYS.pantryItemsV1), {
    version: V2_COLLECTION_VERSION,
    updatedAt: 3000,
    items: []
  })
}

function testExistingV2DataWins() {
  const existing = {
    version: V2_COLLECTION_VERSION,
    updatedAt: 4000,
    items: [{
      id: 'pantry_existing',
      ingredientId: 'ing_legacy_removed',
      quantity: 2,
      unit: '份',
      status: 'available',
      createdAt: 4000,
      updatedAt: 4000
    }]
  }
  const storage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: ['ing_tomato'],
    [STORAGE_KEYS.pantryItemsV1]: existing
  })

  const result = migrateV2Storage({ now: 5000 })
  assert.strictEqual(result.status, 'already-current')
  assert.deepStrictEqual(storage.values.get(STORAGE_KEYS.pantryItemsV1), existing)
  assert.strictEqual(storage.values.get(STORAGE_KEYS.v2SchemaVersion), V2_SCHEMA_VERSION)
}

function testInvalidOrNewerDataIsNeverOverwritten() {
  const invalid = {
    version: V2_COLLECTION_VERSION,
    updatedAt: 6000,
    items: 'damaged'
  }
  const invalidStorage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: ['ing_tomato'],
    [STORAGE_KEYS.pantryItemsV1]: invalid
  })

  const invalidResult = migrateV2Storage({ now: 7000 })
  assert.deepStrictEqual(invalidResult, {
    ok: false,
    status: 'invalid-existing-data',
    migratedItemCount: 0
  })
  assert.deepStrictEqual(invalidStorage.values.get(STORAGE_KEYS.pantryItemsV1), invalid)
  assert.strictEqual(invalidStorage.values.has(STORAGE_KEYS.v2SchemaVersion), false)

  const invalidItem = {
    version: V2_COLLECTION_VERSION,
    updatedAt: 6000,
    items: [{
      id: 'pantry_broken',
      ingredientId: 'ing_tomato',
      quantity: '1',
      unit: '份',
      status: 'available',
      createdAt: 6000,
      updatedAt: 6000
    }]
  }
  const invalidItemStorage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: ['ing_egg'],
    [STORAGE_KEYS.pantryItemsV1]: invalidItem
  })
  const invalidItemResult = migrateV2Storage({ now: 7000 })
  assert.strictEqual(invalidItemResult.status, 'invalid-existing-data')
  assert.deepStrictEqual(invalidItemStorage.values.get(STORAGE_KEYS.pantryItemsV1), invalidItem)
  assert.deepStrictEqual(invalidItemStorage.values.get(STORAGE_KEYS.selectedIngredientIds), ['ing_egg'])
  assert.deepStrictEqual(invalidItemStorage.writes, [])

  const emptyStringStorage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: ['ing_tomato'],
    [STORAGE_KEYS.pantryItemsV1]: ''
  })
  const emptyStringResult = migrateV2Storage({ now: 7000 })
  assert.strictEqual(emptyStringResult.status, 'invalid-existing-data')
  assert.strictEqual(emptyStringStorage.values.get(STORAGE_KEYS.pantryItemsV1), '')
  assert.deepStrictEqual(emptyStringStorage.writes, [])

  const futureStorage = installStorage({
    [STORAGE_KEYS.v2SchemaVersion]: V2_SCHEMA_VERSION + 1,
    [STORAGE_KEYS.selectedIngredientIds]: ['ing_tomato']
  })
  const futureResult = migrateV2Storage({ now: 8000 })
  assert.strictEqual(futureResult.status, 'unsupported-newer-version')
  assert.strictEqual(futureStorage.values.has(STORAGE_KEYS.pantryItemsV1), false)
}

function testInvalidLegacyValueIsPreserved() {
  const invalidLegacy = { ingredientId: 'ing_tomato' }
  const storage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: invalidLegacy
  })

  const result = migrateV2Storage({ now: 8500 })
  assert.strictEqual(result.status, 'invalid-existing-data')
  assert.deepStrictEqual(storage.values.get(STORAGE_KEYS.selectedIngredientIds), invalidLegacy)
  assert.strictEqual(storage.values.has(STORAGE_KEYS.pantryItemsV1), false)
  assert.strictEqual(storage.values.has(STORAGE_KEYS.v2SchemaVersion), false)
  assert.deepStrictEqual(storage.writes, [])
}

function testWriteFailureCanRecoverWithoutDuplication() {
  const failedKeys = new Set([STORAGE_KEYS.v2SchemaVersion])
  const storage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: ['ing_tomato']
  }, {
    failedWriteKeys: failedKeys
  })

  const first = migrateV2Storage({ now: 9000 })
  assert.strictEqual(first.status, 'write-failed')
  assert.strictEqual(storage.values.has(STORAGE_KEYS.pantryItemsV1), true)
  assert.strictEqual(storage.values.has(STORAGE_KEYS.v2SchemaVersion), false)

  const pantryAfterPartialWrite = clone(storage.values.get(STORAGE_KEYS.pantryItemsV1))
  failedKeys.delete(STORAGE_KEYS.v2SchemaVersion)

  const retry = migrateV2Storage({ now: 10000 })
  assert.strictEqual(retry.status, 'already-current')
  assert.deepStrictEqual(storage.values.get(STORAGE_KEYS.pantryItemsV1), pantryAfterPartialWrite)
  assert.strictEqual(storage.values.get(STORAGE_KEYS.v2SchemaVersion), V2_SCHEMA_VERSION)

  const pantryFailureKeys = new Set([STORAGE_KEYS.pantryItemsV1])
  const pantryFailureStorage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: ['ing_egg']
  }, {
    failedWriteKeys: pantryFailureKeys
  })
  const pantryFailure = migrateV2Storage({ now: 11000 })
  assert.strictEqual(pantryFailure.status, 'write-failed')
  assert.strictEqual(pantryFailureStorage.values.has(STORAGE_KEYS.pantryItemsV1), false)
  assert.strictEqual(pantryFailureStorage.values.has(STORAGE_KEYS.v2SchemaVersion), false)

  pantryFailureKeys.delete(STORAGE_KEYS.pantryItemsV1)
  const pantryRetry = migrateV2Storage({ now: 12000 })
  assert.strictEqual(pantryRetry.status, 'migrated')
  assert.strictEqual(pantryFailureStorage.values.get(STORAGE_KEYS.pantryItemsV1).items.length, 1)
  assert.deepStrictEqual(
    pantryFailureStorage.values.get(STORAGE_KEYS.selectedIngredientIds),
    ['ing_egg']
  )
}

function testReadFailureDoesNotWrite() {
  const failedReadKeys = new Set([STORAGE_KEYS.v2SchemaVersion])
  const storage = installStorage({
    [STORAGE_KEYS.selectedIngredientIds]: ['ing_tomato']
  }, {
    failedReadKeys
  })

  const result = migrateV2Storage({ now: 12500 })
  assert.strictEqual(result.status, 'read-failed')
  assert.deepStrictEqual(storage.writes, [])
  assert.strictEqual(storage.values.has(STORAGE_KEYS.pantryItemsV1), false)
}

function testStorageResultsRemainBackwardCompatible() {
  const failedReadKeys = new Set(['broken-read'])
  const failedWriteKeys = new Set(['broken-write'])
  const failedRemoveKeys = new Set(['broken-remove'])
  const storage = installStorage({ keep: { value: 1 }, remove: true }, {
    failedReadKeys,
    failedWriteKeys,
    failedRemoveKeys
  })

  assert.deepStrictEqual(readStorageValue('keep'), {
    ok: true,
    exists: true,
    value: { value: 1 }
  })
  assert.deepStrictEqual(readStorageValue('missing'), { ok: true, exists: false })
  storage.values.set('legacy-empty-string', '')
  assert.strictEqual(getStorageValue('legacy-empty-string', 'fallback'), 'fallback')
  assert.strictEqual(getStorageValue('broken-read', 'fallback'), 'fallback')
  assert.deepStrictEqual(writeStorageValue('broken-write', 1), {
    ok: false,
    error: 'STORAGE_WRITE_FAILED'
  })
  assert.deepStrictEqual(removeStorageValue('broken-remove'), {
    ok: false,
    error: 'STORAGE_REMOVE_FAILED'
  })
  assert.deepStrictEqual(removeStorageValue('remove'), { ok: true })
  assert.strictEqual(storage.values.has('remove'), false)
}

function testLegacyUserProfileGetsSafeLearningDefaults() {
  const profileWithoutLearningFields = normalizeUserProfile({
    nickname: '真正的旧用户',
    allergenTags: ['egg']
  })
  assert.deepStrictEqual(profileWithoutLearningFields.ingredientWeights, {})
  assert.deepStrictEqual(profileWithoutLearningFields.recipeTagWeights, {})
  assert.deepStrictEqual(profileWithoutLearningFields.tasteSignalWeights, {})
  assert.strictEqual(profileWithoutLearningFields.learningVersion, 1)
  assert.deepStrictEqual(profileWithoutLearningFields.allergenTags, ['egg'])

  const legacy = normalizeUserProfile({
    nickname: '旧用户',
    ingredientWeights: {
      ing_tomato: 99,
      ing_egg: -99,
      invalid: Number.NaN
    },
    learningVersion: 0
  })

  assert.strictEqual(legacy.nickname, '旧用户')
  assert.deepStrictEqual(legacy.ingredientWeights, {
    ing_tomato: 5,
    ing_egg: -5
  })
  assert.deepStrictEqual(legacy.recipeTagWeights, {})
  assert.deepStrictEqual(legacy.tasteSignalWeights, {})
  assert.strictEqual(legacy.learningVersion, 1)
}

function testCanonicalModelsAreDeclaredOnce() {
  const miniProgramDir = path.resolve(__dirname, '../miniprogram')
  const expected = new Map([
    ['PantryItem', 'pantry.ts'],
    ['ShoppingListItem', 'shopping-list.ts'],
    ['CookingSession', 'cooking.ts'],
    ['CookingFeedback', 'cooking.ts'],
    ['UserPreference', 'user.ts'],
    ['RecipeSubstitution', 'substitution.ts']
  ])
  const found = new Map(Array.from(expected.keys(), (name) => [name, []]))

  function listTypeScriptFiles(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const entryPath = path.join(directory, entry.name)
      return entry.isDirectory()
        ? listTypeScriptFiles(entryPath)
        : entry.name.endsWith('.ts')
          ? [entryPath]
          : []
    })
  }

  for (const filePath of listTypeScriptFiles(miniProgramDir)) {
    const filename = path.relative(path.join(miniProgramDir, 'models'), filePath).replace(/\\/g, '/')
    const source = fs.readFileSync(filePath, 'utf8')
    const sourceFile = ts.createSourceFile(filename, source, ts.ScriptTarget.ES2020, true)

    function visit(node) {
      const declarationName = (
        ts.isInterfaceDeclaration(node)
        || ts.isTypeAliasDeclaration(node)
        || ts.isClassDeclaration(node)
        || ts.isEnumDeclaration(node)
      ) && node.name
        ? node.name.text
        : ''

      if (declarationName && found.has(declarationName)) {
        let containsAny = false
        function findAny(child) {
          if (child.kind === ts.SyntaxKind.AnyKeyword) {
            containsAny = true
          }
          ts.forEachChild(child, findAny)
        }
        findAny(node)
        assert.strictEqual(containsAny, false, `${declarationName} 不应包含 any`)
        found.get(declarationName).push(filename)
      }
      ts.forEachChild(node, visit)
    }

    visit(sourceFile)
  }

  for (const [name, filename] of expected) {
    assert.deepStrictEqual(found.get(name), [filename], `${name} 必须只在 ${filename} 声明一次`)
  }

  const aiSource = fs.readFileSync(path.join(miniProgramDir, 'models', 'ai.ts'), 'utf8')
  assert(/import type \{ UserPreference \} from '\.\/user'/.test(aiSource))
  assert(/GeneratedRecipeSubstitution = RecipeSubstitution/.test(aiSource))
}

function testCloudProfilePreservesLearningFields() {
  const previousNodeEnv = process.env.NODE_ENV
  process.env.NODE_ENV = 'test'
  const userServicePath = require.resolve('../cloudfunctions/userService/index.js')
  delete require.cache[userServicePath]
  const { __test } = require(userServicePath)

  const normalized = __test.normalizeProfile({
    ingredientWeights: { ing_tomato: 2, ing_egg: -9 },
    recipeTagWeights: { 清淡: 1 },
    tasteSignalWeights: { too_salty: -1 },
    learningVersion: 2,
    updatedAt: 100
  })
  assert.deepStrictEqual(normalized.ingredientWeights, {
    ing_tomato: 2,
    ing_egg: -5
  })
  assert.deepStrictEqual(normalized.recipeTagWeights, { 清淡: 1 })
  assert.deepStrictEqual(normalized.tasteSignalWeights, { too_salty: -1 })
  assert.strictEqual(normalized.learningVersion, 2)

  const remoteWins = __test.mergeProfiles(
    { ingredientWeights: { ing_tomato: 3 }, updatedAt: 200 },
    { ingredientWeights: { ing_tomato: -2 }, updatedAt: 100 }
  )
  assert.strictEqual(remoteWins.ingredientWeights.ing_tomato, 3)

  const localWins = __test.mergeProfiles(
    { ingredientWeights: { ing_tomato: 3 }, updatedAt: 100 },
    { ingredientWeights: { ing_tomato: -2 }, updatedAt: 200 }
  )
  assert.strictEqual(localWins.ingredientWeights.ing_tomato, -2)

  if (previousNodeEnv === undefined) {
    delete process.env.NODE_ENV
  } else {
    process.env.NODE_ENV = previousNodeEnv
  }
}

testLegacyMigrationAndIdempotency()
testMissingLegacyCreatesEmptyCollection()
testExistingV2DataWins()
testInvalidOrNewerDataIsNeverOverwritten()
testInvalidLegacyValueIsPreserved()
testWriteFailureCanRecoverWithoutDuplication()
testReadFailureDoesNotWrite()
testStorageResultsRemainBackwardCompatible()
testLegacyUserProfileGetsSafeLearningDefaults()
testCanonicalModelsAreDeclaredOnce()
testCloudProfilePreservesLearningFields()

console.log('V2 阶段 0 测试通过：统一模型、旧库存迁移、幂等、损坏保护、写入恢复和旧用户偏好默认值。')
