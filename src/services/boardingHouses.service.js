const { pool } = require('../config/db');

const BOARDING_HOUSE_SELECT = `
  SELECT
    bh.boarding_id,
    bh.owner_id,
    bh.name,
    bh.description,
    bh.address,
    bh.city,
    bh.contact_no,
    bh.status,
    bh.created_at,
    bh.updated_at,
    l.full_name AS owner_name,
    l.phone AS owner_phone,
    (SELECT COUNT(*) FROM Room r WHERE r.boarding_id = bh.boarding_id) AS total_rooms,
    (SELECT COUNT(*) FROM Room r WHERE r.boarding_id = bh.boarding_id AND r.status = 'available') AS available_rooms,
    (SELECT COUNT(*) FROM Review rev WHERE rev.boarding_id = bh.boarding_id AND rev.status = 'approved') AS total_reviews,
    (SELECT COALESCE(ROUND(AVG(rev.rating), 2), 0) FROM Review rev WHERE rev.boarding_id = bh.boarding_id AND rev.status = 'approved') AS average_rating
  FROM BoardingHouse bh
  INNER JOIN Landlord l ON l.owner_id = bh.owner_id
`;

const ALLOWED_UPDATE_FIELDS = new Set([
  'owner_id',
  'name',
  'description',
  'address',
  'city',
  'contact_no',
  'status',
]);

/**
 * Resolves owner_id for a given user_id.
 * @param {number} userId
 * @returns {Promise<number|null>}
 */
async function getOwnerIdByUserId(userId) {
  const [rows] = await pool.query(
    `SELECT owner_id FROM Landlord WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  return rows[0]?.owner_id || null;
}

/**
 * Checks whether a Landlord row exists by owner_id.
 * @param {number} ownerId
 * @returns {Promise<boolean>}
 */
async function landlordExists(ownerId) {
  const [rows] = await pool.query(
    `SELECT owner_id FROM Landlord WHERE owner_id = ? LIMIT 1`,
    [ownerId]
  );
  return rows.length > 0;
}

/**
 * Fetches a single boarding house by ID with landlord & aggregate room/review stats.
 * @param {number} boardingId
 * @returns {Promise<object|null>}
 */
async function findBoardingHouseById(boardingId) {
  const [rows] = await pool.query(
    `${BOARDING_HOUSE_SELECT} WHERE bh.boarding_id = ? LIMIT 1`,
    [boardingId]
  );
  return rows[0] || null;
}

/**
 * Paginated boarding house query shared across public, landlord, and admin views.
 */
async function queryBoardingHouses({ ownerId, status, city, search, page = 1, limit = 10 } = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (ownerId) {
    conditions.push('bh.owner_id = ?');
    params.push(ownerId);
  }
  if (status) {
    conditions.push('bh.status = ?');
    params.push(status);
  }
  if (city) {
    conditions.push('LOWER(bh.city) = LOWER(?)');
    params.push(city);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(bh.name LIKE ? OR bh.address LIKE ? OR bh.city LIKE ?)');
    params.push(pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM BoardingHouse bh
     INNER JOIN Landlord l ON l.owner_id = bh.owner_id
     ${whereClause}`,
    params
  );

  const [boardingHouses] = await pool.query(
    `${BOARDING_HOUSE_SELECT}
     ${whereClause}
     ORDER BY bh.boarding_id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    boarding_houses: boardingHouses,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * Creates a new BoardingHouse.
 */
async function createBoardingHouse({
  ownerId,
  name,
  description,
  address,
  city,
  contactNo,
  status = 'pending',
}) {
  const [result] = await pool.query(
    `INSERT INTO BoardingHouse (owner_id, name, description, address, city, contact_no, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [ownerId, name, description || null, address, city, contactNo, status]
  );

  return findBoardingHouseById(result.insertId);
}

/**
 * Updates allowed fields of a BoardingHouse.
 */
async function updateBoardingHouse(boardingId, updates) {
  const entries = Object.entries(updates).filter(
    ([key, val]) => ALLOWED_UPDATE_FIELDS.has(key) && val !== undefined
  );

  if (entries.length === 0) {
    return findBoardingHouseById(boardingId);
  }

  const setClause = entries.map(([key]) => `\`${key}\` = ?`).join(', ');
  const values = entries.map(([, val]) => val);

  const [result] = await pool.query(
    `UPDATE BoardingHouse SET ${setClause} WHERE boarding_id = ?`,
    [...values, boardingId]
  );

  if (result.affectedRows === 0) {
    return null;
  }

  return findBoardingHouseById(boardingId);
}

/**
 * Updates a BoardingHouse status ('active' | 'inactive' | 'pending').
 */
async function updateBoardingHouseStatus(boardingId, status) {
  const [result] = await pool.query(
    `UPDATE BoardingHouse SET status = ? WHERE boarding_id = ?`,
    [status, boardingId]
  );

  if (result.affectedRows === 0) {
    return null;
  }

  return findBoardingHouseById(boardingId);
}

/**
 * Deletes a BoardingHouse (hard delete by default, or soft deactivation when soft=true).
 */
async function deleteBoardingHouseById(boardingId, { soft = false } = {}) {
  if (soft) {
    const [result] = await pool.query(
      `UPDATE BoardingHouse SET status = 'inactive' WHERE boarding_id = ?`,
      [boardingId]
    );
    return result.affectedRows > 0;
  }

  const [result] = await pool.query(
    `DELETE FROM BoardingHouse WHERE boarding_id = ?`,
    [boardingId]
  );
  return result.affectedRows > 0;
}

module.exports = {
  getOwnerIdByUserId,
  landlordExists,
  findBoardingHouseById,
  queryBoardingHouses,
  createBoardingHouse,
  updateBoardingHouse,
  updateBoardingHouseStatus,
  deleteBoardingHouseById,
};
