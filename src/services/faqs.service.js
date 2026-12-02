const { pool } = require('../config/db');

const ALLOWED_FAQ_STATUSES = ['pending', 'answered', 'active', 'inactive'];
const PUBLIC_FAQ_STATUSES = ['active', 'answered'];

const BASE_SELECT = `
  SELECT
    f.faq_id,
    f.user_id,
    f.user_email,
    f.boarding_id,
    f.topic,
    f.reply_answer,
    f.replied_by_owner_id,
    f.replied_at,
    f.email_sent,
    f.status,
    f.display_order,
    f.created_at,
    f.updated_at,
    bh.name AS boarding_name,
    bh.owner_id AS boarding_owner_id,
    l.full_name AS replied_by_landlord_name
  FROM FAQ f
  LEFT JOIN BoardingHouse bh ON bh.boarding_id = f.boarding_id
  LEFT JOIN Landlord l ON l.owner_id = f.replied_by_owner_id
`;

const formatFaq = (row, { includeEmail = false } = {}) => {
  if (!row) return null;

  const formatted = {
    faq_id: Number(row.faq_id),
    user_id: row.user_id !== null && row.user_id !== undefined ? Number(row.user_id) : null,
    boarding_id: row.boarding_id !== null && row.boarding_id !== undefined ? Number(row.boarding_id) : null,
    boarding_name: row.boarding_name || null,
    topic: row.topic,
    reply_answer: row.reply_answer ?? null,
    replied_by_owner_id:
      row.replied_by_owner_id !== null && row.replied_by_owner_id !== undefined
        ? Number(row.replied_by_owner_id)
        : null,
    replied_by_landlord_name: row.replied_by_landlord_name || null,
    replied_at: row.replied_at || null,
    email_sent: Boolean(row.email_sent),
    status: row.status,
    display_order: Number(row.display_order || 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };

  if (includeEmail) {
    formatted.user_email = row.user_email || null;
  }

  return formatted;
};

const findOwnerByUserId = async (userId) => {
  const [rows] = await pool.execute(
    `SELECT l.owner_id, l.full_name, u.email
     FROM Landlord l
     INNER JOIN \`User\` u ON u.user_id = l.user_id
     WHERE l.user_id = ?
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
};

const findBoardingHouseForFaq = async (boardingId) => {
  const [rows] = await pool.execute(
    `SELECT
       bh.boarding_id,
       bh.owner_id,
       bh.name AS boarding_name,
       l.full_name AS landlord_name,
       u.email AS landlord_email
     FROM BoardingHouse bh
     INNER JOIN Landlord l ON l.owner_id = bh.owner_id
     INNER JOIN \`User\` u ON u.user_id = l.user_id
     WHERE bh.boarding_id = ?
     LIMIT 1`,
    [boardingId]
  );
  return rows[0] || null;
};

const findFaqById = async (faqId, options = {}) => {
  const [rows] = await pool.execute(`${BASE_SELECT} WHERE f.faq_id = ? LIMIT 1`, [faqId]);
  if (!rows[0]) return null;
  return {
    faq: formatFaq(rows[0], options),
    rawOwnerId:
      rows[0].boarding_owner_id !== null && rows[0].boarding_owner_id !== undefined
        ? Number(rows[0].boarding_owner_id)
        : null,
  };
};

const queryFaqs = async ({
  status,
  statuses,
  requireAnswered = false,
  boardingId,
  landlordOwnerId,
  includeGeneralForLandlord = true,
  search,
  limit = 50,
  offset = 0,
  includeEmail = false,
} = {}) => {
  const conditions = [];
  const params = [];

  if (Array.isArray(statuses) && statuses.length > 0) {
    conditions.push(`f.status IN (${statuses.map(() => '?').join(', ')})`);
    params.push(...statuses);
  } else if (status) {
    conditions.push('f.status = ?');
    params.push(status);
  }

  if (requireAnswered) {
    conditions.push('f.reply_answer IS NOT NULL');
  }

  if (boardingId) {
    conditions.push('f.boarding_id = ?');
    params.push(boardingId);
  }

  if (landlordOwnerId) {
    if (includeGeneralForLandlord) {
      conditions.push('(bh.owner_id = ? OR f.boarding_id IS NULL OR f.replied_by_owner_id = ?)');
      params.push(landlordOwnerId, landlordOwnerId);
    } else {
      conditions.push('bh.owner_id = ?');
      params.push(landlordOwnerId);
    }
  }

  if (search) {
    const pattern = `%${search}%`;
    conditions.push('(f.topic LIKE ? OR f.reply_answer LIKE ? OR bh.name LIKE ?)');
    params.push(pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM FAQ f
     LEFT JOIN BoardingHouse bh ON bh.boarding_id = f.boarding_id
     ${whereClause}`,
    params
  );

  const [rows] = await pool.execute(
    `${BASE_SELECT}
     ${whereClause}
     ORDER BY f.display_order ASC, f.created_at DESC, f.faq_id DESC
     LIMIT ? OFFSET ?`,
    [...params, String(safeLimit), String(safeOffset)]
  );

  return {
    faqs: rows.map((row) => formatFaq(row, { includeEmail })),
    pagination: {
      total: Number(countRows[0]?.total || 0),
      limit: safeLimit,
      offset: safeOffset,
    },
  };
};

const createFaq = async ({
  userId = null,
  userEmail = null,
  boardingId = null,
  topic,
  replyAnswer = null,
  status = 'active',
  displayOrder = 0,
}) => {
  const [result] = await pool.execute(
    `INSERT INTO FAQ (user_id, user_email, boarding_id, topic, reply_answer, status, display_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, userEmail, boardingId, topic, replyAnswer, status, displayOrder]
  );

  const created = await findFaqById(result.insertId, { includeEmail: true });
  return created ? created.faq : null;
};

const recordLandlordFaqReply = async (
  faqId,
  { replyAnswer, ownerId = null, nextStatus = 'answered', emailSent = false }
) => {
  await pool.execute(
    `UPDATE FAQ
     SET reply_answer = ?,
         replied_by_owner_id = ?,
         replied_at = NOW(),
         status = ?,
         email_sent = ?
     WHERE faq_id = ?`,
    [replyAnswer, ownerId, nextStatus, emailSent ? 1 : 0, faqId]
  );

  const updated = await findFaqById(faqId, { includeEmail: true });
  return updated ? updated.faq : null;
};

const markFaqEmailSent = async (faqId, sent) => {
  await pool.execute('UPDATE FAQ SET email_sent = ? WHERE faq_id = ?', [sent ? 1 : 0, faqId]);
};

const updateFaqById = async (faqId, { topic, replyAnswer, status, displayOrder, userEmail }) => {
  const updates = [];
  const params = [];

  if (topic !== undefined) {
    updates.push('topic = ?');
    params.push(topic);
  }
  if (replyAnswer !== undefined) {
    updates.push('reply_answer = ?');
    params.push(replyAnswer);
  }
  if (status !== undefined) {
    updates.push('status = ?');
    params.push(status);
  }
  if (displayOrder !== undefined) {
    updates.push('display_order = ?');
    params.push(displayOrder);
  }
  if (userEmail !== undefined) {
    updates.push('user_email = ?');
    params.push(userEmail);
  }

  params.push(faqId);
  await pool.execute(`UPDATE FAQ SET ${updates.join(', ')} WHERE faq_id = ?`, params);

  const updated = await findFaqById(faqId, { includeEmail: true });
  return updated ? updated.faq : null;
};

const deleteFaqById = async (faqId) => {
  const [result] = await pool.execute('DELETE FROM FAQ WHERE faq_id = ?', [faqId]);
  return result.affectedRows > 0;
};

module.exports = {
  ALLOWED_FAQ_STATUSES,
  PUBLIC_FAQ_STATUSES,
  findOwnerByUserId,
  findBoardingHouseForFaq,
  findFaqById,
  queryFaqs,
  createFaq,
  recordLandlordFaqReply,
  markFaqEmailSent,
  updateFaqById,
  deleteFaqById,
};
