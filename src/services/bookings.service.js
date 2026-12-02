const { pool } = require('../config/db');
const invoicesService = require('./invoices.service');
const { isSharedRoom, analyzeSharedRoomAvailability } = require('../utils/sharedRoom');

const PENDING_HOLD_MINUTES = 30;

const BOOKING_JOINS = `
  FROM Booking b
  INNER JOIN Customer c ON c.customer_id = b.customer_id
  INNER JOIN RoomRentalPlan rrp ON rrp.room_rental_plan_id = b.room_rental_plan_id
  INNER JOIN RentalPlan rp ON rp.plan_id = rrp.plan_id
  INNER JOIN Category cat ON cat.category_id = rp.category_id
  INNER JOIN Room r ON r.room_id = b.room_id
  INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
  INNER JOIN Landlord l ON l.owner_id = bh.owner_id
`;

const BOOKING_SELECT = `
  SELECT
    b.booking_id,
    b.customer_id,
    b.room_id,
    b.room_rental_plan_id,
    b.booking_date,
    b.check_in_date,
    b.check_out_date,
    b.total_amount,
    b.status,
    b.expires_at,
    b.notes,
    b.cancelled_at,
    b.cancellation_reason,
    b.created_at,
    b.updated_at,
    CASE
      WHEN b.status = 'pending' AND b.expires_at IS NOT NULL AND b.expires_at <= NOW() THEN 1
      ELSE 0
    END AS is_expired,
    c.full_name AS customer_name,
    c.phone AS customer_phone,
    c.gender AS customer_gender,
    r.room_number,
    r.room_type,
    r.capacity,
    bh.boarding_id,
    bh.owner_id,
    bh.name AS boarding_name,
    bh.city AS boarding_city,
    bh.address AS boarding_address,
    l.full_name AS owner_name,
    l.phone AS owner_phone,
    rrp.plan_id,
    rrp.price AS plan_price,
    rp.plan_name,
    rp.duration_type,
    rp.duration_value,
    cat.category_id,
    cat.name AS category_name,
    (
      SELECT inv.invoice_id
      FROM Invoice inv
      WHERE inv.booking_id = b.booking_id
      ORDER BY inv.invoice_id DESC
      LIMIT 1
    ) AS latest_invoice_id,
    (
      SELECT inv.payment_status
      FROM Invoice inv
      WHERE inv.booking_id = b.booking_id
      ORDER BY inv.invoice_id DESC
      LIMIT 1
    ) AS latest_payment_status
  ${BOOKING_JOINS}
`;

function formatBookingRow(row) {
  if (!row) return null;
  return {
    ...row,
    total_amount: Number(row.total_amount),
    plan_price: Number(row.plan_price),
    is_expired: Boolean(row.is_expired),
  };
}

/**
 * Fetches a single booking by ID (optionally including its Invoice records).
 */
async function findBookingById(bookingId, { includeInvoices = false } = {}) {
  const [rows] = await pool.query(
    `${BOOKING_SELECT} WHERE b.booking_id = ? LIMIT 1`,
    [bookingId]
  );
  const booking = formatBookingRow(rows[0]);
  if (!booking) {
    return null;
  }

  if (includeInvoices) {
    const [invoices] = await pool.query(
      `SELECT invoice_id, booking_id, amount, payment_method, payment_date, payment_status, created_at, updated_at
       FROM Invoice
       WHERE booking_id = ?
       ORDER BY invoice_id DESC`,
      [bookingId]
    );
    booking.invoices = invoices;
  }

  return booking;
}

/**
 * Lists bookings with pagination and filters (scoped to customerId or ownerId).
 */
async function queryBookings({
  customerId,
  ownerId,
  boardingId,
  roomId,
  status,
  fromDate,
  toDate,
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
  if (roomId) {
    conditions.push('b.room_id = ?');
    params.push(roomId);
  }
  if (status) {
    conditions.push('b.status = ?');
    params.push(status);
  }
  if (fromDate) {
    conditions.push('b.check_out_date >= ?');
    params.push(fromDate);
  }
  if (toDate) {
    conditions.push('b.check_in_date <= ?');
    params.push(toDate);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total ${BOOKING_JOINS} ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `${BOOKING_SELECT}
     ${whereClause}
     ORDER BY b.booking_id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    bookings: rows.map(formatBookingRow),
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * Adds days/weeks/months cleanly in UTC YYYY-MM-DD format.
 */
function addDurationToDate(checkInStr, durationType, totalDurationValue) {
  const [y, m, d] = checkInStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));

  if (durationType === 'daily') {
    date.setUTCDate(date.getUTCDate() + totalDurationValue);
  } else if (durationType === 'weekly') {
    date.setUTCDate(date.getUTCDate() + totalDurationValue * 7);
  } else if (durationType === 'monthly') {
    const targetMonth = date.getUTCMonth() + totalDurationValue;
    date.setUTCMonth(targetMonth);
    // Clamp month-end overflow (e.g. Jan 31 + 1 month -> Feb 28/29)
    if (date.getUTCDate() !== d) {
      date.setUTCDate(0);
    }
  }

  return date.toISOString().slice(0, 10);
}

/**
 * Computes unit count and server-side total_amount for a booking.
 */
function calculateBookingAmount({
  checkInDate,
  checkOutDate,
  units,
  durationType,
  durationValue,
  unitPrice,
}) {
  let effectiveCheckOut = checkOutDate;
  let effectiveUnits = units;

  if (!effectiveCheckOut) {
    effectiveUnits = units || 1;
    effectiveCheckOut = addDurationToDate(
      checkInDate,
      durationType,
      durationValue * effectiveUnits
    );
  } else {
    const startMs = Date.parse(`${checkInDate}T00:00:00Z`);
    const endMs = Date.parse(`${effectiveCheckOut}T00:00:00Z`);
    const diffDays = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));

    if (durationType === 'daily') {
      effectiveUnits = Math.max(1, Math.ceil(diffDays / durationValue));
    } else if (durationType === 'weekly') {
      effectiveUnits = Math.max(1, Math.ceil(diffDays / (7 * durationValue)));
    } else {
      const [sy, sm, sd] = checkInDate.split('-').map(Number);
      const [ey, em, ed] = effectiveCheckOut.split('-').map(Number);
      let months = (ey - sy) * 12 + (em - sm);
      if (ed > sd) {
        months += 1;
      }
      months = Math.max(1, months);
      effectiveUnits = Math.max(1, Math.ceil(months / durationValue));
    }
  }

  const totalAmount = Math.round(Number(unitPrice) * effectiveUnits * 100) / 100;
  return {
    checkOutDate: effectiveCheckOut,
    units: effectiveUnits,
    totalAmount,
  };
}

/**
 * Enforces room capacity and same-gender shared-room occupancy rules inside an active transaction.
 */
async function assertRoomSlotAndGenderAvailable(
  connection,
  { room, customerId, checkInDate, checkOutDate, excludeBookingId = null }
) {
  const params = [room.room_id];
  let excludeClause = '';
  if (excludeBookingId) {
    excludeClause = 'AND b.booking_id <> ?';
    params.push(excludeBookingId);
  }
  params.push(checkOutDate, checkInDate);

  const [overlapping] = await connection.query(
    `SELECT
       b.booking_id,
       b.customer_id,
       b.check_in_date,
       b.check_out_date,
       c.gender AS customer_gender
     FROM Booking b
     INNER JOIN Customer c ON c.customer_id = b.customer_id
     WHERE b.room_id = ?
       ${excludeClause}
       AND (
         b.status = 'confirmed'
         OR (b.status = 'pending' AND (b.expires_at IS NULL OR b.expires_at > NOW()))
       )
       AND b.check_in_date < ?
       AND b.check_out_date > ?`,
    params
  );

  const shared = isSharedRoom(room);
  if (!shared) {
    if (overlapping.length > 0) {
      const err = new Error(
        excludeBookingId
          ? 'Cannot confirm booking because another active booking overlaps these dates.'
          : 'Room is already booked or held for the selected dates.'
      );
      err.statusCode = 409;
      throw err;
    }
    return;
  }

  const [customerRows] = await connection.query(
    'SELECT customer_id, gender FROM Customer WHERE customer_id = ? LIMIT 1',
    [customerId]
  );
  const customer = customerRows[0];
  const customerGender = customer?.gender
    ? String(customer.gender).trim().toLowerCase()
    : null;

  if (!customerGender) {
    const err = new Error(
      'Please set your gender (male or female) in your profile before booking a shared room.'
    );
    err.statusCode = 400;
    throw err;
  }
  if (customerGender !== 'male' && customerGender !== 'female') {
    const err = new Error(
      "Shared room bookings require customer profile gender to be 'male' or 'female'."
    );
    err.statusCode = 400;
    throw err;
  }

  const analysis = analyzeSharedRoomAvailability({
    room,
    overlappingBookings: overlapping,
    targetCheckIn: checkInDate,
    targetCheckOut: checkOutDate,
  });

  if (analysis.overlapping_customer_ids.has(Number(customerId))) {
    const err = new Error(
      'You already have an active booking for this shared room during the selected dates.'
    );
    err.statusCode = 409;
    throw err;
  }

  if (analysis.remaining_slots <= 0) {
    const err = new Error(
      excludeBookingId
        ? 'Cannot confirm booking because all beds in this shared room are already occupied for these dates.'
        : 'This shared room is fully booked for the selected dates.'
    );
    err.statusCode = 409;
    throw err;
  }

  if (analysis.locked_gender && analysis.locked_gender !== customerGender) {
    const message =
      analysis.locked_gender === 'mixed'
        ? 'This shared room has conflicting occupant genders for the selected dates.'
        : `This shared room is reserved for ${analysis.locked_gender} guests for the selected dates.`;
    const err = new Error(message);
    err.statusCode = 409;
    throw err;
  }
}

/**
 * Creates a booking atomically with Fix B (room_id), Fix C (expires_at + notes),
 * row-level FOR UPDATE lock to prevent double bookings, shared-room capacity/gender checks,
 * and optional auto-generated Invoice.
 */
async function createBookingWithInvoice({
  customerId,
  roomRentalPlanId,
  checkInDate,
  checkOutDate,
  units,
  notes,
  generateInvoice = true,
  paymentMethod = 'online',
}) {
  const connection = await pool.getConnection();
  let bookingId;
  let invoiceId = null;

  try {
    await connection.beginTransaction();

    const [planRows] = await connection.query(
      `SELECT
         rrp.room_rental_plan_id,
         rrp.room_id,
         rrp.price,
         rrp.status AS rrp_status,
         rp.duration_type,
         rp.duration_value,
         rp.status AS plan_status,
         cat.status AS category_status,
         r.status AS room_status,
         bh.status AS boarding_status
       FROM RoomRentalPlan rrp
       INNER JOIN RentalPlan rp ON rp.plan_id = rrp.plan_id
       INNER JOIN Category cat ON cat.category_id = rp.category_id
       INNER JOIN Room r ON r.room_id = rrp.room_id
       INNER JOIN BoardingHouse bh ON bh.boarding_id = r.boarding_id
       WHERE rrp.room_rental_plan_id = ?
       LIMIT 1`,
      [roomRentalPlanId]
    );

    const plan = planRows[0];
    if (!plan) {
      const err = new Error('Selected room rental plan not found.');
      err.statusCode = 404;
      throw err;
    }

    if (plan.boarding_status !== 'active') {
      const err = new Error('This boarding house is not currently active for bookings.');
      err.statusCode = 400;
      throw err;
    }
    if (
      plan.rrp_status !== 'active' ||
      plan.plan_status !== 'active' ||
      plan.category_status !== 'active'
    ) {
      const err = new Error('Selected rental plan is inactive and cannot be booked.');
      err.statusCode = 400;
      throw err;
    }

    // Lock the physical room row to serialize concurrent booking requests
    const [lockedRooms] = await connection.query(
      `SELECT room_id, room_type, capacity, status FROM Room WHERE room_id = ? FOR UPDATE`,
      [plan.room_id]
    );
    const lockedRoom = lockedRooms[0];
    if (!lockedRoom || lockedRoom.status !== 'available') {
      const err = new Error('This room is not currently available for booking.');
      err.statusCode = 400;
      throw err;
    }

    const pricing = calculateBookingAmount({
      checkInDate,
      checkOutDate,
      units,
      durationType: plan.duration_type,
      durationValue: plan.duration_value,
      unitPrice: plan.price,
    });

    // Fix B + Fix C + shared-room capacity & same-gender occupancy check
    await assertRoomSlotAndGenderAvailable(connection, {
      room: lockedRoom,
      customerId,
      checkInDate,
      checkOutDate: pricing.checkOutDate,
    });

    const [bookingRes] = await connection.query(
      `INSERT INTO Booking (
         customer_id,
         room_id,
         room_rental_plan_id,
         check_in_date,
         check_out_date,
         total_amount,
         status,
         expires_at,
         notes
       ) VALUES (?, ?, ?, ?, ?, ?, 'pending', DATE_ADD(NOW(), INTERVAL ? MINUTE), ?)`,
      [
        customerId,
        plan.room_id,
        roomRentalPlanId,
        checkInDate,
        pricing.checkOutDate,
        pricing.totalAmount,
        PENDING_HOLD_MINUTES,
        notes || null,
      ]
    );
    bookingId = bookingRes.insertId;

    if (generateInvoice) {
      const [invRes] = await connection.query(
        `INSERT INTO Invoice (booking_id, amount, payment_method, payment_date, payment_status)
         VALUES (?, ?, ?, NULL, 'unpaid')`,
        [bookingId, pricing.totalAmount, paymentMethod]
      );
      invoiceId = invRes.insertId;
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  const booking = await findBookingById(bookingId, { includeInvoices: true });
  const invoice = invoiceId ? await invoicesService.findInvoiceById(invoiceId) : null;
  return { booking, invoice };
}

/**
 * Updates booking status (cancel, confirm, complete) with Fix B & Fix C lifecycle rules.
 */
async function updateBookingStatus(bookingId, { status, cancellationReason = null }) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT booking_id, customer_id, room_id, check_in_date, check_out_date, status, expires_at
       FROM Booking
       WHERE booking_id = ?
       FOR UPDATE`,
      [bookingId]
    );
    const existing = rows[0];
    if (!existing) {
      await connection.rollback();
      return null;
    }

    if (status === 'confirmed') {
      const [lockedRooms] = await connection.query(
        `SELECT room_id, room_type, capacity, status FROM Room WHERE room_id = ? FOR UPDATE`,
        [existing.room_id]
      );
      const lockedRoom = lockedRooms[0];
      if (!lockedRoom || lockedRoom.status !== 'available') {
        const err = new Error('Room is not available for confirmation.');
        err.statusCode = 400;
        throw err;
      }

      await assertRoomSlotAndGenderAvailable(connection, {
        room: lockedRoom,
        customerId: existing.customer_id,
        checkInDate: existing.check_in_date,
        checkOutDate: existing.check_out_date,
        excludeBookingId: bookingId,
      });

      await connection.query(
        `UPDATE Booking SET status = 'confirmed', expires_at = NULL WHERE booking_id = ?`,
        [bookingId]
      );
    } else if (status === 'cancelled') {
      await connection.query(
        `UPDATE Booking
         SET status = 'cancelled',
             expires_at = NULL,
             cancelled_at = NOW(),
             cancellation_reason = ?
         WHERE booking_id = ?`,
        [cancellationReason || null, bookingId]
      );
    } else if (status === 'completed') {
      await connection.query(
        `UPDATE Booking SET status = 'completed', expires_at = NULL WHERE booking_id = ?`,
        [bookingId]
      );
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  return findBookingById(bookingId, { includeInvoices: true });
}

module.exports = {
  findBookingById,
  queryBookings,
  createBookingWithInvoice,
  updateBookingStatus,
};
