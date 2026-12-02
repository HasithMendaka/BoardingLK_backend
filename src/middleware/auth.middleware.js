const { pool } = require('../config/db');
const { verifyToken } = require('../utils/jwt');
const { sendError } = require('../utils/apiResponse');

/**
 * Resolves an authenticated active user from an Authorization header.
 * Returns `{ user }` on success or `{ statusCode, error }` on failure.
 */
async function resolveAuthenticatedUser(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { statusCode: 401, error: 'Authentication required. Provide a Bearer token.' };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return { statusCode: 401, error: 'Authentication token is missing.' };
  }

  try {
    const decoded = verifyToken(token);
    const [rows] = await pool.query(
      `SELECT user_id, email, role, status
       FROM User
       WHERE user_id = ?
       LIMIT 1`,
      [decoded.user_id]
    );

    const user = rows[0];
    if (!user) {
      return { statusCode: 401, error: 'User account no longer exists.' };
    }

    if (user.status !== 'active') {
      return {
        statusCode: 403,
        error: `Account is ${user.status}. Please contact support.`,
      };
    }

    return {
      user: {
        ...decoded,
        user_id: user.user_id,
        email: user.email,
        role: user.role,
        status: user.status,
      },
    };
  } catch (_err) {
    return { statusCode: 401, error: 'Invalid or expired authentication token.' };
  }
}

/**
 * Strict authentication middleware for protected routes.
 */
async function authenticate(req, res, next) {
  try {
    const result = await resolveAuthenticatedUser(req.headers.authorization);
    if (result.error) {
      return sendError(res, result.statusCode, result.error);
    }

    req.user = result.user;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Optional authentication middleware for public routes.
 * Attaches req.user when a valid active Bearer token is supplied,
 * otherwise falls back cleanly to anonymous access (req.user = null).
 */
async function optionalAuthenticate(req, _res, next) {
  if (!req.headers.authorization) {
    req.user = null;
    return next();
  }

  try {
    const result = await resolveAuthenticatedUser(req.headers.authorization);
    req.user = result.user || null;
  } catch (_err) {
    req.user = null;
  }

  return next();
}

authenticate.optional = optionalAuthenticate;

module.exports = authenticate;
