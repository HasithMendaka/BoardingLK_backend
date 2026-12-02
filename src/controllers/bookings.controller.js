const bookingsService = require('../services/bookings.service');
const reviewsService = require('../services/reviews.service');
const boardingHousesService = require('../services/boardingHouses.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { DATE_REGEX, parsePositiveInt } = require('../utils/userValidation');

const VALID_BOOKING_STATUSES = new Set(['pending', 'confirmed', 'cancelled', 'completed']);
const VALID_PAYMENT_METHODS = new Set(['cash', 'card', 'bank_transfer', 'online']);

function isValidDateString(dateStr) {
  if (!DATE_REGEX.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === dateStr;
}

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * POST /api/bookings (Customer)
 * Creates a pending booking (with room_id + 30-min hold) and generates an initial unpaid invoice by default.
 */
async function createBooking(req, res, next) {
  const body = req.body || {};
  const roomRentalPlanId = parsePositiveInt(body.room_rental_plan_id);
  const checkInDate =
    typeof body.check_in_date === 'string' ? body.check_in_date.trim() : '';
  const checkOutDate =
    typeof body.check_out_date === 'string' && body.check_out_date.trim()
      ? body.check_out_date.trim()
      : undefined;
  const units = body.units !== undefined ? parsePositiveInt(body.units) : undefined;
  const notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null;
  const generateInvoice = body.generate_invoice !== false;
  const paymentMethod =
    body.payment_method !== undefined
      ? String(body.payment_method).trim().toLowerCase()
      : 'online';

  if (!roomRentalPlanId) {
    return sendError(res, 400, 'A valid room_rental_plan_id is required.');
  }
  if (!checkInDate || !isValidDateString(checkInDate)) {
    return sendError(res, 400, 'A valid check_in_date (YYYY-MM-DD) is required.');
  }
  if (checkInDate < getTodayDateString()) {
    return sendError(res, 400, 'check_in_date cannot be in the past.');
  }
  if (checkOutDate !== undefined) {
    if (!isValidDateString(checkOutDate)) {
      return sendError(res, 400, 'check_out_date must be in YYYY-MM-DD format.');
    }
    if (checkOutDate <= checkInDate) {
      return sendError(res, 400, 'check_out_date must be after check_in_date.');
    }
  }
  if (body.units !== undefined && !units) {
    return sendError(res, 400, 'units must be a positive integer.');
  }
  if (generateInvoice && !VALID_PAYMENT_METHODS.has(paymentMethod)) {
    return sendError(
      res,
      400,
      "payment_method must be 'cash', 'card', 'bank_transfer', or 'online'."
    );
  }

  try {
    const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
    if (!customerId) {
      return sendError(res, 404, 'Customer profile not found.');
    }

    const result = await bookingsService.createBookingWithInvoice({
      customerId,
      roomRentalPlanId,
      checkInDate,
      checkOutDate,
      units,
      notes,
      generateInvoice,
      paymentMethod,
    });

    return sendSuccess(
      res,
      201,
      result,
      generateInvoice
        ? 'Booking created with pending hold and invoice generated'
        : 'Booking created with pending hold'
    );
  } catch (err) {
    if (err.statusCode) {
      return sendError(res, err.statusCode, err.message);
    }
    return next(err);
  }
}

function parseBookingListFilters(req, res) {
  const status = req.query.status ? String(req.query.status).trim().toLowerCase() : undefined;
  if (status && !VALID_BOOKING_STATUSES.has(status)) {
    sendError(
      res,
      400,
      "Invalid status filter. Use 'pending', 'confirmed', 'cancelled', or 'completed'."
    );
    return null;
  }

  let boardingId;
  if (req.query.boarding_id !== undefined) {
    boardingId = parsePositiveInt(req.query.boarding_id);
    if (!boardingId) {
      sendError(res, 400, 'Invalid boarding_id query parameter.');
      return null;
    }
  }

  let roomId;
  if (req.query.room_id !== undefined) {
    roomId = parsePositiveInt(req.query.room_id);
    if (!roomId) {
      sendError(res, 400, 'Invalid room_id query parameter.');
      return null;
    }
  }

  const fromDate = req.query.from_date ? String(req.query.from_date).trim() : undefined;
  const toDate = req.query.to_date ? String(req.query.to_date).trim() : undefined;
  if ((fromDate && !isValidDateString(fromDate)) || (toDate && !isValidDateString(toDate))) {
    sendError(res, 400, 'from_date and to_date must be in YYYY-MM-DD format.');
    return null;
  }

  return {
    status,
    boardingId,
    roomId,
    fromDate,
    toDate,
    page: req.query.page,
    limit: req.query.limit,
  };
}

/**
 * GET /api/bookings (Customer)
 */
async function getMyBookings(req, res, next) {
  const filters = parseBookingListFilters(req, res);
  if (!filters) {
    return undefined;
  }

  try {
    const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
    if (!customerId) {
      return sendError(res, 404, 'Customer profile not found.');
    }

    const result = await bookingsService.queryBookings({
      customerId,
      ...filters,
    });
    return sendSuccess(res, 200, result, 'Customer bookings retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/bookings/:id (Customer owner, Landlord owner, or Admin)
 */
async function getBookingById(req, res, next) {
  const bookingId = parsePositiveInt(req.params.id);
  if (!bookingId) {
    return sendError(res, 400, 'Invalid booking ID.');
  }

  try {
    const booking = await bookingsService.findBookingById(bookingId, { includeInvoices: true });
    if (!booking) {
      return sendError(res, 404, 'Booking not found.');
    }

    if (req.user.role === 'customer') {
      const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
      if (!customerId || booking.customer_id !== customerId) {
        return sendError(res, 403, 'Forbidden: you can only view your own bookings.');
      }
    } else if (req.user.role === 'landlord') {
      const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
      if (!ownerId || booking.owner_id !== ownerId) {
        return sendError(
          res,
          403,
          'Forbidden: you can only view bookings for your own boarding houses.'
        );
      }
    }

    return sendSuccess(res, 200, { booking }, 'Booking retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/bookings/:id/cancel (Customer)
 */
async function cancelBooking(req, res, next) {
  const bookingId = parsePositiveInt(req.params.id);
  if (!bookingId) {
    return sendError(res, 400, 'Invalid booking ID.');
  }

  const cancellationReason =
    typeof req.body?.cancellation_reason === 'string' && req.body.cancellation_reason.trim()
      ? req.body.cancellation_reason.trim().slice(0, 255)
      : null;

  try {
    const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
    if (!customerId) {
      return sendError(res, 404, 'Customer profile not found.');
    }

    const existing = await bookingsService.findBookingById(bookingId);
    if (!existing) {
      return sendError(res, 404, 'Booking not found.');
    }
    if (existing.customer_id !== customerId) {
      return sendError(res, 403, 'Forbidden: you can only cancel your own bookings.');
    }
    if (existing.status === 'cancelled' || existing.status === 'completed') {
      return sendError(
        res,
        400,
        `Booking with status '${existing.status}' cannot be cancelled.`
      );
    }

    const booking = await bookingsService.updateBookingStatus(bookingId, {
      status: 'cancelled',
      cancellationReason,
    });

    return sendSuccess(res, 200, { booking }, 'Booking cancelled successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/landlord/bookings (Landlord)
 */
async function getLandlordBookings(req, res, next) {
  const filters = parseBookingListFilters(req, res);
  if (!filters) {
    return undefined;
  }

  try {
    const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
    if (!ownerId) {
      return sendError(res, 404, 'Landlord profile not found.');
    }

    const result = await bookingsService.queryBookings({
      ownerId,
      ...filters,
    });
    return sendSuccess(res, 200, result, 'Landlord bookings retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/landlord/bookings/:bookingId (Landlord)
 */
async function updateLandlordBookingStatus(req, res, next) {
  const bookingId = parsePositiveInt(req.params.bookingId);
  if (!bookingId) {
    return sendError(res, 400, 'Invalid booking ID.');
  }

  const nextStatus =
    typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
  if (!['confirmed', 'cancelled', 'completed'].includes(nextStatus)) {
    return sendError(res, 400, "Status must be 'confirmed', 'cancelled', or 'completed'.");
  }

  const cancellationReason =
    typeof req.body?.cancellation_reason === 'string' && req.body.cancellation_reason.trim()
      ? req.body.cancellation_reason.trim().slice(0, 255)
      : null;

  try {
    const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
    if (!ownerId) {
      return sendError(res, 404, 'Landlord profile not found.');
    }

    const existing = await bookingsService.findBookingById(bookingId);
    if (!existing) {
      return sendError(res, 404, 'Booking not found.');
    }
    if (existing.owner_id !== ownerId) {
      return sendError(
        res,
        403,
        'Forbidden: you can only manage bookings for your own boarding houses.'
      );
    }

    if (existing.status === 'cancelled' || existing.status === 'completed') {
      return sendError(
        res,
        400,
        `Booking with status '${existing.status}' cannot be updated.`
      );
    }
    if (existing.status === 'pending' && nextStatus === 'completed') {
      return sendError(res, 400, 'Pending booking must be confirmed before completing.');
    }
    if (existing.status === 'confirmed' && nextStatus === 'confirmed') {
      return sendError(res, 400, 'Booking is already confirmed.');
    }

    const booking = await bookingsService.updateBookingStatus(bookingId, {
      status: nextStatus,
      cancellationReason,
    });

    return sendSuccess(res, 200, { booking }, `Booking ${nextStatus} successfully`);
  } catch (err) {
    if (err.statusCode) {
      return sendError(res, err.statusCode, err.message);
    }
    return next(err);
  }
}

module.exports = {
  createBooking,
  getMyBookings,
  getBookingById,
  cancelBooking,
  getLandlordBookings,
  updateLandlordBookingStatus,
};
