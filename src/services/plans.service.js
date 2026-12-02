const { pool } = require('../config/db');

const CATEGORY_SELECT = `
  SELECT
    cat.category_id,
    cat.name,
    cat.description,
    cat.status,
    cat.created_at,
    cat.updated_at,
    (SELECT COUNT(*) FROM RentalPlan rp WHERE rp.category_id = cat.category_id) AS total_plans,
    (SELECT COUNT(*) FROM RentalPlan rp WHERE rp.category_id = cat.category_id AND rp.status = 'active') AS active_plans
  FROM Category cat
`;

const PLAN_SELECT = `
  SELECT
    rp.plan_id,
    rp.category_id,
    rp.plan_name,
    rp.duration_type,
    rp.duration_value,
    rp.description,
    rp.status,
    rp.created_at,
    rp.updated_at,
    cat.name AS category_name,
    cat.status AS category_status
  FROM RentalPlan rp
  INNER JOIN Category cat ON cat.category_id = rp.category_id
`;

const ALLOWED_CATEGORY_FIELDS = new Set(['name', 'description', 'status']);
const ALLOWED_PLAN_FIELDS = new Set([
  'category_id',
  'plan_name',
  'duration_type',
  'duration_value',
  'description',
  'status',
]);

async function applyUpdate(table, pkCol, pkVal, updates, allowedKeys) {
  const entries = Object.entries(updates).filter(
    ([key, val]) => allowedKeys.has(key) && val !== undefined
  );
  if (entries.length === 0) {
    return 0;
  }

  const setClause = entries.map(([key]) => `\`${key}\` = ?`).join(', ');
  const values = entries.map(([, val]) => val);

  const [result] = await pool.query(
    `UPDATE \`${table}\` SET ${setClause} WHERE \`${pkCol}\` = ?`,
    [...values, pkVal]
  );
  return result.affectedRows;
}

// ============================================================================
// Categories
// ============================================================================

async function findCategoryById(categoryId) {
  const [rows] = await pool.query(
    `${CATEGORY_SELECT} WHERE cat.category_id = ? LIMIT 1`,
    [categoryId]
  );
  return rows[0] || null;
}

async function listCategories({ status, search, page = 1, limit = 50 } = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('cat.status = ?');
    params.push(status);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(cat.name LIKE ? OR cat.description LIKE ?)');
    params.push(pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM Category cat ${whereClause}`,
    params
  );

  const [categories] = await pool.query(
    `${CATEGORY_SELECT}
     ${whereClause}
     ORDER BY cat.category_id ASC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    categories,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

async function createCategory({ name, description, status = 'active' }) {
  const [result] = await pool.query(
    `INSERT INTO Category (name, description, status) VALUES (?, ?, ?)`,
    [name, description || null, status]
  );
  return findCategoryById(result.insertId);
}

async function updateCategory(categoryId, updates) {
  await applyUpdate('Category', 'category_id', categoryId, updates, ALLOWED_CATEGORY_FIELDS);
  return findCategoryById(categoryId);
}

async function deleteCategoryById(categoryId, { soft = false } = {}) {
  if (soft) {
    const [result] = await pool.query(
      `UPDATE Category SET status = 'inactive' WHERE category_id = ?`,
      [categoryId]
    );
    return result.affectedRows > 0;
  }

  const [result] = await pool.query(`DELETE FROM Category WHERE category_id = ?`, [categoryId]);
  return result.affectedRows > 0;
}

// ============================================================================
// Rental Plans
// ============================================================================

async function findPlanById(planId) {
  const [rows] = await pool.query(`${PLAN_SELECT} WHERE rp.plan_id = ? LIMIT 1`, [planId]);
  return rows[0] || null;
}

async function listPlans({
  categoryId,
  durationType,
  status,
  categoryStatus,
  search,
  page = 1,
  limit = 50,
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (categoryId) {
    conditions.push('rp.category_id = ?');
    params.push(categoryId);
  }
  if (durationType) {
    conditions.push('rp.duration_type = ?');
    params.push(durationType);
  }
  if (status) {
    conditions.push('rp.status = ?');
    params.push(status);
  }
  if (categoryStatus) {
    conditions.push('cat.status = ?');
    params.push(categoryStatus);
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(rp.plan_name LIKE ? OR rp.description LIKE ? OR cat.name LIKE ?)');
    params.push(pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM RentalPlan rp
     INNER JOIN Category cat ON cat.category_id = rp.category_id
     ${whereClause}`,
    params
  );

  const [plans] = await pool.query(
    `${PLAN_SELECT}
     ${whereClause}
     ORDER BY rp.category_id ASC, rp.plan_id ASC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    plans,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

async function createPlan({
  categoryId,
  planName,
  durationType,
  durationValue,
  description,
  status = 'active',
}) {
  const [result] = await pool.query(
    `INSERT INTO RentalPlan (category_id, plan_name, duration_type, duration_value, description, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [categoryId, planName, durationType, durationValue, description || null, status]
  );
  return findPlanById(result.insertId);
}

async function updatePlan(planId, updates) {
  await applyUpdate('RentalPlan', 'plan_id', planId, updates, ALLOWED_PLAN_FIELDS);
  return findPlanById(planId);
}

async function deletePlanById(planId, { soft = false } = {}) {
  if (soft) {
    const [result] = await pool.query(
      `UPDATE RentalPlan SET status = 'inactive' WHERE plan_id = ?`,
      [planId]
    );
    return result.affectedRows > 0;
  }

  const [result] = await pool.query(`DELETE FROM RentalPlan WHERE plan_id = ?`, [planId]);
  return result.affectedRows > 0;
}

module.exports = {
  findCategoryById,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategoryById,
  findPlanById,
  listPlans,
  createPlan,
  updatePlan,
  deletePlanById,
};
