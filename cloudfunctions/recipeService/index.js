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

exports.main = async (event) => {
  const action = event && event.action

  if (!action || action === 'health') {
    return ok({
      service: 'recipeService',
      status: 'ready'
    })
  }

  return fail('INVALID_ACTION', 'Unsupported recipeService action.')
}
