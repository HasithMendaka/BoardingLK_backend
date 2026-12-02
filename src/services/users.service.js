const { pool } = require('../config/db');
const authService = require('./auth.service');

const ALLOWED_USER_UPDATE_FIELDS = new Set(['email', 'password_hash', 'status']);
const ALLOWED_PROFILE_UPDATE_FIELDS = {
  customer: new Set(['nic', 'full_name', 'phone', 'date_of_birth', 'gender', 'address']),
  landlord: new Set(['nic', 'full_name', 'phone', 'description']),
};

/**
 * Builds and executes a parameterized UPDATE statement for allowlisted columns.
 */
async function applyDynamicUpdate(connection, table, pkCol, pkVal, fields, allowedKeys) {
  const entries = Object.entries(fields).filter(
    ([key, val]) => allowedKeys.has(key) && val !== undefined
  );

  if (entries.length === 0) {
    return 0;
  }

  const setClause = entries.map(([key]) => `\`${key}\` = ?`).join(', ');
  const values = entries.map(([, val]) => val);

  const [result] = await connection.query(
    `UPDATE \`${table}\` SET ${setClause} WHERE \`${pkCol}\` = ?`,
    [...values, pkVal]
  );

  return result.affectedRows;
}

/**
 * Lists users with pagination, optional role/status filters, and keyword search.
 * @param {object} params
 * @returns {Promise<{ users: object[], pagination: object }>}
 */
async function listUsers({ page = 1, limit = 10, role, status, search } = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (role) {
    conditions.push('u.role = ?');
    params.push(role);
  }
  if (status) {
    conditions.push('u.status = ?');
    params.push(status);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      '(u.email LIKE ? OR c.full_name LIKE ? OR l.full_name LIKE ? OR c.phone LIKE ? OR l.phone LIKE ? OR c.nic LIKE ? OR l.nic LIKE ?)'
    );
    params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const baseJoins = `
    FROM User u
    LEFT JOIN Customer c ON c.user_id = u.user_id
    LEFT JOIN Landlord l ON l.user_id = u.user_id
  `;

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total ${baseJoins} ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT
       u.user_id,
       u.email,
       u.role,
       u.status,
       u.created_at,
       u.updated_at,
       c.customer_id,
       l.owner_id,
       COALESCE(c.full_name, l.full_name) AS full_name,
       COALESCE(c.phone, l.phone) AS phone,
       COALESCE(c.nic, l.nic) AS nic
     ${baseJoins}
     ${whereClause}
     ORDER BY u.user_id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    users: rows,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * Fetches user credentials (including password_hash) by user_id.
 * @param {number} userId
 * @returns {Promise<object|null>}
 */
async function getUserCredentials(userId) {
  const [rows] = await pool.query(
    `SELECT user_id, email, password_hash, role, status
     FROM User
     WHERE user_id = ?
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

/**
 * Counts active users for a given role.
 * @param {'customer'|'landlord'|'admin'} role
 * @returns {Promise<number>}
 */
async function countActiveUsersByRole(role) {
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM User WHERE role = ? AND status = 'active'`,
    [role]
  );
  return total;
}

/**
 * Updates User and matching Customer/Landlord profile atomically in a transaction.
 * @param {number} userId
 * @param {'customer'|'landlord'|'admin'} role
 * @param {{ userUpdates?: object, profileUpdates?: object }} updates
 * @returns {Promise<object|null>}
 */
async function updateUserAndProfile(userId, role, { userUpdates = {}, profileUpdates = {} }) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    await applyDynamicUpdate(
      connection,
      'User',
      'user_id',
      userId,
      userUpdates,
      ALLOWED_USER_UPDATE_FIELDS
    );

    const profileTable = role === 'customer' ? 'Customer' : role === 'landlord' ? 'Landlord' : null;
    if (profileTable) {
      await applyDynamicUpdate(
        connection,
        profileTable,
        'user_id',
        userId,
        profileUpdates,
        ALLOWED_PROFILE_UPDATE_FIELDS[role]
      );
    }

    await connection.commit();
    return authService.findUserWithProfileById(userId);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

/**
 * Updates a user's status and returns the updated user with profile.
 * @param {number} userId
 * @param {'active'|'inactive'|'suspended'} status
 * @returns {Promise<object|null>}
 */
async function updateUserStatus(userId, status) {
  const [result] = await pool.query(
    `UPDATE User SET status = ? WHERE user_id = ?`,
    [status, userId]
  );

  if (result.affectedRows === 0) {
    return null;
  }

  return authService.findUserWithProfileById(userId);
}

/**
 * Updates a user's password hash.
 * @param {number} userId
 * @param {string} passwordHash
 * @returns {Promise<boolean>}
 */
async function updatePasswordHash(userId, passwordHash) {
  const [result] = await pool.query(
    `UPDATE User SET password_hash = ? WHERE user_id = ?`,
    [passwordHash, userId]
  );
  return result.affectedRows > 0;
}

/**
 * Deletes a user (hard delete by default, or soft deactivation when soft=true).
 * @param {number} userId
 * @param {{ soft?: boolean }} [options]
 * @returns {Promise<boolean>}
 */
async function deleteUserById(userId, { soft = false } = {}) {
  if (soft) {
    const [result] = await pool.query(
      `UPDATE User SET status = 'inactive' WHERE user_id = ?`,
      [userId]
    );
    return result.affectedRows > 0;
  }

  const [result] = await pool.query(`DELETE FROM User WHERE user_id = ?`, [userId]);
  return result.affectedRows > 0;
}

/**
 * Fetches a landlord's public profile card (only for active accounts, omitting NIC/password).
 * @param {number} ownerId
 * @returns {Promise<object|null>}
 */
async function findPublicLandlordProfile(ownerId) {
  const [rows] = await pool.query(
    `SELECT
       l.owner_id,
       l.full_name,
       l.phone,
       l.description,
       l.created_at,
       (SELECT COUNT(*) FROM BoardingHouse bh WHERE bh.owner_id = l.owner_id AND bh.status = 'active') AS active_boarding_houses
     FROM Landlord l
     INNER JOIN User u ON u.user_id = l.user_id
     WHERE l.owner_id = ? AND u.status = 'active'
     LIMIT 1`,
    [ownerId]
  );
  return rows[0] || null;
}

module.exports = {
  findUserWithProfileById: authService.findUserWithProfileById,
  createUserWithProfile: authService.createUserWithProfile,
  listUsers,
  getUserCredentials,
  countActiveUsersByRole,
  updateUserAndProfile,
  updateUserStatus,
  updatePasswordHash,
  deleteUserById,
  findPublicLandlordProfile,
};
