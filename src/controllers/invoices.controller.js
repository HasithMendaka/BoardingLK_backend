const invoicesService = require('../services/invoices.service');
const reviewsService = require('../services/reviews.service');
const boardingHousesService = require('../services/boardingHouses.service');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const { parsePositiveInt } = require('../utils/userValidation');

const VALID_PAYMENT_METHODS = new Set(['cash', 'card', 'bank_transfer', 'online']);
const VALID_PAYMENT_STATUSES = new Set(['paid', 'unpaid', 'refunded']);

function parsePositiveAmount(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

/**
 * Verifies whether the authenticated user owns/can access the target booking/invoice record.
 */
async function authorizeRecordAccess(req, res, record) {
  if (req.user.role === 'admin') {
    return true;
  }

  if (req.user.role === 'customer') {
    const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
    if (!customerId || record.customer_id !== customerId) {
      sendError(res, 403, 'Forbidden: you can only access invoices for your own bookings.');
      return false;
    }
    return true;
  }

  if (req.user.role === 'landlord') {
    const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
    if (!ownerId || record.owner_id !== ownerId) {
      sendError(
        res,
        403,
        'Forbidden: you can only access invoices for your own boarding houses.'
      );
      return false;
    }
    return true;
  }

  sendError(res, 403, 'Forbidden: insufficient permissions.');
  return false;
}

function parseInvoiceListFilters(req, res) {
  const paymentStatus = req.query.payment_status
    ? String(req.query.payment_status).trim().toLowerCase()
    : undefined;
  if (paymentStatus && !VALID_PAYMENT_STATUSES.has(paymentStatus)) {
    sendError(res, 400, "Invalid payment_status filter. Use 'paid', 'unpaid', or 'refunded'.");
    return null;
  }

  const paymentMethod = req.query.payment_method
    ? String(req.query.payment_method).trim().toLowerCase()
    : undefined;
  if (paymentMethod && !VALID_PAYMENT_METHODS.has(paymentMethod)) {
    sendError(
      res,
      400,
      "Invalid payment_method filter. Use 'cash', 'card', 'bank_transfer', or 'online'."
    );
    return null;
  }

  let bookingId;
  if (req.query.booking_id !== undefined) {
    bookingId = parsePositiveInt(req.query.booking_id);
    if (!bookingId) {
      sendError(res, 400, 'Invalid booking_id query parameter.');
      return null;
    }
  }

  let boardingId;
  if (req.query.boarding_id !== undefined) {
    boardingId = parsePositiveInt(req.query.boarding_id);
    if (!boardingId) {
      sendError(res, 400, 'Invalid boarding_id query parameter.');
      return null;
    }
  }

  return {
    paymentStatus,
    paymentMethod,
    bookingId,
    boardingId,
    page: req.query.page,
    limit: req.query.limit,
  };
}

/**
 * POST /api/invoices  AND  POST /api/bookings/:id/invoice
 * Creates an invoice linked to booking_id.
 */
async function createInvoice(req, res, next) {
  const bookingId = parsePositiveInt(req.params.id || req.body?.booking_id);
  if (!bookingId) {
    return sendError(res, 400, 'A valid booking_id is required.');
  }

  const body = req.body || {};
  const paymentMethod =
    typeof body.payment_method === 'string' ? body.payment_method.trim().toLowerCase() : '';
  const paymentStatus =
    body.payment_status !== undefined
      ? String(body.payment_status).trim().toLowerCase()
      : 'unpaid';

  if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
    return sendError(
      res,
      400,
      "payment_method must be 'cash', 'card', 'bank_transfer', or 'online'."
    );
  }
  if (!VALID_PAYMENT_STATUSES.has(paymentStatus)) {
    return sendError(res, 400, "payment_status must be 'paid', 'unpaid', or 'refunded'.");
  }

  let requestedAmount;
  if (body.amount !== undefined) {
    requestedAmount = parsePositiveAmount(body.amount);
    if (!requestedAmount) {
      return sendError(res, 400, 'amount must be a positive number.');
    }
  }

  try {
    const booking = await invoicesService.findBookingOwnership(bookingId);
    if (!booking) {
      return sendError(res, 404, 'Booking not found.');
    }

    const allowed = await authorizeRecordAccess(req, res, booking);
    if (!allowed) {
      return undefined;
    }

    if (booking.status === 'cancelled') {
      return sendError(res, 400, 'Cannot create an invoice for a cancelled booking.');
    }

    if (paymentStatus === 'paid') {
      const alreadyPaid = await invoicesService.hasPaidInvoiceForBooking(bookingId);
      if (alreadyPaid) {
        return sendError(res, 409, 'A paid invoice already exists for this booking.');
      }
    }

    const finalAmount = requestedAmount || Number(booking.total_amount);
    const invoice = await invoicesService.createInvoice({
      bookingId,
      amount: finalAmount,
      paymentMethod,
      paymentStatus,
    });

    return sendSuccess(res, 201, { invoice }, 'Invoice created successfully');
  } catch (err) {
    if (err.statusCode) {
      return sendError(res, err.statusCode, err.message);
    }
    return next(err);
  }
}

/**
 * GET /api/bookings/:id/invoice
 * Retrieves all invoices under a specific booking (with booking_id).
 */
async function getInvoicesByBooking(req, res, next) {
  const bookingId = parsePositiveInt(req.params.id);
  if (!bookingId) {
    return sendError(res, 400, 'Invalid booking ID.');
  }

  try {
    const booking = await invoicesService.findBookingOwnership(bookingId);
    if (!booking) {
      return sendError(res, 404, 'Booking not found.');
    }

    const allowed = await authorizeRecordAccess(req, res, booking);
    if (!allowed) {
      return undefined;
    }

    const result = await invoicesService.queryInvoices({
      bookingId,
      page: req.query.page,
      limit: req.query.limit,
    });

    return sendSuccess(
      res,
      200,
      {
        booking_id: bookingId,
        invoice: result.invoices[0] || null,
        ...result,
      },
      'Booking invoices retrieved successfully'
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/invoices/customer
 * Lists all invoices for the logged-in customer.
 */
async function getCustomerInvoices(req, res, next) {
  const filters = parseInvoiceListFilters(req, res);
  if (!filters) {
    return undefined;
  }

  try {
    const customerId = await reviewsService.getCustomerIdByUserId(req.user.user_id);
    if (!customerId) {
      return sendError(res, 404, 'Customer profile not found.');
    }

    const result = await invoicesService.queryInvoices({
      customerId,
      ...filters,
    });

    return sendSuccess(res, 200, result, 'Customer invoices retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/invoices/landlord  AND  GET /api/landlord/invoices
 * Lists all invoices for bookings on boarding houses owned by the logged-in landlord.
 */
async function getLandlordInvoices(req, res, next) {
  const filters = parseInvoiceListFilters(req, res);
  if (!filters) {
    return undefined;
  }

  try {
    const ownerId = await boardingHousesService.getOwnerIdByUserId(req.user.user_id);
    if (!ownerId) {
      return sendError(res, 404, 'Landlord profile not found.');
    }

    const result = await invoicesService.queryInvoices({
      ownerId,
      ...filters,
    });

    return sendSuccess(res, 200, result, 'Landlord invoices retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/invoices
 * Role-aware invoice list (customer -> own, landlord -> own boarding houses, admin -> all).
 */
async function listInvoices(req, res, next) {
  if (req.user.role === 'customer') {
    return getCustomerInvoices(req, res, next);
  }
  if (req.user.role === 'landlord') {
    return getLandlordInvoices(req, res, next);
  }

  const filters = parseInvoiceListFilters(req, res);
  if (!filters) {
    return undefined;
  }

  let customerId;
  if (req.query.customer_id !== undefined) {
    customerId = parsePositiveInt(req.query.customer_id);
    if (!customerId) {
      return sendError(res, 400, 'Invalid customer_id query parameter.');
    }
  }

  let ownerId;
  if (req.query.owner_id !== undefined) {
    ownerId = parsePositiveInt(req.query.owner_id);
    if (!ownerId) {
      return sendError(res, 400, 'Invalid owner_id query parameter.');
    }
  }

  try {
    const result = await invoicesService.queryInvoices({
      customerId,
      ownerId,
      ...filters,
    });
    return sendSuccess(res, 200, result, 'Invoices retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/invoices/:id
 * Retrieves a single invoice by ID (respecting customer/landlord ownership or admin).
 */
async function getInvoiceById(req, res, next) {
  const invoiceId = parsePositiveInt(req.params.id);
  if (!invoiceId) {
    return sendError(res, 400, 'Invalid invoice ID.');
  }

  try {
    const invoice = await invoicesService.findInvoiceById(invoiceId);
    if (!invoice) {
      return sendError(res, 404, 'Invoice not found.');
    }

    const allowed = await authorizeRecordAccess(req, res, invoice);
    if (!allowed) {
      return undefined;
    }

    return sendSuccess(res, 200, { invoice }, 'Invoice retrieved successfully');
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/invoices/:id
 * Updates an invoice's payment_status or payment_method.
 */
async function updateInvoice(req, res, next) {
  const invoiceId = parsePositiveInt(req.params.id);
  if (!invoiceId) {
    return sendError(res, 400, 'Invalid invoice ID.');
  }

  const body = req.body || {};
  let paymentStatus;
  let paymentMethod;

  if (body.payment_status !== undefined) {
    paymentStatus = String(body.payment_status).trim().toLowerCase();
    if (!VALID_PAYMENT_STATUSES.has(paymentStatus)) {
      return sendError(res, 400, "payment_status must be 'paid', 'unpaid', or 'refunded'.");
    }
  }

  if (body.payment_method !== undefined) {
    paymentMethod = String(body.payment_method).trim().toLowerCase();
    if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
      return sendError(
        res,
        400,
        "payment_method must be 'cash', 'card', 'bank_transfer', or 'online'."
      );
    }
  }

  if (paymentStatus === undefined && paymentMethod === undefined) {
    return sendError(res, 400, 'Provide payment_status or payment_method to update.');
  }

  try {
    const existing = await invoicesService.findInvoiceById(invoiceId);
    if (!existing) {
      return sendError(res, 404, 'Invoice not found.');
    }

    const allowed = await authorizeRecordAccess(req, res, existing);
    if (!allowed) {
      return undefined;
    }

    if (req.user.role === 'customer' && paymentStatus === 'refunded') {
      return sendError(res, 403, 'Only landlords or admins can mark an invoice as refunded.');
    }

    const invoice = await invoicesService.updateInvoice(invoiceId, {
      paymentStatus,
      paymentMethod,
    });

    return sendSuccess(res, 200, { invoice }, 'Invoice updated successfully');
  } catch (err) {
    if (err.statusCode) {
      return sendError(res, err.statusCode, err.message);
    }
    return next(err);
  }
}

module.exports = {
  createInvoice,
  getInvoicesByBooking,
  getCustomerInvoices,
  getLandlordInvoices,
  listInvoices,
  getInvoiceById,
  updateInvoice,
};
