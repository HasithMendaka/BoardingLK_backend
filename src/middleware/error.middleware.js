const multer = require('multer');
const env = require('../config/env');
const { sendError } = require('../utils/apiResponse');

const MYSQL_ERROR_MAP = {
  ER_DUP_ENTRY: { status: 409, message: 'Duplicate record conflict.' },
  ER_NO_REFERENCED_ROW_2: { status: 400, message: 'Referenced parent record does not exist.' },
  ER_NO_REFERENCED_ROW: { status: 400, message: 'Referenced parent record does not exist.' },
  ER_ROW_IS_REFERENCED_2: {
    status: 409,
    message: 'Record is referenced by existing data and cannot be deleted.',
  },
  ER_ROW_IS_REFERENCED: {
    status: 409,
    message: 'Record is referenced by existing data and cannot be deleted.',
  },
  ER_CHECK_CONSTRAINT_VIOLATED: { status: 400, message: 'Database check constraint failed.' },
  ER_DATA_TOO_LONG: {
    status: 400,
    message: 'One or more field values exceed the maximum allowed length.',
  },
  ER_TRUNCATED_WRONG_VALUE: { status: 400, message: 'Invalid field format or value.' },
  ER_TRUNCATED_WRONG_VALUE_FOR_FIELD: { status: 400, message: 'Invalid field format or value.' },
  ER_BAD_NULL_ERROR: { status: 400, message: 'A required field value is missing.' },
  ECONNREFUSED: { status: 503, message: 'Database service is temporarily unavailable.' },
  PROTOCOL_CONNECTION_LOST: { status: 503, message: 'Database connection was lost.' },
  ETIMEDOUT: { status: 503, message: 'Database connection timed out.' },
};

/**
 * Global Express error-handling middleware.
 */
function errorHandler(err, _req, res, _next) {
  if (res.headersSent) {
    return undefined;
  }

  if (err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'Invalid JSON payload in request body.');
  }

  if (err.type === 'entity.too.large') {
    return sendError(res, 413, 'Request payload is too large.');
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 400, 'File too large. Maximum allowed size is 5 MB per image.');
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return sendError(
        res,
        400,
        "Invalid upload field or too many files. Upload up to 10 images under the 'images' field."
      );
    }
    return sendError(res, 400, `Upload error: ${err.message}`);
  }

  if (err.code && MYSQL_ERROR_MAP[err.code]) {
    const mapped = MYSQL_ERROR_MAP[err.code];
    if (mapped.status >= 500) {
      console.error('[DB Error]', err);
    }
    return sendError(res, mapped.status, mapped.message);
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode === 500 && env.NODE_ENV === 'production'
      ? 'Internal Server Error'
      : err.message || 'Internal Server Error';

  if (statusCode >= 500) {
    console.error('[Error]', err);
  }

  return sendError(res, statusCode, message);
}

module.exports = errorHandler;
