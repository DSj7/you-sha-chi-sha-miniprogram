function info(message, meta) {
  console.log(message, sanitize(meta))
}

function warn(message, meta) {
  console.warn(message, sanitize(meta))
}

function sanitize(meta) {
  if (!meta) {
    return {}
  }

  return {
    requestId: meta.requestId,
    action: meta.action,
    errorCode: meta.errorCode,
    durationMs: meta.durationMs,
    retryCount: meta.retryCount
  }
}

module.exports = {
  info,
  warn
}
