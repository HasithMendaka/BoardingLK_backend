const { pool } = require('../config/db');

const REVIEW_SELECT = `
  SELECT
    rev.review_id,
    rev.customer_id,
    rev.boarding_id,
    rev.booking_id,
    rev.rating,
    rev.review_text,
    rev.review_date,
    rev.status,
    rev.created_at,
    rev.updated_at,
    c.full_name AS customer_name,
    bh.owner_id,
    bh.name AS boarding_name,
    bh.city AS boarding_city
  FROM Review rev
  INNER JOIN Customer c ON c.customer_id = rev.customer_id
  INNER JOIN BoardingHouse bh ON bh.boarding_id = rev.boarding_id
`;

/**
 * Resolves customer_id for a given user_id.
 * @param {number} userId
 * @returns {Promise<number|null>}
 */
async function getCustomerIdByUserId(userId) {
  const [rows] = await pool.query(
    `SELECT customer_id FROM Customer WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  return rows[0]?.customer_id || null;
}

/**
 * Checks whether a boarding house exists.
 * @param {number} boardingId
 * @returns {Promise<object|null>}
 */
async function findBoardingHouseBasic(boardingId) {
  const [rows] = await pool.query(
    `SELECT boarding_id, owner_id, name, city, status
     FROM BoardingHouse
     WHERE boarding_id = ?
     LIMIT 1`,
    [boardingId]
  );
  return rows[0] || null;
}

/**
 * Fetches booking ownership and its associated boarding_id via RoomRentalPlan -> Room.
 * @param {number} bookingId
 * @returns {Promise<object|null>}
 */
async function findBookingWithBoarding(bookingId) {
  const [rows] = await pool.query(
    `SELECT
       b.booking_id,
       b.customer_id,
       b.status,
       r.boarding_id
     FROM Booking b
     INNER JOIN RoomRentalPlan rrp ON rrp.room_rental_plan_id = b.room_rental_plan_id
     INNER JOIN Room r ON r.room_id = rrp.room_id
     WHERE b.booking_id = ?
     LIMIT 1`,
    [bookingId]
  );
  return rows[0] || null;
}

/**
 * Fetches a single review with customer and boarding details.
 * @param {number} reviewId
 * @returns {Promise<object|null>}
 */
async function findReviewById(reviewId) {
  const [rows] = await pool.query(`${REVIEW_SELECT} WHERE rev.review_id = ? LIMIT 1`, [
    reviewId,
  ]);
  return rows[0] || null;
}

/**
 * Paginated query helper shared by public, customer, and admin review listings.
 */
async function queryReviews({ whereClause, params, page = 1, limit = 10 }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const offset = (safePage - 1) * safeLimit;

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM Review rev
     INNER JOIN Customer c ON c.customer_id = rev.customer_id
     INNER JOIN BoardingHouse bh ON bh.boarding_id = rev.boarding_id
     ${whereClause}`,
    params
  );

  const [reviews] = await pool.query(
    `${REVIEW_SELECT}
     ${whereClause}
     ORDER BY rev.review_date DESC, rev.review_id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    reviews,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * Lists approved reviews for public web display (all or filtered by boarding/min_rating).
 */
async function listPublicReviews({ boardingId, minRating, page, limit } = {}) {
  const conditions = ["rev.status = 'approved'", "bh.status = 'active'"];
  const params = [];

  if (boardingId) {
    conditions.push('rev.boarding_id = ?');
    params.push(boardingId);
  }
  if (minRating) {
    conditions.push('rev.rating >= ?');
    params.push(minRating);
  }

  return queryReviews({
    whereClause: `WHERE ${conditions.join(' AND ')}`,
    params,
    page,
    limit,
  });
}

/**
 * Lists reviews (defaulting to approved for public) and rating summary for a boarding house.
 */
async function getBoardingReviewsWithSummary(boardingId, { status, page, limit } = {}) {
  const conditions = ['rev.boarding_id = ?'];
  const params = [boardingId];

  if (status) {
    conditions.push('rev.status = ?');
    params.push(status);
  }

  const listResult = await queryReviews({
    whereClause: `WHERE ${conditions.join(' AND ')}`,
    params,
    page,
    limit,
  });

  const [[summaryRow]] = await pool.query(
    `SELECT
       SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS total_reviews,
       ROUND(AVG(CASE WHEN status = 'approved' THEN rating ELSE NULL END), 2) AS average_rating,
       SUM(CASE WHEN status = 'approved' AND rating = 5 THEN 1 ELSE 0 END) AS star_5,
       SUM(CASE WHEN status = 'approved' AND rating = 4 THEN 1 ELSE 0 END) AS star_4,
       SUM(CASE WHEN status = 'approved' AND rating = 3 THEN 1 ELSE 0 END) AS star_3,
       SUM(CASE WHEN status = 'approved' AND rating = 2 THEN 1 ELSE 0 END) AS star_2,
       SUM(CASE WHEN status = 'approved' AND rating = 1 THEN 1 ELSE 0 END) AS star_1,
       SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
       SUM(CASE WHEN status = 'hidden' THEN 1 ELSE 0 END) AS hidden_count
     FROM Review
     WHERE boarding_id = ?`,
    [boardingId]
  );

  const approvedCount = Number(summaryRow.total_reviews) || 0;

  return {
    summary: {
      total_reviews: approvedCount,
      average_rating: summaryRow.average_rating !== null ? Number(summaryRow.average_rating) : 0,
      breakdown: {
        5: Number(summaryRow.star_5) || 0,
        4: Number(summaryRow.star_4) || 0,
        3: Number(summaryRow.star_3) || 0,
        2: Number(summaryRow.star_2) || 0,
        1: Number(summaryRow.star_1) || 0,
      },
      status_counts: {
        approved: approvedCount,
        pending: Number(summaryRow.pending_count) || 0,
        hidden: Number(summaryRow.hidden_count) || 0,
      },
    },
    ...listResult,
  };
}

/**
 * Lists all reviews placed by a specific customer (including pending/hidden).
 */
async function listReviewsByCustomer(customerId, { page, limit } = {}) {
  return queryReviews({
    whereClause: 'WHERE rev.customer_id = ?',
    params: [customerId],
    page,
    limit,
  });
}

/**
 * Lists reviews for landlord moderation across their boarding houses.
 */
async function listReviewsForModeration({ ownerId, boardingId, status, page, limit } = {}) {
  const conditions = [];
  const params = [];

  if (ownerId) {
    conditions.push('bh.owner_id = ?');
    params.push(ownerId);
  }
  if (boardingId) {
    conditions.push('rev.boarding_id = ?');
    params.push(boardingId);
  }
  if (status) {
    conditions.push('rev.status = ?');
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return queryReviews({ whereClause, params, page, limit });
}

/**
 * Inserts a new customer review (starts as 'pending' for moderation).
 */
async function createReview({ customerId, boardingId, bookingId, rating, reviewText }) {
  const [result] = await pool.query(
    `INSERT INTO Review (customer_id, boarding_id, booking_id, rating, review_text, status)
     VALUES (?, ?, ?, ?, ?, 'pending')`,
    [customerId, boardingId, bookingId, rating, reviewText || null]
  );

  return findReviewById(result.insertId);
}

/**
 * Updates a customer's review rating/text and sets status back to 'pending' for re-verification.
 */
async function updateReviewContent(reviewId, { rating, reviewText }) {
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
  params.push(reviewId);

  const [result] = await pool.query(
    `UPDATE Review SET ${updates.join(', ')} WHERE review_id = ?`,
    params
  );

  if (result.affectedRows === 0) {
    return null;
  }

  return findReviewById(reviewId);
}

/**
 * Updates a review's moderation status ('approved' | 'pending' | 'hidden').
 */
async function updateReviewStatus(reviewId, status) {
  const [result] = await pool.query(
    `UPDATE Review SET status = ? WHERE review_id = ?`,
    [status, reviewId]
  );

  if (result.affectedRows === 0) {
    return null;
  }

  return findReviewById(reviewId);
}

/**
 * Deletes a review by ID.
 */
async function deleteReviewById(reviewId) {
  const [result] = await pool.query(`DELETE FROM Review WHERE review_id = ?`, [reviewId]);
  return result.affectedRows > 0;
}

module.exports = {
  getCustomerIdByUserId,
  findBoardingHouseBasic,
  findBookingWithBoarding,
  findReviewById,
  listPublicReviews,
  getBoardingReviewsWithSummary,
  listReviewsByCustomer,
  listReviewsForModeration,
  createReview,
  updateReviewContent,
  updateReviewStatus,
  deleteReviewById,
};
