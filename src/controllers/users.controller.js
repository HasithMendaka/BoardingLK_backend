const bcrypt = require('bcrypt');
const usersService = require('../services/users.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const {
  EMAIL_REGEX,
  VALID_ROLES,
  VALID_STATUSES,
  parsePositiveInt,
  validateProfileFields,
  getDuplicateKeyMessage,
} = require('../utils/userValidation');

const SALT_ROUNDS = 10;

/**
 * Extracts and validates common update fields (email, optional password/status, profile).
 */
function buildUpdatePayload(body = {}, role, { allowStatus = false, allowPassword = false } = {}) {
  const userUpdates = {};

  if (body.email !== undefined) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || !EMAIL_REGEX.test(email)) {
      return { error: 'A valid email address is required.' };
    }
    userUpdates.email = email;
  }

  if (allowStatus && body.status !== undefined) {
    const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    if (!VALID_STATUSES.has(status)) {
      return { error: "Status must be 'active', 'inactive', or 'suspended'." };
    }
    userUpdates.status = status;
  }

  if (allowPassword && body.password !== undefined) {
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 6) {
      return { error: 'Password must be at least 6 characters long.' };
    }
    userUpdates.rawPassword = password;
  }

  const { error, profileData } = validateProfileFields(body, role, { isUpdate: true });
  if (error) {
    return { error };
  }

  if (Object.keys(userUpdates).length === 0 && Object.keys(profileData).length === 0) {
    return { error: 'Provide at least one valid field to update.' };
  }

  return { userUpdates, profileUpdates: profileData };
}

/**
 * GET /api/users/me
 */
async function getMyProfile(req, res, next) {
  try {
    const user = await usersService.findUserWithProfileById(req.user.user_id);
    if (!user) {
      return sendError(res, 404, 'User not found.');
    }
    return sendSuccess(res, 200, { user }, 'Profile retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/users/me
 */
async function updateMyProfile(req, res, next) {
  try {
    const existing = await usersService.findUserWithProfileById(req.user.user_id);
    if (!existing) {
      return sendError(res, 404, 'User not found.');
    }

    const { error, userUpdates, profileUpdates } = buildUpdatePayload(
      req.body,
      existing.role,
      { allowStatus: false, allowPassword: false }
    );
    if (error) {
      return sendError(res, 400, error);
    }

    const updatedUser = await usersService.updateUserAndProfile(
      existing.user_id,
      existing.role,
      { userUpdates, profileUpdates }
    );

    return sendSuccess(res, 200, { user: updatedUser }, 'Profile updated successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, getDuplicateKeyMessage(err));
    }
    return next(err);
  }
}

/**
 * PATCH /api/users/me/password
 */
async function changeMyPassword(req, res, next) {
  const currentPassword =
    typeof req.body?.current_password === 'string' ? req.body.current_password : '';
  const newPassword = typeof req.body?.new_password === 'string' ? req.body.new_password : '';

  if (!currentPassword || !newPassword) {
    return sendError(res, 400, 'current_password and new_password are required.');
  }
  if (newPassword.length < 6) {
    return sendError(res, 400, 'New password must be at least 6 characters long.');
  }
  if (currentPassword === newPassword) {
    return sendError(res, 400, 'New password must be different from current password.');
  }

  try {
    const credentials = await usersService.getUserCredentials(req.user.user_id);
    if (!credentials) {
      return sendError(res, 404, 'User not found.');
    }

    const matches = await bcrypt.compare(currentPassword, credentials.password_hash);
    if (!matches) {
      return sendError(res, 401, 'Current password is incorrect.');
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await usersService.updatePasswordHash(req.user.user_id, passwordHash);

    return sendSuccess(res, 200, null, 'Password updated successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/users/me
 * Soft-deactivates the authenticated user's account after password confirmation.
 */
async function deactivateMyAccount(req, res, next) {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    return sendError(res, 400, 'Password confirmation is required to deactivate your account.');
  }

  try {
    const credentials = await usersService.getUserCredentials(req.user.user_id);
    if (!credentials) {
      return sendError(res, 404, 'User not found.');
    }

    const matches = await bcrypt.compare(password, credentials.password_hash);
    if (!matches) {
      return sendError(res, 401, 'Password is incorrect.');
    }

    if (credentials.role === 'admin') {
      const activeAdmins = await usersService.countActiveUsersByRole('admin');
      if (activeAdmins <= 1) {
        return sendError(res, 400, 'Cannot deactivate the last active admin account.');
      }
    }

    await usersService.deleteUserById(req.user.user_id, { soft: true });
    return sendSuccess(res, 200, null, 'Account deactivated successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * Shared handler for GET /api/users, GET /api/admin/users, /customers, and /landlords.
 */
async function executeListUsers(req, res, next, fixedRole) {
  const role = fixedRole || (req.query.role ? String(req.query.role).trim().toLowerCase() : undefined);
  const status = req.query.status ? String(req.query.status).trim().toLowerCase() : undefined;
  const search = req.query.search ? String(req.query.search).trim() : undefined;

  if (role && !VALID_ROLES.has(role)) {
    return sendError(res, 400, "Invalid role filter. Use 'customer', 'landlord', or 'admin'.");
  }
  if (status && !VALID_STATUSES.has(status)) {
    return sendError(res, 400, "Invalid status filter. Use 'active', 'inactive', or 'suspended'.");
  }

  try {
    const result = await usersService.listUsers({
      page: req.query.page,
      limit: req.query.limit,
      role,
      status,
      search,
    });
    return sendSuccess(res, 200, result, 'Users retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

const listUsers = (req, res, next) => executeListUsers(req, res, next);

/**
 * GET /api/users/:id (Admin)
 */
async function getUserById(req, res, next) {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    return sendError(res, 400, 'Invalid user ID.');
  }

  try {
    const user = await usersService.findUserWithProfileById(userId);
    if (!user) {
      return sendError(res, 404, 'User not found.');
    }
    return sendSuccess(res, 200, { user }, 'User retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/users (Admin)
 */
async function createUser(req, res, next) {
  const body = req.body || {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const role = typeof body.role === 'string' ? body.role.trim().toLowerCase() : 'customer';
  const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : 'active';

  if (!email || !EMAIL_REGEX.test(email)) {
    return sendError(res, 400, 'A valid email address is required.');
  }
  if (!password || password.length < 6) {
    return sendError(res, 400, 'Password must be at least 6 characters long.');
  }
  if (!VALID_ROLES.has(role)) {
    return sendError(res, 400, "Role must be 'customer', 'landlord', or 'admin'.");
  }
  if (!VALID_STATUSES.has(status)) {
    return sendError(res, 400, "Status must be 'active', 'inactive', or 'suspended'.");
  }

  const { error, profileData } = validateProfileFields(body, role, { isUpdate: false });
  if (error) {
    return sendError(res, 400, error);
  }

  try {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const createdUser = await usersService.createUserWithProfile({
      email,
      passwordHash,
      role,
      status,
      ...profileData,
    });

    return sendSuccess(res, 201, { user: createdUser }, 'User created successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, getDuplicateKeyMessage(err));
    }
    return next(err);
  }
}

/**
 * PATCH /api/users/:id (Admin)
 */
async function updateUser(req, res, next) {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    return sendError(res, 400, 'Invalid user ID.');
  }

  try {
    const existing = await usersService.findUserWithProfileById(userId);
    if (!existing) {
      return sendError(res, 404, 'User not found.');
    }

    const { error, userUpdates, profileUpdates } = buildUpdatePayload(
      req.body,
      existing.role,
      { allowStatus: true, allowPassword: true }
    );
    if (error) {
      return sendError(res, 400, error);
    }

    if (
      userId === req.user.user_id &&
      userUpdates.status &&
      userUpdates.status !== 'active'
    ) {
      return sendError(res, 400, 'You cannot deactivate or suspend your own admin account.');
    }

    if (userUpdates.rawPassword) {
      userUpdates.password_hash = await bcrypt.hash(userUpdates.rawPassword, SALT_ROUNDS);
      delete userUpdates.rawPassword;
    }

    const updatedUser = await usersService.updateUserAndProfile(userId, existing.role, {
      userUpdates,
      profileUpdates,
    });

    return sendSuccess(res, 200, { user: updatedUser }, 'User updated successfully');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, 409, getDuplicateKeyMessage(err));
    }
    return next(err);
  }
}

/**
 * PATCH /api/users/:id/status (Admin) & PATCH /api/admin/users/:id/status
 */
async function updateUserStatus(req, res, next) {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    return sendError(res, 400, 'Invalid user ID.');
  }

  const status = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
  if (!VALID_STATUSES.has(status)) {
    return sendError(res, 400, "Status must be 'active', 'inactive', or 'suspended'.");
  }

  if (userId === req.user.user_id && status !== 'active') {
    return sendError(res, 400, 'You cannot deactivate or suspend your own account.');
  }

  try {
    const updatedUser = await usersService.updateUserStatus(userId, status);
    if (!updatedUser) {
      return sendError(res, 404, 'User not found.');
    }
    return sendSuccess(res, 200, { user: updatedUser }, 'User status updated successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/users/:id (Admin)
 */
async function deleteUser(req, res, next) {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    return sendError(res, 400, 'Invalid user ID.');
  }

  if (userId === req.user.user_id) {
    return sendError(res, 400, 'You cannot delete your own admin account here.');
  }

  const soft = String(req.query.soft || '').toLowerCase() === 'true';

  try {
    const deleted = await usersService.deleteUserById(userId, { soft });
    if (!deleted) {
      return sendError(res, 404, 'User not found.');
    }

    const message = soft ? 'User deactivated successfully' : 'User deleted successfully';
    return sendSuccess(res, 200, null, message);
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
      return sendError(
        res,
        409,
        'User has linked bookings or records and cannot be permanently deleted. Use ?soft=true or update status to inactive.'
      );
    }
    return next(err);
  }
}

/**
 * GET /api/users/landlords/:ownerId (Public)
 */
async function getPublicLandlordProfile(req, res, next) {
  const ownerId = parsePositiveInt(req.params.ownerId);
  if (!ownerId) {
    return sendError(res, 400, 'Invalid landlord owner ID.');
  }

  try {
    const landlord = await usersService.findPublicLandlordProfile(ownerId);
    if (!landlord) {
      return sendError(res, 404, 'Landlord not found.');
    }
    return sendSuccess(res, 200, { landlord }, 'Landlord profile retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/users/:id/password (Admin)
 */
async function resetUserPassword(req, res, next) {
  const userId = parsePositiveInt(req.params.id);
  if (!userId) {
    return sendError(res, 400, 'Invalid user ID.');
  }

  const newPassword = typeof req.body?.new_password === 'string' ? req.body.new_password : '';
  if (!newPassword || newPassword.length < 6) {
    return sendError(res, 400, 'new_password must be at least 6 characters long.');
  }

  try {
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    const updated = await usersService.updatePasswordHash(userId, passwordHash);
    if (!updated) {
      return sendError(res, 404, 'User not found.');
    }
    return sendSuccess(res, 200, null, 'User password reset successfully');
  } catch (err) {
    return next(err);
  }
}

function listUsersByFixedRole(fixedRole) {
  return (req, res, next) => executeListUsers(req, res, next, fixedRole);
}

module.exports = {
  getMyProfile,
  updateMyProfile,
  changeMyPassword,
  deactivateMyAccount,
  getPublicLandlordProfile,
  listUsers,
  listCustomers: listUsersByFixedRole('customer'),
  listLandlords: listUsersByFixedRole('landlord'),
  getUserById,
  createUser,
  updateUser,
  updateUserStatus,
  resetUserPassword,
  deleteUser,
};
