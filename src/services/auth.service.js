const { pool } = require('../config/db');

const PROFILE_QUERIES = {
  customer: `
    SELECT customer_id, user_id, nic, full_name, phone, date_of_birth, gender, address, created_at, updated_at
    FROM Customer
    WHERE user_id = ?
    LIMIT 1
  `,
  landlord: `
    SELECT owner_id, user_id, nic, full_name, phone, description, created_at, updated_at
    FROM Landlord
    WHERE user_id = ?
    LIMIT 1
  `,
};

/**
 * Fetches a user record (including password_hash for authentication) by email.
 * @param {string} email
 * @returns {Promise<object|null>}
 */
async function findUserByEmail(email) {
  const [rows] = await pool.query(
    `SELECT user_id, email, password_hash, role, status, created_at, updated_at
     FROM User
     WHERE email = ?
     LIMIT 1`,
    [email]
  );
  return rows[0] || null;
}

/**
 * Fetches the role-specific profile row (Customer or Landlord) for a user.
 * @param {number} userId
 * @param {'customer'|'landlord'|'admin'} role
 * @param {import('mysql2/promise').Pool|import('mysql2/promise').PoolConnection} [executor]
 * @returns {Promise<object|null>}
 */
async function findProfileByUser(userId, role, executor = pool) {
  const query = PROFILE_QUERIES[role];
  if (!query) {
    return null;
  }

  const [rows] = await executor.query(query, [userId]);
  return rows[0] || null;
}

/**
 * Fetches a safe user object (without password_hash) together with their profile.
 * @param {number} userId
 * @returns {Promise<object|null>}
 */
async function findUserWithProfileById(userId) {
  const [rows] = await pool.query(
    `SELECT user_id, email, role, status, created_at, updated_at
     FROM User
     WHERE user_id = ?
     LIMIT 1`,
    [userId]
  );

  const user = rows[0];
  if (!user) {
    return null;
  }

  const profile = await findProfileByUser(user.user_id, user.role);
  return { ...user, profile };
}

/**
 * Creates a User and matching Customer or Landlord profile atomically in a transaction.
 * @param {object} data
 * @returns {Promise<object>}
 */
async function createUserWithProfile(data) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [userResult] = await connection.query(
      `INSERT INTO User (email, password_hash, role, status)
       VALUES (?, ?, ?, ?)`,
      [data.email, data.passwordHash, data.role, data.status || 'active']
    );

    const userId = userResult.insertId;

    if (data.role === 'customer') {
      await connection.query(
        `INSERT INTO Customer (user_id, nic, full_name, phone, date_of_birth, gender, address)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          data.nic,
          data.full_name,
          data.phone,
          data.date_of_birth || null,
          data.gender || null,
          data.address || null,
        ]
      );
    } else if (data.role === 'landlord') {
      await connection.query(
        `INSERT INTO Landlord (user_id, nic, full_name, phone, description)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, data.nic, data.full_name, data.phone, data.description || null]
      );
    }

    const [userRows] = await connection.query(
      `SELECT user_id, email, role, status, created_at, updated_at
       FROM User
       WHERE user_id = ?
       LIMIT 1`,
      [userId]
    );

    const profile = await findProfileByUser(userId, data.role, connection);
    await connection.commit();

    return { ...userRows[0], profile };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

module.exports = {
  findUserByEmail,
  findProfileByUser,
  findUserWithProfileById,
  createUserWithProfile,
};
