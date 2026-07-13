function ok(data, meta) {
  return {
    ok: true,
    data,
    requestId: meta && meta.requestId
  }
}

function fail(error, message, meta, details) {
  return {
    ok: false,
    error,
    message: message || error,
    requestId: meta && meta.requestId,
    ...(details || {})
  }
}

module.exports = {
  ok,
  fail
}
