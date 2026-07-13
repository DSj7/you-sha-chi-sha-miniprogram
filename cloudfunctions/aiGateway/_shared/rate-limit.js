function todayKey(date, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timeZone || 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date)
}

async function checkUserLimit(cloud, openid, limit, timeZone) {
  const db = cloud.database()
  const date = todayKey(new Date(), timeZone)
  const key = `${openid}_${date}`
  const collection = db.collection('ai_daily_limits')

  return db.runTransaction(async (transaction) => {
    const docRef = collection.doc(key)
    let current = 0

    try {
      const record = await transaction.get(docRef)
      current = record && record.data && Number(record.data.count) || 0
    } catch (_error) {
      current = 0
    }

    if (current >= limit) {
      return false
    }

    const data = {
      _id: key,
      openid,
      date,
      count: current + 1,
      updatedAt: db.serverDate()
    }

    if (current === 0) {
      try {
        await transaction.create(collection, data)
      } catch (_error) {
        const latest = await transaction.get(docRef)
        const latestCount = latest && latest.data && Number(latest.data.count) || 0
        if (latestCount >= limit) {
          return false
        }

        await transaction.update(docRef, {
          count: db.command.inc(1),
          updatedAt: db.serverDate()
        })
      }
    } else {
      await transaction.update(docRef, {
        count: db.command.inc(1),
        updatedAt: db.serverDate()
      })
    }

    return true
  })
}

module.exports = {
  checkUserLimit,
  todayKey
}
