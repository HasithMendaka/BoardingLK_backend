const { pool } = require('../config/db');

const INVOICE_JOINS = `
  FROM Invoice inv
  INNER JOIN Booking b ON b.booking_id = inv.booking_id
  INNER JOIN Customer c ON c.customer_id = b.customer_id
  INNER JOIN RoomRentalPlan rrp ON rrp.room_rental_plan_id = b.room_rental_plan_id
  INNER JOIN RentalPlan rp ON rp.plan_id = rrp.plan_id
  INNER JOIN Room r ON r.room_id = rrp.room_id
  INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
`;

const INVOICE_SELECT = `
  SELECT
    inv.invoice_id,
    inv.booking_id,
    inv.amount,
    inv.payment_method,
    inv.payment_date,
    inv.payment_status,
    inv.created_at,
    inv.updated_at,
    b.customer_id,
    b.check_in_date,
    b.check_out_date,
    b.total_amount AS booking_total_amount,
    b.status AS booking_status,
    c.full_name AS customer_name,
    c.phone AS customer_phone,
    r.room_id,
    r.room_number,
    r.room_type,
    bh.boarding_id,
    bh.owner_id,
    bh.name AS boarding_name,
    bh.city AS boarding_city,
    rp.plan_name,
    rp.duration_type
  ${INVOICE_JOINS}
`;

/**
 * Fetches booking ownership (customer_id and boarding owner_id) and amount details.
 * @param {number} bookingId
 * @returns {Promise<object|null>}
 */
async function findBookingOwnership(bookingId) {
  const [rows] = await pool.query(
    `SELECT
       b.booking_id,
       b.customer_id,
       b.total_amount,
       b.status,
       bh.boarding_id,
       bh.owner_id
     FROM Booking b
     INNER JOIN RoomRentalPlan rrp ON rrp.room_rental_plan_id = b.room_rental_plan_id
     INNER JOIN Room r ON r.room_id = rrp.room_id
     INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
     WHERE b.booking_id = ?
     LIMIT 1`,
    [bookingId]
  );
  return rows[0] || null;
}

/**
 * Checks whether a paid invoice already exists for the given booking.
 * @param {number} bookingId
 * @returns {Promise<boolean>}
 */
async function hasPaidInvoiceForBooking(bookingId) {
  const [rows] = await pool.query(
    `SELECT invoice_id FROM Invoice WHERE booking_id = ? AND payment_status = 'paid' LIMIT 1`,
    [bookingId]
  );
  return rows.length > 0;
}

/**
 * Fetches a single invoice with booking, customer, room, and boarding house details.
 * @param {number} invoiceId
 * @returns {Promise<object|null>}
 */
async function findInvoiceById(invoiceId) {
  const [rows] = await pool.query(
    `${INVOICE_SELECT} WHERE inv.invoice_id = ? LIMIT 1`,
    [invoiceId]
  );
  return rows[0] || null;
}

/**
 * Lists invoices with pagination, filters, and payment summary totals.
 */
async function queryInvoices({
  customerId,
  ownerId,
  boardingId,
  bookingId,
  paymentStatus,
  paymentMethod,
  page = 1,
  limit = 10,
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (customerId) {
    conditions.push('b.customer_id = ?');
    params.push(customerId);
  }
  if (ownerId) {
    conditions.push('bh.owner_id = ?');
    params.push(ownerId);
  }
  if (boardingId) {
    conditions.push('bh.boarding_id = ?');
    params.push(boardingId);
  }
  if (bookingId) {
    conditions.push('inv.booking_id = ?');
    params.push(bookingId);
  }
  if (paymentStatus) {
    conditions.push('inv.payment_status = ?');
    params.push(paymentStatus);
  }
  if (paymentMethod) {
    conditions.push('inv.payment_method = ?');
    params.push(paymentMethod);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [[summaryRow]] = await pool.query(
    `SELECT
       COUNT(*) AS total,
       COALESCE(SUM(CASE WHEN inv.payment_status = 'paid' THEN inv.amount ELSE 0 END), 0) AS total_paid_amount,
       COALESCE(SUM(CASE WHEN inv.payment_status = 'unpaid' THEN inv.amount ELSE 0 END), 0) AS total_unpaid_amount,
       COALESCE(SUM(CASE WHEN inv.payment_status = 'refunded' THEN inv.amount ELSE 0 END), 0) AS total_refunded_amount
     ${INVOICE_JOINS}
     ${whereClause}`,
    params
  );

  const total = Number(summaryRow.total) || 0;

  const [invoices] = await pool.query(
    `${INVOICE_SELECT}
     ${whereClause}
     ORDER BY inv.invoice_id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    invoices,
    summary: {
      total_invoices: total,
      total_paid_amount: Number(summaryRow.total_paid_amount) || 0,
      total_unpaid_amount: Number(summaryRow.total_unpaid_amount) || 0,
      total_refunded_amount: Number(summaryRow.total_refunded_amount) || 0,
    },
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * Confirms a pending booking inside an active transaction when its invoice is paid.
 * Uses Fix B (room_id) and Fix C (expires_at) to verify no overlapping booking claimed the room.
 */
async function confirmPendingBookingOnPayment(connection, bookingId) {
  const [rows] = await connection.query(
    `SELECT booking_id, room_id, check_in_date, check_out_date, status
     FROM Booking
     WHERE booking_id = ?
     FOR UPDATE`,
    [bookingId]
  );
  const booking = rows[0];
  if (!booking || booking.status !== 'pending') {
    return;
  }

  const [conflicts] = await connection.query(
    `SELECT booking_id
     FROM Booking
     WHERE room_id = ?
       AND booking_id <> ?
       AND (
         status = 'confirmed'
         OR (status = 'pending' AND (expires_at IS NULL OR expires_at > NOW()))
       )
       AND check_in_date < ?
       AND check_out_date > ?
     LIMIT 1`,
    [booking.room_id, bookingId, booking.check_out_date, booking.check_in_date]
  );

  if (conflicts.length > 0) {
    const err = new Error(
      'Pending booking expired and another booking has already taken those dates.'
    );
    err.statusCode = 409;
    throw err;
  }

  await connection.query(
    `UPDATE Booking SET status = 'confirmed', expires_at = NULL WHERE booking_id = ?`,
    [bookingId]
  );
}

/**
 * Creates a new invoice linked to booking_id (and confirms pending booking if paid).
 */
async function createInvoice({
  bookingId,
  amount,
  paymentMethod,
  paymentStatus = 'unpaid',
  paymentDate = null,
}) {
  const effectivePaymentDate =
    paymentStatus === 'paid' ? paymentDate || new Date() : paymentDate || null;

  const connection = await pool.getConnection();
  let invoiceId;

  try {
    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO Invoice (booking_id, amount, payment_method, payment_date, payment_status)
       VALUES (?, ?, ?, ?, ?)`,
      [bookingId, amount, paymentMethod, effectivePaymentDate, paymentStatus]
    );
    invoiceId = result.insertId;

    if (paymentStatus === 'paid') {
      await confirmPendingBookingOnPayment(connection, bookingId);
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  return findInvoiceById(invoiceId);
}

/**
 * Updates an invoice's payment_status and/or payment_method (and confirms pending booking if paid).
 */
async function updateInvoice(invoiceId, { paymentStatus, paymentMethod, paymentDate }) {
  const updates = [];
  const params = [];

  if (paymentMethod !== undefined) {
    updates.push('payment_method = ?');
    params.push(paymentMethod);
  }
  if (paymentStatus !== undefined) {
    updates.push('payment_status = ?');
    params.push(paymentStatus);
    if (paymentStatus === 'paid') {
      updates.push('payment_date = ?');
      params.push(paymentDate || new Date());
    } else if (paymentDate !== undefined) {
      updates.push('payment_date = ?');
      params.push(paymentDate);
    }
  }

  if (updates.length === 0) {
    return findInvoiceById(invoiceId);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [invRows] = await connection.query(
      `SELECT invoice_id, booking_id FROM Invoice WHERE invoice_id = ? LIMIT 1`,
      [invoiceId]
    );
    const existing = invRows[0];
    if (!existing) {
      await connection.rollback();
      return null;
    }

    await connection.query(
      `UPDATE Invoice SET ${updates.join(', ')} WHERE invoice_id = ?`,
      [...params, invoiceId]
    );

    if (paymentStatus === 'paid') {
      await confirmPendingBookingOnPayment(connection, existing.booking_id);
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  return findInvoiceById(invoiceId);
}

module.exports = {
  findBookingOwnership,
  hasPaidInvoiceForBooking,
  findInvoiceById,
  queryInvoices,
  createInvoice,
  updateInvoice,
};
