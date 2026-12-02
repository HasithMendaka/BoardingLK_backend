const { pool } = require('../config/db');

const ALLOWED_WEB_REVIEW_STATUSES = ['approved', 'pending', 'hidden'];

const BASE_SELECT = `
  SELECT
    wr.web_review_id,
    wr.user_id,
    wr.rating,
    wr.review_text,
    wr.status,
    wr.created_at,
    wr.updated_at,
    u.email AS reviewer_email,
    u.role AS reviewer_role,
    COALESCE(c.full_name, l.full_name, SUBSTRING_INDEX(u.email, '@', 1)) AS reviewer_name
  FROM WebReview wr
  INNER JOIN \`User\` u ON u.user_id = wr.user_id
  LEFT JOIN Customer c ON c.user_id = u.user_id
  LEFT JOIN Landlord l ON l.user_id = u.user_id
`;

const formatWebReview = (row, { includeEmail = false } = {}) => {
  if (!row) return null;

  const formatted = {
    web_review_id: Number(row.web_review_id),
    user_id: Number(row.user_id),
    reviewer_name: row.reviewer_name,
    reviewer_role: row.reviewer_role,
    rating: Number(row.rating),
    review_text: row.review_text ?? null,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };

  if (includeEmail) {
    formatted.reviewer_email = row.reviewer_email;
  }

  return formatted;
};

const findWebReviewById = async (webReviewId, options = {}) => {
  const [rows] = await pool.execute(`${BASE_SELECT} WHERE wr.web_review_id = ? LIMIT 1`, [webReviewId]);
  return formatWebReview(rows[0], options);
};

const queryWebReviews = async ({
  status,
  userId,
  minRating,
  limit = 20,
  offset = 0,
  includeEmail = false,
} = {}) => {
  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('wr.status = ?');
    params.push(status);
  }
  if (userId) {
    conditions.push('wr.user_id = ?');
    params.push(userId);
  }
  if (minRating) {
    conditions.push('wr.rating >= ?');
    params.push(minRating);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total FROM WebReview wr ${whereClause}`,
    params
  );

  const [rows] = await pool.execute(
    `${BASE_SELECT} ${whereClause} ORDER BY wr.created_at DESC, wr.web_review_id DESC LIMIT ? OFFSET ?`,
    [...params, String(safeLimit), String(safeOffset)]
  );

  return {
    reviews: rows.map((row) => formatWebReview(row, { includeEmail })),
    pagination: {
      total: Number(countRows[0]?.total || 0),
      limit: safeLimit,
      offset: safeOffset,
    },
  };
};

const getPublicWebReviewSummary = async () => {
  const [rows] = await pool.execute(
    `SELECT
       COUNT(*) AS total_reviews,
       ROUND(AVG(rating), 2) AS average_rating,
       SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) AS rating_5,
       SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) AS rating_4,
       SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) AS rating_3,
       SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) AS rating_2,
       SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) AS rating_1
     FROM WebReview
     WHERE status = 'approved'`
  );

  const stats = rows[0] || {};
  return {
    total_reviews: Number(stats.total_reviews || 0),
    average_rating: stats.average_rating !== null && stats.average_rating !== undefined
      ? Number(stats.average_rating)
      : 0,
    breakdown: {
      5: Number(stats.rating_5 || 0),
      4: Number(stats.rating_4 || 0),
      3: Number(stats.rating_3 || 0),
      2: Number(stats.rating_2 || 0),
      1: Number(stats.rating_1 || 0),
    },
  };
};

const createWebReview = async ({ userId, rating, reviewText }) => {
  const [result] = await pool.execute(
    `INSERT INTO WebReview (user_id, rating, review_text, status)
     VALUES (?, ?, ?, 'pending')`,
    [userId, rating, reviewText]
  );

  return findWebReviewById(result.insertId, { includeEmail: true });
};

const updateWebReviewContent = async (webReviewId, { rating, reviewText }) => {
  const updates = [];
  const params = [];

  if (rating !== undefined) {
    updates.push('rating = ?');
    params.push(rating);
  }
  if (reviewText !== undefined) {
    updates.push('review_text = ?');
    params.push(reviewText);
  }

  updates.push("status = 'pending'");
  params.push(webReviewId);

  await pool.execute(
    `UPDATE WebReview SET ${updates.join(', ')} WHERE web_review_id = ?`,
    params
  );

  return findWebReviewById(webReviewId, { includeEmail: true });
};

const updateWebReviewStatus = async (webReviewId, status) => {
  await pool.execute('UPDATE WebReview SET status = ? WHERE web_review_id = ?', [status, webReviewId]);
  return findWebReviewById(webReviewId, { includeEmail: true });
};

const deleteWebReviewById = async (webReviewId) => {
  const [result] = await pool.execute('DELETE FROM WebReview WHERE web_review_id = ?', [webReviewId]);
  return result.affectedRows > 0;
};

module.exports = {
  ALLOWED_WEB_REVIEW_STATUSES,
  findWebReviewById,
  queryWebReviews,
  getPublicWebReviewSummary,
  createWebReview,
  updateWebReviewContent,
  updateWebReviewStatus,
  deleteWebReviewById,
};
