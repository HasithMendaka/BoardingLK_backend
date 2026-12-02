const bcrypt = require('bcrypt');
const authService = require('../services/auth.service');
const { signToken } = require('../utils/jwt');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const {
  EMAIL_REGEX,
  validateProfileFields,
  getDuplicateKeyMessage,
} = require('../utils/userValidation');

const SALT_ROUNDS = 10;
const SELF_REGISTER_ROLES = new Set(['customer', 'landlord']);

/**
 * Builds a sanitized user object and corresponding JWT token.
 * @param {object} user
 * @returns {{ token: string, user: object }}
 */
function buildAuthResponse(user) {
  const { password_hash: _ignored, ...safeUser } = user;

  const tokenPayload = {
    user_id: safeUser.user_id,
    email: safeUser.email,
    role: safeUser.role,
  };

  if (safeUser.profile?.customer_id) {
    tokenPayload.customer_id = safeUser.profile.customer_id;
  }
  if (safeUser.profile?.owner_id) {
    tokenPayload.owner_id = safeUser.profile.owner_id;
  }

  return {
    token: signToken(tokenPayload),
    user: safeUser,
  };
}

/**
 * Validates and normalizes the registration request body.
 * @param {object} body
 * @returns {{ error?: string, data?: object }}
 */
function validateRegisterBody(body = {}) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const role = typeof body.role === 'string' ? body.role.trim().toLowerCase() : 'customer';

  if (!email || !EMAIL_REGEX.test(email)) {
    return { error: 'A valid email address is required.' };
  }
  if (!password || password.length < 6) {
    return { error: 'Password must be at least 6 characters long.' };
  }
  if (!SELF_REGISTER_ROLES.has(role)) {
    return { error: "Role must be either 'customer' or 'landlord'." };
  }

  const { error, profileData } = validateProfileFields(body, role, { isUpdate: false });
  if (error) {
    return { error };
  }

  return {
    data: {
      email,
      password,
      role,
      ...profileData,
    },
  };
}

/**
 * POST /api/auth/register
 */
async function register(req, res, next) {
  const { error, data } = validateRegisterBody(req.body);
  if (error) {
    return sendError(res, 400, error);
  }

  try {
    const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);
    const createdUser = await authService.createUserWithProfile({
      ...data,
      passwordHash,
    });

    return sendSuccess(res, 201, buildAuthResponse(createdUser), 'Registration successful');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, getDuplicateKeyMessage(err));
    }
    return next(err);
  }
}

/**
 * POST /api/auth/login
 */
async function login(req, res, next) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return sendError(res, 400, 'Email and password are required.');
  }

  try {
    const user = await authService.findUserByEmail(email);
    if (!user) {
      return sendError(res, 401, 'Invalid email or password.');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return sendError(res, 401, 'Invalid email or password.');
    }

    if (user.status !== 'active') {
      return sendError(res, 403, `Account is ${user.status}. Please contact support.`);
    }

    const profile = await authService.findProfileByUser(user.user_id, user.role);
    return sendSuccess(res, 200, buildAuthResponse({ ...user, profile }), 'Login successful');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/auth/me
 */
async function getMe(req, res, next) {
  try {
    const user = await authService.findUserWithProfileById(req.user.user_id);
    if (!user) {
      return sendError(res, 404, 'User not found.');
    }

    if (user.status !== 'active') {
      return sendError(res, 403, `Account is ${user.status}. Please contact support.`);
    }

    return sendSuccess(res, 200, { user }, 'Authenticated user retrieved');
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/logout
 * Stateless JWT logout acknowledgement (client discards token).
 */
function logout(_req, res) {
  return sendSuccess(res, 200, null, 'Logged out successfully');
}

module.exports = {
  register,
  login,
  getMe,
  logout,
};
