const jwt = require('jsonwebtoken');
const env = require('../config/env');

/**
 * Signs a JWT payload using the configured secret and expiration.
 * @param {object} payload
 * @param {import('jsonwebtoken').SignOptions} [options]
 * @returns {string}
 */
function signToken(payload, options = {}) {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
    ...options,
  });
}

/**
 * Verifies a JWT token and returns the decoded payload.
 * @param {string} token
 * @returns {object}
 */
function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}

module.exports = {
  signToken,
  verifyToken,
};
