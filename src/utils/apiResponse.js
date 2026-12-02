/**
 * Sends a standardized success JSON response.
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {*} data
 * @param {string} [message]
 */
function sendSuccess(res, statusCode = 200, data = null, message = 'Success') {
  return res.status(statusCode).json({
    success: true,
    data,
    message,
  });
}

/**
 * Sends a standardized error JSON response.
 * Includes both `error` and `message` so any client convention reads it cleanly.
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {string} error
 * @param {*} [details]
 */
function sendError(res, statusCode = 500, error = 'Internal Server Error', details) {
  const payload = {
    success: false,
    error,
    message: error,
  };

  if (details !== undefined) {
    payload.details = details;
  }

  return res.status(statusCode).json(payload);
}

/**
 * Helper stub for scaffolded endpoints that are not yet implemented.
 * @param {import('express').Response} res
 * @param {string} [label]
 */
function sendNotImplemented(res, label = 'Endpoint') {
  return sendError(res, 501, `${label} is not implemented yet`);
}

module.exports = {
  sendSuccess,
  sendError,
  sendNotImplemented,
};
