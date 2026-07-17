function ok(data) {
  return {
    ok: true,
    data
  }
}

function fail(error, message) {
  return {
    ok: false,
    error,
    message
  }
}

let cloudSdk = null

function getCloud() {
  if (cloudSdk) {
    return cloudSdk
  }

  try {
    cloudSdk = require('wx-server-sdk')
    cloudSdk.init({
      env: cloudSdk.DYNAMIC_CURRENT_ENV
    })
    return cloudSdk
  } catch (_error) {
    if (process.env.NODE_ENV === 'test') {
      return global.__TEST_WX_CLOUD__
    }

    return null
  }
}

function getOpenId(cloud) {
  const context = cloud && typeof cloud.getWXContext === 'function'
    ? cloud.getWXContext()
    : null

  return context && context.OPENID ? context.OPENID : ''
}

function uniqueStrings(values, limit) {
  if (!Array.isArray(values)) {
    return []
  }

  return Array.from(new Set(
    values
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
  )).slice(0, limit)
}

function normalizePreferenceWeights(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }

  return Object.fromEntries(
    Object.entries(value)
      .map(([key, weight]) => [key.trim(), weight])
      .filter(([key, weight]) => key && typeof weight === 'number' && Number.isFinite(weight))
      .slice(0, 300)
      .map(([key, weight]) => [key, Math.max(-5, Math.min(5, weight))])
  )
}

function normalizeProfile(profile) {
  const raw = profile && typeof profile === 'object' ? profile : {}
  const familySize = typeof raw.familySize === 'number' && Number.isFinite(raw.familySize)
    ? Math.max(1, Math.min(20, Math.round(raw.familySize)))
    : 2

  return {
    nickname: typeof raw.nickname === 'string' && raw.nickname.trim() ? raw.nickname.trim().slice(0, 40) : '厨房探索者',
    avatarText: typeof raw.avatarText === 'string' && raw.avatarText.trim() ? raw.avatarText.trim().slice(0, 2) : '食',
    slogan: typeof raw.slogan === 'string' && raw.slogan.trim() ? raw.slogan.trim().slice(0, 120) : '看看家里有啥，就吃点好吃的。',
    tasteTags: uniqueStrings(raw.tasteTags, 20),
    dislikedIngredientIds: uniqueStrings(raw.dislikedIngredientIds, 80),
    dislikedIngredients: uniqueStrings(raw.dislikedIngredients, 30),
    allergenTags: uniqueStrings(raw.allergenTags, 20),
    dietTypes: uniqueStrings(raw.dietTypes, 12),
    maxTimeMinutes: typeof raw.maxTimeMinutes === 'number' && Number.isFinite(raw.maxTimeMinutes)
      ? Math.max(5, Math.min(240, Math.round(raw.maxTimeMinutes)))
      : undefined,
    maxDifficulty: ['easy', 'medium', 'hard'].includes(raw.maxDifficulty) ? raw.maxDifficulty : undefined,
    availableTools: uniqueStrings(raw.availableTools, 40),
    commonIngredientIds: uniqueStrings(raw.commonIngredientIds, 80),
    familySize,
    ingredientWeights: normalizePreferenceWeights(raw.ingredientWeights),
    recipeTagWeights: normalizePreferenceWeights(raw.recipeTagWeights),
    tasteSignalWeights: normalizePreferenceWeights(raw.tasteSignalWeights),
    learningVersion: typeof raw.learningVersion === 'number'
      && Number.isInteger(raw.learningVersion)
      && raw.learningVersion >= 1
      ? raw.learningVersion
      : 1,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
    lastSyncedAt: Date.now(),
    syncStatus: 'synced'
  }
}

function mergeProfiles(remoteProfile, localProfile) {
  if (!remoteProfile) {
    return normalizeProfile(localProfile)
  }

  const remote = normalizeProfile(remoteProfile)
  const local = normalizeProfile(localProfile)
  const localWins = local.updatedAt >= remote.updatedAt
  const base = localWins ? local : remote
  const mergeWeights = (remoteWeights, localWeights) => localWins
    ? { ...remoteWeights, ...localWeights }
    : { ...localWeights, ...remoteWeights }

  return normalizeProfile({
    ...base,
    tasteTags: Array.from(new Set([...remote.tasteTags, ...local.tasteTags])),
    dislikedIngredientIds: Array.from(new Set([...remote.dislikedIngredientIds, ...local.dislikedIngredientIds])),
    dislikedIngredients: Array.from(new Set([...remote.dislikedIngredients, ...local.dislikedIngredients])),
    allergenTags: Array.from(new Set([...remote.allergenTags, ...local.allergenTags])),
    dietTypes: Array.from(new Set([...remote.dietTypes, ...local.dietTypes])),
    availableTools: localWins ? local.availableTools : remote.availableTools,
    commonIngredientIds: Array.from(new Set([...remote.commonIngredientIds, ...local.commonIngredientIds])),
    ingredientWeights: mergeWeights(remote.ingredientWeights, local.ingredientWeights),
    recipeTagWeights: mergeWeights(remote.recipeTagWeights, local.recipeTagWeights),
    tasteSignalWeights: mergeWeights(remote.tasteSignalWeights, local.tasteSignalWeights),
    learningVersion: Math.max(remote.learningVersion, local.learningVersion),
    updatedAt: Math.max(remote.updatedAt, local.updatedAt, Date.now())
  })
}

async function getProfile(db, openid) {
  const result = await db.collection('user_profiles')
    .where({ ownerOpenId: openid })
    .limit(1)
    .get()

  return result && result.data && result.data[0] ? result.data[0] : null
}

async function saveProfile(db, openid, profile) {
  const existing = await getProfile(db, openid)
  const mergedProfile = mergeProfiles(existing && existing.profile, profile)
  const now = typeof db.serverDate === 'function' ? db.serverDate() : new Date()

  if (existing && existing._id) {
    await db.collection('user_profiles').doc(existing._id).update({
      data: {
        profile: mergedProfile,
        updatedAt: now
      }
    })
  } else {
    await db.collection('user_profiles').add({
      data: {
        ownerOpenId: openid,
        profile: mergedProfile,
        createdAt: now,
        updatedAt: now
      }
    })
  }

  return mergedProfile
}

exports.main = async (event) => {
  const action = event && event.action

  if (!action || action === 'health') {
    return ok({
      service: 'userService',
      status: 'ready'
    })
  }

  const cloud = getCloud()
  const openid = getOpenId(cloud)

  if (!cloud || !openid) {
    return fail('AUTH_REQUIRED', 'User cloud context is not available.')
  }

  const db = cloud.database()

  if (action === 'getProfile') {
    const record = await getProfile(db, openid)
    return ok({
      profile: record && record.profile ? normalizeProfile(record.profile) : null
    })
  }

  if (action === 'saveProfile') {
    const profile = await saveProfile(db, openid, event.profile)
    return ok({ profile })
  }

  return fail('INVALID_ACTION', 'Unsupported userService action.')
}

if (process.env.NODE_ENV === 'test') {
  exports.__test = {
    normalizeProfile,
    mergeProfiles
  }
}
